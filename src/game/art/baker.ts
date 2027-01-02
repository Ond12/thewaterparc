import { contains, noise, project, TILE_H, TILE_W, TILE_Z, type Flat, type Vec } from "./geometry.ts";
export { contains, curve, edgeDistance, noise, oval, project, smooth, type Flat, type Vec } from "./geometry.ts";

/**
 * Moteur de rendu 3D qui fabrique les dessins du parc, une fois pour toutes, avec `npm run dessins`. Il suit la méthode des jeux
 * de gestion des années 90 : une lumière principale qui projette les ombres, une lumière d'appoint plus faible en face,
 * un lissage à l'intérieur des formes mais des bords francs, puis une réduction à une palette commune.
 */

/** Une couleur, ou une couleur par endroit. Null : trou. */
export type Paint = number | ((x: number, y: number, z: number) => number | null);

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function unit(a: Vec): Vec {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
}

const VIEW: Vec = unit([0.612, 0.612, 0.5]);
/** À gauche de la caméra. C'est la seule lumière qui fait des ombres. */
const KEY: Vec = unit([-0.42, 0.52, 0.8]);
const FILL: Vec = unit([0.85, 0.12, 0.35]);
const SHINE: Vec = unit([KEY[0] + VIEW[0], KEY[1] + VIEW[1], KEY[2] + VIEW[2]]);
/** Repère de la carte des ombres, vu depuis la lumière. */
const SIDE: Vec = unit(cross(KEY, [0, 0, 1]));
const RISE: Vec = cross(SIDE, KEY);
const SHADOW_SCALE = 90;

const SAMPLES = 3;
const MARGIN = 6;
/** En dessous, un pixel fait partie du sol : les visiteurs passent toujours devant. */
const GROUND_Z = 0.07;
const CELL = 8;
const GROUND_ROW = -1;
const EMPTY = -2;

/** Une image en rouge, vert, bleu, opacité. */
export type Picture = { width: number; height: number; data: Uint8ClampedArray };
export const newPicture = (width: number, height: number): Picture => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

/** Une image découpée, à poser à (x, y) pixels de l'origine de l'objet. */
export type Slice = {
  x: number;
  y: number;
  /** Null : le sol. Sinon, la rangée de cases, qui décide de ce qui passe devant. */
  row: number | null;
  image: Picture;
};

type Around = { left: number; right: number; back: number };
const NOTHING: Around = { left: 0, right: 0, back: 0 };

export class Baker {
  readonly #scale: number;
  readonly #width: number;
  readonly #height: number;
  /** Position de l'origine de l'objet dans l'image, en pixels finaux. */
  readonly #ox: number;
  readonly #oy: number;
  readonly #near: Float32Array;
  readonly #base: Uint32Array;
  readonly #normal: Float32Array;
  readonly #place: Float32Array;
  readonly #gloss: Float32Array;
  readonly #lit: Float32Array;
  readonly #litWidth: number;
  readonly #litHeight: number;
  readonly #litLeft: number;
  readonly #litTop: number;
  /** Les pixels finis, avant les contours. */
  #done: { color: Float32Array; alpha: Uint8Array; row: Int16Array; near: Float32Array } | null = null;
  /** Brillance des prochaines formes, de 0 à 1. */
  gloss = 0;
  /** Lumière propre des prochaines formes : lampes, écume. */
  glow = 0;

