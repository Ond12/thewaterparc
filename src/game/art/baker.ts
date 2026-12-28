/**
 * Petit moteur de rendu 3D qui fabrique les dessins du parc au démarrage, comme les sprites précalculés des jeux de gestion
 * des années 90 : des formes simples, éclairées, réduites à quelques tons par couleur.
 */
export type Vec = readonly [x: number, y: number, z: number];
export type Flat = readonly [x: number, y: number];

/** Taille d'une case à l'écran, et hauteur d'une case vue de côté. */
export const TILE_W = 64;
export const TILE_H = 32;
export const TILE_Z = 39;

export const project = (x: number, y: number, z = 0): Flat => [((x - y) * TILE_W) / 2, ((x + y) * TILE_H) / 2 - z * TILE_Z];
export const unproject = (sx: number, sy: number): Flat => [sx / TILE_W + sy / TILE_H, sy / TILE_H - sx / TILE_W];

/** Une couleur, ou une couleur par endroit. Null : trou. */
export type Paint = number | ((x: number, y: number, z: number) => number | null);

const VIEW: Vec = [0.612, 0.612, 0.5];
const LIGHT: Vec = [-0.35, 0.5, 0.79];
const TONES = 7;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const MARGIN = 6;
/** En dessous, un pixel fait partie du sol : les visiteurs passent toujours devant. */
const GROUND_Z = 0.07;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function unit(a: Vec): Vec {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
}

/** Assombrit vers le bleu nuit ou éclaircit vers le jaune pâle. `tone` va de 0 à 1. */
function shade(color: number, tone: number): number {
  const dark = tone < 0.72;
  const amount = dark ? (0.72 - tone) * 0.85 : (tone - 0.72) * 0.75;
  const mix = (value: number, target: number) => Math.round(value + (target - value) * amount);
  return (mix(color >> 16, dark ? 28 : 255) << 16) | (mix((color >> 8) & 255, dark ? 26 : 250) << 8) | mix(color & 255, dark ? 66 : 214);
}

/** Une image découpée, à poser à (x, y) pixels de l'origine de l'objet. */
export type Slice = {
  x: number;
  y: number;
  /** Null : le sol. Sinon, la rangée de cases, qui décide de ce qui passe devant. */
  row: number | null;
  image: ImageData;
};
export type Baked = {
  slices: Slice[];
  /** Pour savoir si un doigt touche l'objet. */
  mask: { x: number; y: number; width: number; height: number; filled: Uint8Array };
};

export class Baker {
  readonly #width: number;
  readonly #height: number;
  /** Position de l'origine de l'objet dans l'image. */
  readonly #ox: number;
  readonly #oy: number;
  readonly #near: Float32Array;
  readonly #color: Uint8ClampedArray;
  readonly #row: Int16Array;
  readonly #shadow: Uint8Array;

  constructor(w: number, d: number, h: number) {
    // Une case de plus autour : les ombres et les arbres débordent un peu.
    this.#ox = (d + 1) * (TILE_W / 2) + MARGIN;
    this.#oy = Math.ceil(h * TILE_Z) + TILE_H + MARGIN;
    // Les ombres partent vers la droite, d'autant plus loin que l'objet est haut.
    this.#width = this.#ox + (w + 1) * (TILE_W / 2) + Math.ceil(h * 36) + MARGIN;
    this.#height = this.#oy + (w + d + 2) * (TILE_H / 2) + MARGIN;
    const size = this.#width * this.#height;
    this.#near = new Float32Array(size).fill(-Infinity);
    this.#color = new Uint8ClampedArray(size * 4);
    this.#row = new Int16Array(size);
    this.#shadow = new Uint8Array(size);
  }