  /** `scale` agrandit le dessin, pour les icônes. `around` : place en plus autour, aux coordonnées négatives à gauche et au fond. */
  constructor(w: number, d: number, h: number, scale = 1, { left, right, back }: Around = NOTHING) {
    this.#scale = scale;
    const across = (TILE_W / 2) * scale;
    const down = (TILE_H / 2) * scale;
    this.#ox = Math.ceil((d + 1 + left) * across) + MARGIN;
    this.#oy = Math.ceil((h * TILE_Z + TILE_H) * scale + (left + back) * down) + MARGIN;
    // Les ombres partent vers la droite, d'autant plus loin que l'objet est haut.
    this.#width = Math.ceil(this.#ox + (w + 1 + right + back) * across + h * 40 * scale) + MARGIN;
    this.#height = Math.ceil(this.#oy + (w + d + 2 + right) * down) + MARGIN;
    const size = this.#width * this.#height * SAMPLES ** 2;
    this.#near = new Float32Array(size).fill(-Infinity);
    this.#base = new Uint32Array(size);
    this.#normal = new Float32Array(size * 3);
    this.#place = new Float32Array(size * 3);
    this.#gloss = new Float32Array(size);
    const corners = [-1 - left, w + right + 1].flatMap((x) => [-1 - back, d + 1].flatMap((y) => [-0.3, h + 0.5].map((z): Vec => [x, y, z])));
    const us = corners.map((corner) => dot(corner, SIDE));
    const vs = corners.map((corner) => dot(corner, RISE));
    this.#litLeft = Math.min(...us);
    this.#litTop = Math.min(...vs);
    this.#litWidth = Math.ceil((Math.max(...us) - this.#litLeft) * SHADOW_SCALE);
    this.#litHeight = Math.ceil((Math.max(...vs) - this.#litTop) * SHADOW_SCALE);
    this.#lit = new Float32Array(this.#litWidth * this.#litHeight).fill(-Infinity);
  }

  #toPixels(at: Vec): Flat {
    const [x, y] = project(...at);
    return [(x * this.#scale + this.#ox) * SAMPLES, (y * this.#scale + this.#oy) * SAMPLES];
  }
  #toLight(at: Vec): Flat {
    return [(dot(at, SIDE) - this.#litLeft) * SHADOW_SCALE, (dot(at, RISE) - this.#litTop) * SHADOW_SCALE];
  }

  #plot(i: number, near: number, x: number, y: number, z: number, normal: Vec, paint: Paint): void {
    if (near <= this.#near[i]!) return;
    const color = typeof paint === "number" ? paint : paint(x, y, z);
    if (color === null) return;
    this.#near[i] = near;
    this.#base[i] = color;
    this.#normal.set(normal, i * 3);
    this.#place[i * 3] = x;
    this.#place[i * 3 + 1] = y;
    this.#place[i * 3 + 2] = z;
    // Une seule case mémoire : la brillance d'un côté de zéro, la lumière propre de l'autre.
    this.#gloss[i] = this.glow > 0 ? -this.glow : this.gloss;
  }

  /** `normals` : une par sommet, pour arrondir les facettes. */
  triangle(a: Vec, b: Vec, c: Vec, paint: Paint, shadow = true, normals: readonly [Vec, Vec, Vec] | null = null): void {
    let flat = unit(cross(minus(b, a), minus(c, a)));
    if (dot(flat, VIEW) < 0) flat = [-flat[0], -flat[1], -flat[2]];
    const wide = this.#width * SAMPLES;
    const high = this.#height * SAMPLES;
    scan(this.#toPixels(a), this.#toPixels(b), this.#toPixels(c), wide, high, (px, py, u, v, w) => {
      const x = a[0] * u + b[0] * v + c[0] * w;
      const y = a[1] * u + b[1] * v + c[1] * w;
      const z = a[2] * u + b[2] * v + c[2] * w;
      let normal = flat;
      if (normals) {
        const mix = (k: 0 | 1 | 2) => normals[0][k] * u + normals[1][k] * v + normals[2][k] * w;
        normal = unit([mix(0), mix(1), mix(2)]);
        if (dot(normal, flat) < 0) normal = [-normal[0], -normal[1], -normal[2]];
      }
      this.#plot(py * wide + px, x * VIEW[0] + y * VIEW[1] + z * VIEW[2], x, y, z, normal, paint);
    });
    if (!shadow) return;
    const holes = typeof paint === "function";
    scan(this.#toLight(a), this.#toLight(b), this.#toLight(c), this.#litWidth, this.#litHeight, (px, py, u, v, w) => {
      const at: Vec = [a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w];
      const depth = dot(at, KEY);
      const i = py * this.#litWidth + px;
      if (depth > this.#lit[i]! && (!holes || paint(...at) !== null)) this.#lit[i] = depth;
    });
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, paint: Paint, shadow = true): void {
    this.triangle(a, b, c, paint, shadow);
    this.triangle(a, c, d, paint, shadow);
  }

  /** Une barre ronde. `thick` est son épaisseur en pixels : poteaux, câbles, rampes. */
  line(a: Vec, b: Vec, color: number, thick = 1): void {
    const wide = this.#width * SAMPLES;
    const [ax, ay] = this.#toPixels(a);
    const [bx, by] = this.#toPixels(b);
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [-(by - ay) / length, (bx - ax) / length];
    const half = (thick * SAMPLES * this.#scale) / 2;
    const along = unit(minus(b, a));
    const side = unit(cross(along, VIEW));
    const front = cross(side, along);
    const steps = Math.ceil(length * 1.5);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const at: Vec = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      for (let k = -half; k <= half; k += 0.5) {
        const px = Math.floor(ax + (bx - ax) * t + nx * k);
        const py = Math.floor(ay + (by - ay) * t + ny * k);
        if (px < 0 || py < 0 || px >= wide || py >= this.#height * SAMPLES) continue;
        const across = k / (half + 0.01);
        const round = Math.sqrt(1 - across * across);
        // Le côté gauche ou droit de l'écran selon le sens du trait.
        const sign = dot(side, [1, -1, 0]) * nx + side[2] * -ny > 0 ? 1 : -1;
        const normal = unit([front[0] * round + side[0] * across * sign, front[1] * round + side[1] * across * sign, front[2] * round + side[2] * across * sign]);
        this.#plot(py * wide + px, dot(at, VIEW) + 0.02 + round * 0.01, ...at, normal, color);
      }
      const [lx, ly] = this.#toLight(at);
      const reach = Math.max(0, Math.round(thick * 0.5));
      for (let ox = -reach; ox <= reach; ox++) {
        const [sx, sy] = [Math.floor(lx) + ox, Math.floor(ly)];
        if (sx < 0 || sy < 0 || sx >= this.#litWidth || sy >= this.#litHeight) continue;
        const j = sy * this.#litWidth + sx;
        this.#lit[j] = Math.max(this.#lit[j]!, dot(at, KEY));
      }
    }
  }

  floor(x: number, y: number, w: number, d: number, paint: Paint, z = 0): void {
    this.quad([x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z], paint);
  }

  box(x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint, top: Paint = paint): void {
    const [X, Y, Z] = [x + w, y + d, z + h];
    this.quad([x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z], paint);
    this.quad([X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z], paint);
    this.quad([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z], top);
    // Les faces cachées ne se voient pas, mais elles font de l'ombre.
    this.#shade([x, y, z], [X, y, z], [X, y, Z], [x, y, Z]);
    this.#shade([x, y, z], [x, Y, z], [x, Y, Z], [x, y, Z]);
  }

  #shade(a: Vec, b: Vec, c: Vec, d: Vec): void {
    for (const [p, q, r] of [[a, b, c], [a, c, d]] as const) {
      scan(this.#toLight(p), this.#toLight(q), this.#toLight(r), this.#litWidth, this.#litHeight, (px, py, u, v, w) => {
        const depth = dot(p, KEY) * u + dot(q, KEY) * v + dot(r, KEY) * w;
        const i = py * this.#litWidth + px;
        if (depth > this.#lit[i]!) this.#lit[i] = depth;
      });
    }
  }

  /** Toit à deux pentes, faîtage le long de x. */
  roof(x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint, gable: Paint): void {
    const [X, Y, m, Z] = [x + w, y + d, y + d / 2, z + h];
    this.quad([x, Y, z], [X, Y, z], [X, m, Z], [x, m, Z], paint);
    this.quad([x, y, z], [X, y, z], [X, m, Z], [x, m, Z], paint);
    this.triangle([X, y, z], [X, Y, z], [X, m, Z], gable);
    this.triangle([x, y, z], [x, Y, z], [x, m, Z], gable);
  }

  /** Cylindre, cône ou tronc de cône. */
  cone(x: number, y: number, z: number, r: number, R: number, h: number, paint: Paint, top: Paint | null = paint): void {
    const n = 28;
    const slope = (r - R) / (h || 1);
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * 2 * Math.PI, ((i + 1) / n) * 2 * Math.PI];
      const at = (angle: number, radius: number, height: number): Vec => [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, height];
      const out = (angle: number): Vec => unit([Math.cos(angle), Math.sin(angle), slope]);
      this.triangle(at(a, r, z), at(b, r, z), at(b, R, z + h), paint, true, [out(a), out(b), out(b)]);
      this.triangle(at(a, r, z), at(b, R, z + h), at(a, R, z + h), paint, true, [out(a), out(b), out(a)]);
      if (top !== null && R > 0) this.triangle([x, y, z + h], at(a, R, z + h), at(b, R, z + h), top);
    }
  }