  #plot(px: number, py: number, near: number, x: number, y: number, z: number, light: number, paint: Paint): void {
    if (px < 0 || py < 0 || px >= this.#width || py >= this.#height) return;
    const i = py * this.#width + px;
    if (near <= this.#near[i]!) return;
    const color = typeof paint === "number" ? paint : paint(x, y, z);
    if (color === null) return;
    const dither = (BAYER[(py & 3) * 4 + (px & 3)]! / 16 - 0.5) * 0.7;
    const tone = Math.min(1, Math.max(0, Math.round(light * TONES + dither) / TONES));
    const shaded = shade(color, tone);
    this.#near[i] = near;
    this.#color[i * 4] = shaded >> 16;
    this.#color[i * 4 + 1] = (shaded >> 8) & 255;
    this.#color[i * 4 + 2] = shaded & 255;
    this.#color[i * 4 + 3] = 255;
    this.#row[i] = z < GROUND_Z ? -1 : Math.max(0, Math.floor(x) + Math.floor(y));
  }

  triangle(a: Vec, b: Vec, c: Vec, paint: Paint, shadow = true): void {
    let normal = unit(cross(minus(b, a), minus(c, a)));
    if (dot(normal, VIEW) < 0) normal = [-normal[0], -normal[1], -normal[2]];
    const light = 0.36 + 0.52 * Math.max(0, dot(normal, LIGHT));
    this.#scan(a, b, c, (px, py, x, y, z) => this.#plot(px, py, x * VIEW[0] + y * VIEW[1] + z * VIEW[2], x, y, z, light, paint));
    if (!shadow || Math.max(a[2], b[2], c[2]) < GROUND_Z) return;
    const drop = ([x, y, z]: Vec): Vec => [x - (LIGHT[0] / LIGHT[2]) * z, y - (LIGHT[1] / LIGHT[2]) * z, 0];
    this.#scan(drop(a), drop(b), drop(c), (px, py) => {
      this.#shadow[py * this.#width + px] = 1;
    });
  }

  #scan(a: Vec, b: Vec, c: Vec, visit: (px: number, py: number, x: number, y: number, z: number) => void): void {
    const [ax, ay] = project(...a);
    const [bx, by] = project(...b);
    const [cx, cy] = project(...c);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) return;
    const left = Math.floor(Math.min(ax, bx, cx) + this.#ox);
    const right = Math.ceil(Math.max(ax, bx, cx) + this.#ox);
    const top = Math.floor(Math.min(ay, by, cy) + this.#oy);
    const bottom = Math.ceil(Math.max(ay, by, cy) + this.#oy);
    // Les poids des trois sommets varient de façon régulière d'un pixel à l'autre.
    const [vx, vy] = [(cy - ay) / area, -(cx - ax) / area];
    const [wx, wy] = [-(by - ay) / area, (bx - ax) / area];
    for (let py = Math.max(0, top); py <= bottom && py < this.#height; py++) {
      const sy = py + 0.5 - this.#oy - ay;
      for (let px = Math.max(0, left); px <= right && px < this.#width; px++) {
        const sx = px + 0.5 - this.#ox - ax;
        const v = sx * vx + sy * vy;
        const w = sx * wx + sy * wy;
        const u = 1 - v - w;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        visit(px, py, a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w);
      }
    }
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, paint: Paint, shadow = true): void {
    this.triangle(a, b, c, paint, shadow);
    this.triangle(a, c, d, paint, shadow);
  }

  /** Un trait d'épaisseur fixe en pixels : poteaux, câbles, rampes. */
  line(a: Vec, b: Vec, color: number, thick = 1, light = 0.72): void {
    const [ax, ay] = project(...a);
    const [bx, by] = project(...b);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const at: Vec = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const px = Math.floor(ax + (bx - ax) * t + this.#ox);
      const py = Math.floor(ay + (by - ay) * t + this.#oy);
      const steep = Math.abs(by - ay) > Math.abs(bx - ax);
      for (let k = 0; k < thick; k++) {
        this.#plot(px + (steep ? k : 0), py + (steep ? 0 : k), dot(at, VIEW) + 0.02, ...at, light - (k > 0 ? 0.22 : 0), color);
      }
    }
  }

  floor(x: number, y: number, w: number, d: number, paint: Paint, z = 0): void {
    this.quad([x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z], paint, z > GROUND_Z);
  }

  box(x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint, top: Paint = paint): void {
    const [X, Y, Z] = [x + w, y + d, z + h];
    this.quad([x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z], paint);
    this.quad([X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z], paint);
    this.quad([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z], top);
  }

  /** Toit à deux pentes, faîtage le long de x. */
  roof(x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint, gable: Paint): void {
    const [X, Y, m, Z] = [x + w, y + d, y + d / 2, z + h];
    this.quad([x, Y, z], [X, Y, z], [X, m, Z], [x, m, Z], paint);
    this.quad([x, y, z], [X, y, z], [X, m, Z], [x, m, Z], paint);
    this.triangle([X, y, z], [X, Y, z], [X, m, Z], gable);
  }

  /** Cylindre, cône ou tronc de cône. */
  cone(x: number, y: number, z: number, r: number, R: number, h: number, paint: Paint, top: Paint | null = paint): void {
    const n = 20;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * 2 * Math.PI, ((i + 1) / n) * 2 * Math.PI];
      const at = (angle: number, radius: number, height: number): Vec => [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, height];
      this.quad(at(a, r, z), at(b, r, z), at(b, R, z + h), at(a, R, z + h), paint);
      if (top !== null && R > 0) this.triangle([x, y, z + h], at(a, R, z + h), at(b, R, z + h), top);
    }
  }

  /** `squash` l'aplatit, `stretch` l'allonge le long de x. */
  ball(x: number, y: number, z: number, r: number, paint: Paint, squash = 1, stretch = 1): void {
    const [rows, columns] = [8, 14];
    const at = (i: number, j: number): Vec => {
      const [up, turn] = [(i / rows) * Math.PI, (j / columns) * 2 * Math.PI];
      return [x + r * stretch * Math.sin(up) * Math.cos(turn), y + r * Math.sin(up) * Math.sin(turn), z + r * squash * Math.cos(up)];
    };
    for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) this.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), paint);
  }

  /** Fait glisser un profil le long d'un chemin : toboggans, tubes, rails. */
  sweep(path: readonly Vec[], profile: readonly Flat[], paint: Paint): void {
    const sections = path.map((point, i) => {
      const along = unit(minus(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!));
      const side = unit(cross(along, [0, 0, 1]));
      const up = cross(side, along);
      return profile.map(([a, b]): Vec => [point[0] + side[0] * a + up[0] * b, point[1] + side[1] * a + up[1] * b, point[2] + side[2] * a + up[2] * b]);
    });
    for (let i = 1; i < sections.length; i++) {
      const [before, after] = [sections[i - 1]!, sections[i]!];
      for (let j = 1; j < profile.length; j++) this.quad(before[j - 1]!, before[j]!, after[j]!, after[j - 1]!, paint);
    }
  }

  /** Bassin creusé : le trou dans `deck`, ses parois et l'eau. */
  pool(shape: readonly Flat[], water: Paint, wall = 0xbfeef0, depth = 0.16): void {
    const xs = shape.map(([x]) => x);
    const ys = shape.map(([, y]) => y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const inside: Paint = (px, py, pz) => (contains(shape, px, py) ? (typeof water === "number" ? water : water(px, py, pz)) : null);
    this.floor(x, y, Math.max(...xs) - x, Math.max(...ys) - y, inside, -depth);
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      this.quad([a[0], a[1], -depth], [b[0], b[1], -depth], [b[0], b[1], 0], [a[0], a[1], 0], wall, false);
    });
  }

  finish(): Baked {
    this.#outline();
    const rows = new Map<number, { left: number; right: number; top: number; bottom: number }>();
    const filled = new Uint8Array(this.#near.length);
    for (let i = 0; i < filled.length; i++) {
      const solid = this.#near[i]! > -Infinity;
      if (solid) filled[i] = 1;
      const onGround = !solid || this.#row[i] === -1;
      if (onGround && this.#shadow[i]) {
        if (!solid) this.#color.set([20, 26, 60, 78], i * 4);
        else for (let k = 0; k < 3; k++) this.#color[i * 4 + k]! *= [0.66, 0.7, 0.8][k]!;
      }
      if (this.#color[i * 4 + 3] === 0) continue;
      if (!solid) this.#row[i] = -1;
      const [px, py] = [i % this.#width, Math.floor(i / this.#width)];
      const box = rows.get(this.#row[i]!);
      if (!box) rows.set(this.#row[i]!, { left: px, right: px, top: py, bottom: py });
      else {
        if (px < box.left) box.left = px;
        if (px > box.right) box.right = px;
        box.bottom = py;
      }
    }
    const slices = [...rows].map(([row, { left, right, top, bottom }]): Slice => {
      const image = new ImageData(right - left + 1, bottom - top + 1);
      for (let py = top; py <= bottom; py++) {
        for (let px = left; px <= right; px++) {
          const i = py * this.#width + px;
          if (this.#row[i] !== row || this.#color[i * 4 + 3] === 0) continue;
          const to = ((py - top) * image.width + px - left) * 4;
          for (let k = 0; k < 4; k++) image.data[to + k] = this.#color[i * 4 + k]!;
        }
      }
      return { x: left - this.#ox, y: top - this.#oy, row: row === -1 ? null : row, image };
    });
    return { slices, mask: { x: -this.#ox, y: -this.#oy, width: this.#width, height: this.#height, filled } };
  }

  /** Un contour sombre là où une forme passe devant une autre. */
  #outline(): void {
    const width = this.#width;
    const edges: number[] = [];
    for (let i = width; i < this.#near.length - width; i++) {
      if (this.#near[i] === -Infinity || this.#row[i] === -1) continue;
      const near = this.#near[i]!;
      const far = near - 0.3;
      if (this.#near[i - 1]! < far || this.#near[i + 1]! < far || this.#near[i - width]! < far || this.#near[i + width]! < far) edges.push(i);
    }
    for (const i of edges) for (let k = 0; k < 3; k++) this.#color[i * 4 + k]! *= [0.62, 0.6, 0.72][k]!;
  }
}

/** Appelé pour chaque pixel de sol : écrit pour aller vite. */
export function contains(shape: readonly Flat[], x: number, y: number): boolean {
  let inside = false;
  let before = shape[shape.length - 1]!;
  for (let i = 0; i < shape.length; i++) {
    const at = shape[i]!;
    if (at[1] > y !== before[1] > y && x < ((before[0] - at[0]) * (y - at[1])) / (before[1] - at[1]) + at[0]) inside = !inside;
    before = at;
  }
  return inside;
}

/** Courbe douce qui passe par tous les points. */
export function curve(points: readonly Vec[], steps = 8): Vec[] {
  const path: Vec[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(points.length - 1, i + 2)]!];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const at = (k: 0 | 1 | 2) =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t ** 2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      path.push([at(0), at(1), at(2)]);
    }
  }
  return [...path, points.at(-1)!];
}

/** Ovale, ou rectangle aux coins arrondis quand `square` dépasse 2. */
export function oval(cx: number, cy: number, rx: number, ry: number, square = 2, n = 40): Flat[] {
  return Array.from({ length: n }, (_, i): Flat => {
    const angle = (i / n) * 2 * Math.PI;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [cx + rx * Math.sign(c) * Math.abs(c) ** (2 / square), cy + ry * Math.sign(s) * Math.abs(s) ** (2 / square)];
  });
}