  /** `squash` l'aplatit, `stretch` l'allonge le long de x. */
  ball(x: number, y: number, z: number, r: number, paint: Paint, squash = 1, stretch = 1): void {
    const [rows, columns] = r < 0.12 ? [5, 8] : [10, 18];
    const out = (i: number, j: number): Vec => {
      const [up, turn] = [(i / rows) * Math.PI, (j / columns) * 2 * Math.PI];
      return [Math.sin(up) * Math.cos(turn), Math.sin(up) * Math.sin(turn), Math.cos(up)];
    };
    const at = ([a, b, c]: Vec): Vec => [x + r * stretch * a, y + r * b, z + r * squash * c];
    const lean = ([a, b, c]: Vec): Vec => unit([a / stretch, b, c / squash]);
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < columns; j++) {
        const [a, b, c, d] = [out(i, j), out(i, j + 1), out(i + 1, j + 1), out(i + 1, j)];
        this.triangle(at(a), at(b), at(c), paint, true, [lean(a), lean(b), lean(c)]);
        this.triangle(at(a), at(c), at(d), paint, true, [lean(a), lean(c), lean(d)]);
      }
    }
  }

  /** Une plaque découpée, debout face à l'allée : panneaux, étoiles. `shape` est en (x, z). */
  plate(shape: readonly Flat[], y: number, thick: number, paint: Paint, side: Paint = paint): void {
    const zs = shape.map(([, z]) => z);
    const xs = shape.map(([x]) => x);
    const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const cut: Paint = (px, py, pz) => (contains(shape, px, pz) ? (typeof paint === "number" ? paint : paint(px, py, pz)) : null);
    this.quad([left, y + thick, low], [right, y + thick, low], [right, y + thick, high], [left, y + thick, high], cut);
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      this.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + thick, b[1]], [a[0], y + thick, a[1]], side);
    });
  }

  /** Fait glisser un profil le long d'un chemin : toboggans, tubes, rails. */
  sweep(path: readonly Vec[], profile: readonly Flat[], paint: Paint): void {
    // Direction du profil en chaque point : elle donne la courbure entre deux facettes.
    const bends = profile.map((_, j): Flat => {
      const [a, b] = [profile[Math.max(0, j - 1)]!, profile[Math.min(profile.length - 1, j + 1)]!];
      return [-(b[1] - a[1]), b[0] - a[0]];
    });
    const sections = path.map((point, i) => {
      const along = unit(minus(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!));
      const side = unit(cross(along, [0, 0, 1]));
      const up = cross(side, along);
      const place = ([a, b]: Flat, from: Vec): Vec => [from[0] + side[0] * a + up[0] * b, from[1] + side[1] * a + up[1] * b, from[2] + side[2] * a + up[2] * b];
      return { points: profile.map((spot) => place(spot, point)), normals: bends.map((bend) => unit(place(bend, [0, 0, 0]))) };
    });
    for (let i = 1; i < sections.length; i++) {
      const [before, after] = [sections[i - 1]!, sections[i]!];
      for (let j = 1; j < profile.length; j++) {
        const [a, b, c, d] = [before.points[j - 1]!, before.points[j]!, after.points[j]!, after.points[j - 1]!];
        const [na, nb, nc, nd] = [before.normals[j - 1]!, before.normals[j]!, after.normals[j]!, after.normals[j - 1]!];
        this.triangle(a, b, c, paint, true, [na, nb, nc]);
        this.triangle(a, c, d, paint, true, [na, nc, nd]);
      }
    }
  }

  /** Bassin creusé : le trou dans les dalles, ses parois et l'eau. */
  pool(shape: readonly Flat[], water: Paint, wall: Paint, depth = 0.16): void {
    const xs = shape.map(([x]) => x);
    const ys = shape.map(([, y]) => y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const inside: Paint = (px, py, pz) => (contains(shape, px, py) ? (typeof water === "number" ? water : water(px, py, pz)) : null);
    const before = this.gloss;
    this.gloss = 0.35;
    const [X, Y] = [Math.max(...xs), Math.max(...ys)];
    // Le fond ne fait d'ombre sur rien.
    this.quad([x, y, -depth], [X, y, -depth], [X, Y, -depth], [x, Y, -depth], inside, false);
    this.gloss = before;
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      this.quad([a[0], a[1], -depth], [b[0], b[1], -depth], [b[0], b[1], 0], [a[0], a[1], 0], wall);
    });
  }

  /** Part de lumière principale reçue, de 0 (à l'ombre) à 1. */
  #sun(x: number, y: number, z: number): number {
    const [u, v] = this.#toLight([x, y, z]);
    const depth = x * KEY[0] + y * KEY[1] + z * KEY[2] - 0.035;
    let lit = 0;
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]] as const) {
      const [px, py] = [Math.floor(u + ox), Math.floor(v + oy)];
      if (px < 0 || py < 0 || px >= this.#litWidth || py >= this.#litHeight || this.#lit[py * this.#litWidth + px]! <= depth + 0.07) lit += 1;
    }
    return lit / 5;
  }

  /** Creux et pieds des objets : plus sombres, car le ciel y entre moins. */
  #hollow(i: number, wide: number): number {
    let covered = 0;
    const [x, y, z] = [this.#place[i * 3]!, this.#place[i * 3 + 1]!, this.#place[i * 3 + 2]!];
    const [nx, ny, nz] = [this.#normal[i * 3]!, this.#normal[i * 3 + 1]!, this.#normal[i * 3 + 2]!];
    for (let k = 0; k < 14; k++) {
      const angle = k * 2.4 + (i % 7);
      const reach = (3 + k * 1.15) * SAMPLES * this.#scale * 0.9;
      const j = i + Math.round(Math.cos(angle) * reach) + Math.round(Math.sin(angle) * reach) * wide;
      if (j < 0 || j >= this.#near.length || this.#near[j] === -Infinity) continue;
      const [dx, dy, dz] = [this.#place[j * 3]! - x, this.#place[j * 3 + 1]! - y, this.#place[j * 3 + 2]! - z];
      const far = Math.hypot(dx, dy, dz);
      const above = (dx * nx + dy * ny + dz * nz) / (far || 1);
      if (far < 0.75 && above > 0.12) covered += above * (1 - far / 0.75);
    }
    return Math.min(1, covered / 5);
  }

  /** Cases de 8 pixels où une forme a bougé depuis `like`, avec la portée des creux autour. */
  #moved(like: Baker): Uint8Array {
    const wide = Math.ceil(this.#width / CELL) + 1;
    const cells = new Uint8Array(wide * (Math.ceil(this.#height / CELL) + 1));
    const line = this.#width * SAMPLES;
    for (let i = 0; i < this.#near.length; i++) {
      if (this.#near[i] !== like.#near[i]) cells[Math.floor(i / line / (SAMPLES * CELL)) * wide + Math.floor((i % line) / (SAMPLES * CELL))] = 1;
    }
    return spread(cells, wide, 3);
  }
  /** Cases de la carte des ombres qui ont changé depuis `like`. */
  #relit(like: Baker): Uint8Array {
    const wide = Math.ceil(this.#litWidth / 16) + 1;
    const cells = new Uint8Array(wide * (Math.ceil(this.#litHeight / 16) + 1));
    for (let i = 0; i < this.#lit.length; i++) {
      if (this.#lit[i] !== like.#lit[i]) cells[(Math.floor(i / this.#litWidth) >> 4) * wide + ((i % this.#litWidth) >> 4)] = 1;
    }
    return spread(cells, wide, 1);
  }

  /** `like` : une image du même objet, déjà finie et de même taille. Ce qui n'a pas changé est repris tel quel. */
  finish(like: Baker | null = null): Slice[] {
    const [width, height] = [this.#width, this.#height];
    const moved = like && this.#moved(like);
    const relit = like && this.#relit(like);
    const same = (px: number, py: number): boolean => {
      if (!like || !moved || !relit || moved[(py >> 3) * (Math.ceil(width / CELL) + 1) + (px >> 3)]) return false;
      for (let k = 0; k < SAMPLES ** 2; k++) {
        const i = (py * SAMPLES + Math.floor(k / SAMPLES)) * width * SAMPLES + px * SAMPLES + (k % SAMPLES);
        if (this.#base[i] !== like.#base[i] || this.#gloss[i] !== like.#gloss[i]) return false;
        if (k % 4) continue;
        const [gx, gy] = [(px + 0.5 - this.#ox) / this.#scale, (py + 0.5 - this.#oy) / this.#scale];
        const at: Vec = this.#near[i] === -Infinity ? [gx / TILE_W + gy / TILE_H, gy / TILE_H - gx / TILE_W, 0] : [this.#place[i * 3]!, this.#place[i * 3 + 1]!, this.#place[i * 3 + 2]!];
        const [u, v] = this.#toLight(at);
        if (u >= 0 && v >= 0 && u < this.#litWidth && v < this.#litHeight && relit[(Math.floor(v) >> 4) * (Math.ceil(this.#litWidth / 16) + 1) + (Math.floor(u) >> 4)]) return false;
      }
      return true;
    };
    const wide = width * SAMPLES;
    const color = new Float32Array(width * height * 3);
    const alpha = new Uint8Array(width * height);
    const row = new Int16Array(width * height).fill(EMPTY);
    const near = new Float32Array(width * height).fill(-Infinity);
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const out = py * width + px;
        if (same(px, py)) {
          const { color: old, alpha: solidity, row: rows, near: depths } = like!.#done!;
          for (let c = 0; c < 3; c++) color[out * 3 + c] = old[out * 3 + c]!;
          [alpha[out], row[out], near[out]] = [solidity[out]!, rows[out]!, depths[out]!];
          continue;
        }
        let [solid, onGround, best, shaded] = [0, 0, -1, 0];
        for (let k = 0; k < SAMPLES ** 2; k++) {
          const i = (py * SAMPLES + Math.floor(k / SAMPLES)) * wide + px * SAMPLES + (k % SAMPLES);
          if (this.#near[i] === -Infinity) {
            const [gx, gy] = [(px + 0.5 - this.#ox) / this.#scale, (py + 0.5 - this.#oy) / this.#scale];
            if (k === 4) shaded = 1 - this.#sun(gx / TILE_W + gy / TILE_H, gy / TILE_H - gx / TILE_W, 0);
            continue;
          }
          solid += 1;
          if (this.#place[i * 3 + 2]! < GROUND_Z) onGround += 1;
          if (best < 0 || this.#near[i]! > this.#near[best]!) best = i;
        }
        if (solid < 4) {
          if (shaded > 0.5) {
            alpha[out] = 1;
            row[out] = GROUND_ROW;
          }
          continue;
        }
        const ground = onGround * 2 > solid;
        const sum = [0, 0, 0];
        let [count, hollow] = [0, -1];
        for (let k = 0; k < SAMPLES ** 2; k++) {
          const i = (py * SAMPLES + Math.floor(k / SAMPLES)) * wide + px * SAMPLES + (k % SAMPLES);
          if (this.#near[i] === -Infinity || this.#place[i * 3 + 2]! < GROUND_Z !== ground) continue;
          // Les creux varient peu à l'intérieur d'un pixel : un essai sur quatre suffit.
          if (hollow < 0 || k % 4 === 0) hollow = this.#hollow(i, wide);
          const lit = this.#light(i, hollow);
          for (let c = 0; c < 3; c++) sum[c]! += lit[c]!;
          count += 1;
        }
        if (count === 0) continue;
        for (let c = 0; c < 3; c++) color[out * 3 + c] = sum[c]! / count;
        alpha[out] = 255;
        near[out] = this.#near[best]!;
        row[out] = ground ? GROUND_ROW : Math.max(0, Math.floor(this.#place[best * 3]!) + Math.floor(this.#place[best * 3 + 1]!));
      }
    }
    this.#done = { color: color.slice(), alpha, row, near };
    this.#outline(color, near, row);
    return this.#slices(color, alpha, row);
  }

  #light(i: number, hollow: number): [number, number, number] {
    const base = this.#base[i]!;
    const own = Math.max(0, -this.#gloss[i]!);
    const normal: Vec = [this.#normal[i * 3]!, this.#normal[i * 3 + 1]!, this.#normal[i * 3 + 2]!];
    const [x, y, z] = [this.#place[i * 3]!, this.#place[i * 3 + 1]!, this.#place[i * 3 + 2]!];
    const facing = Math.max(0, dot(normal, KEY));
    const sun = facing > 0 ? facing * this.#sun(x + normal[0] * 0.03, y + normal[1] * 0.03, z + normal[2] * 0.03) : 0;
    const sky = 0.5 + 0.5 * normal[2];
    const cover = 1 - hollow * 0.55;
    const fill = Math.max(0, dot(normal, FILL));
    const shine = this.#gloss[i]! > 0 && sun > 0 ? Math.max(0, dot(normal, SHINE)) ** 34 * this.#gloss[i]! : 0;
    // Soleil un peu chaud, ciel et ombres un peu bleus.
    const warm = [0.9, 0.85, 0.73];
    const cool = [0.32, 0.34, 0.45];
    const back = [0.17, 0.17, 0.18];
    const result = [16, 8, 0].map((shift, c) => {
      const value = (base >> shift) & 255;
      const received = sun * warm[c]! + (sky * cool[c]! + 0.09 + fill * back[c]!) * cover;
      const lit = value * (received * (1 - own) + own) + shine * 235;
      return lit > 235 ? 235 + (lit - 235) * 0.35 : lit;
    });
    return result as [number, number, number];
  }

  /** Bords foncés de la même couleur, seulement là où une forme se détache de ce qui est derrière. */
  #outline(color: Float32Array, near: Float32Array, row: Int16Array): void {
    const width = this.#width;
    const edges: [number, number][] = [];
    for (let i = width; i < near.length - width; i++) {
      if (row[i]! < 0) continue;
      const far = near[i]! - 0.28;
      const [left, right, up, down] = [near[i - 1]! < far, near[i + 1]! < far, near[i - width]! < far, near[i + width]! < far];
      // Une forme d'un ou deux pixels garde sa couleur, sinon elle deviendrait un trait noir.
      if ((left && right) || (up && down) || (left && near[i + 2]! < far) || (right && near[i - 2]! < far)) continue;
      if (left || right || down) edges.push([i, down || right ? 0.62 : 0.74]);
      else if (up) edges.push([i, 0.86]);
    }
    for (const [i, dim] of edges) {
      color[i * 3]! *= dim;
      color[i * 3 + 1]! *= dim;
      color[i * 3 + 2]! *= dim + 0.06;
    }
  }

  #slices(color: Float32Array, alpha: Uint8Array, row: Int16Array): Slice[] {
    const width = this.#width;
    const boxes = new Map<number, { left: number; right: number; top: number; bottom: number }>();
    for (let i = 0; i < row.length; i++) {
      if (row[i] === EMPTY) continue;
      const [px, py] = [i % width, Math.floor(i / width)];
      const box = boxes.get(row[i]!);
      if (!box) boxes.set(row[i]!, { left: px, right: px, top: py, bottom: py });
      else {
        box.left = Math.min(box.left, px);
        box.right = Math.max(box.right, px);
        box.bottom = py;
      }
    }
    return [...boxes].map(([at, { left, right, top, bottom }]) => {
      const image = newPicture(right - left + 1, bottom - top + 1);
      for (let py = top; py <= bottom; py++) {
        for (let px = left; px <= right; px++) {
          const i = py * width + px;
          if (row[i] !== at) continue;
          const to = ((py - top) * image.width + px - left) * 4;
          if (alpha[i] === 1) image.data.set(SHADOW, to);
          else image.data.set([color[i * 3]!, color[i * 3 + 1]!, color[i * 3 + 2]!, 255], to);
        }
      }
      return { x: left - this.#ox, y: top - this.#oy, row: at === GROUND_ROW ? null : at, image };
    });
  }
}

/** Ombre posée sur ce qu'il y a dessous. */
export const SHADOW = [24, 26, 66, 92] as const;

/** Étend les cases marquées à leurs voisines. */
function spread(cells: Uint8Array, wide: number, by: number): Uint8Array {
  const wider = new Uint8Array(cells.length);
  cells.forEach((marked, i) => {
    if (!marked) return;
    for (let y = -by; y <= by; y++) for (let x = -by; x <= by; x++) if (i + y * wide + x >= 0 && i + y * wide + x < cells.length) wider[i + y * wide + x] = 1;
  });
  return wider;
}

/** Parcourt les pixels d'un triangle, avec le poids de chaque sommet. */
function scan([ax, ay]: Flat, [bx, by]: Flat, [cx, cy]: Flat, width: number, height: number, visit: (px: number, py: number, u: number, v: number, w: number) => void): void {
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-6) return;
  const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const right = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
  const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const bottom = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
  const [vx, vy] = [(cy - ay) / area, -(cx - ax) / area];
  const [wx, wy] = [-(by - ay) / area, (bx - ax) / area];
  for (let py = top; py <= bottom; py++) {
    const sy = py + 0.5 - ay;
    for (let px = left; px <= right; px++) {
      const sx = px + 0.5 - ax;
      const v = sx * vx + sy * vy;
      const w = sx * wx + sy * wy;
      const u = 1 - v - w;
      if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) visit(px, py, u, v, w);
    }
  }
}

/** Mélange deux couleurs. */
export function blend(a: number, b: number, t: number): number {
  const mix = (shift: number) => Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t) << shift;
  return mix(16) | mix(8) | mix(0);
}
/** La même matière, avec un léger grain. */
export const grainy = (color: number, amount = 0.12, size = 22): Paint => (x, y, z) => {
  const n = noise(Math.floor(x * size), Math.floor(y * size + Math.floor(z * size) * 57));
  return blend(color, n > 0.5 ? 0xffffff : 0x201840, Math.abs(n - 0.5) * 2 * amount);
};
