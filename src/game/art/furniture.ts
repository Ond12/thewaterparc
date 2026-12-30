import { blend, contains, edgeDistance, grainy, noise, oval, smooth, type Baker, type Flat, type Paint, type Vec } from "./baker.ts";

export const WHITE = 0xf6f1e4;
export const RED = 0xdf3f36;
export const YELLOW = 0xffc52b;
export const BLUE = 0x2b77cf;
export const ORANGE = 0xf98326;
export const PINK = 0xec4f95;
export const GREEN = 0x46a53b;
export const PURPLE = 0x8552c4;
export const TEAL = 0x17a3a6;
export const WOOD = 0xb27443;
export const STEEL = 0xb4c0cc;
export const DARK = 0x33405a;
export const SAND = 0xf3d795;
export const GOLD = 0xf6b62c;
export const TAU = 2 * Math.PI;

const mod = (value: number, by: number) => ((value % by) + by) % by;

/** Eau d'un bassin : carrelage au fond, plus foncé vers le milieu, réseau de reflets et liseré le long du bord. */
export function water(shape: readonly Flat[], t: number, shallow = 0x5fd6e6, deep = 0x1f9fd2, tiles = true): Paint {
  return (x, y) => {
    const edge = edgeDistance(shape, x, y);
    const wobble = Math.sin(x * 6 + t * TAU) * 0.02;
    let color = blend(shallow, deep, Math.min(1, edge / 0.85));
    if (tiles && (mod(x * 4 + wobble, 1) < 0.1 || mod(y * 4 + wobble, 1) < 0.1)) color = blend(color, 0x0f6fa8, 0.16);
    const a = Math.sin(x * 4.3 + 1.4 * Math.sin(y * 3.1 + t * TAU) + 0.7 * Math.sin(y * 7.7 - x * 2.2));
    const b = Math.sin(y * 4.9 + 1.4 * Math.sin(x * 3.7 - t * TAU) + 0.7 * Math.sin(x * 6.9 + y * 1.7));
    const net = Math.abs(a + b);
    if (net < 0.13) color = blend(color, 0xf0ffff, 0.75);
    else if (net < 0.3) color = blend(color, 0xc8f8fb, 0.35);
    // La paroi du fond met le bord à l'ombre ; ailleurs, un liseré d'écume.
    if (edge < 0.045 + 0.015 * Math.sin((x + y) * 9 + t * TAU)) color = blend(color, 0xf4ffff, 0.6);
    return color;
  };
}

/** Dalles : joints fins, teintes un peu différentes d'une dalle à l'autre, usure. */
export const paving = (color: number, joint: number, holes: readonly (readonly Flat[])[] = [], size = 0.5): Paint => (x, y) => {
  if (holes.some((shape) => contains(shape, x, y))) return null;
  const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
  const [fx, fy] = [mod(x / size, 1), mod(y / size, 1)];
  if (fx < 0.055 || fy < 0.055) return joint;
  const tone = noise(i + 3.1, j + 7.7);
  let shade = blend(color, tone > 0.5 ? 0xffffff : joint, Math.abs(tone - 0.5) * 0.45);
  // Reflet sur l'arête, comme une dalle un peu bombée.
  if (fx > 0.93 || fy > 0.93) shade = blend(shade, 0xffffff, 0.3);
  // Traces d'eau autour des bassins
  const wet = holes.length > 0 ? Math.min(...holes.map((shape) => edgeDistance(shape, x, y))) : 9;
  if (wet < 0.62 && smooth(x * 3.4, y * 3.4) > 0.55 + wet * 0.35) shade = blend(shade, 0x5f8aa0, 0.3);
  return shade;
};

export const stripes = (a: number, b: number, width: number, axis: 0 | 1 | 2 = 0): Paint => (...at) => (Math.floor(at[axis] / width + 1e-4) % 2 === 0 ? a : b);

/** Lames de bois dans le sens de y ou de x, avec les veines et les clous. */
export const planks = (color = 0xc98e54, width = 0.16, across: 0 | 1 = 0): Paint => (x, y) => {
  const [side, along] = across === 0 ? [x, y] : [y, x];
  const board = Math.floor(side / width);
  const gap = mod(side / width, 1);
  if (gap < 0.1) return blend(color, 0x3a2418, 0.6);
  const end = mod(along + noise(board, 1) * 2, 1.4);
  if (end < 0.03) return blend(color, 0x3a2418, 0.5);
  if (end < 0.1 && end > 0.06 && (Math.abs(gap - 0.3) < 0.09 || Math.abs(gap - 0.75) < 0.09)) return 0x6b4a30;
  const grain = smooth(board * 5 + gap * 5, along * 3);
  return blend(color, grain > 0.5 ? 0xf0c48c : 0x7d4e2a, Math.abs(grain - 0.5) * 0.55);
};

export const sand: Paint = (x, y) => {
  const ripple = Math.sin(x * 9 + smooth(x * 2, y * 2) * 7 + y * 3);
  const grain = noise(Math.floor(x * 34), Math.floor(y * 34));
  const color = blend(SAND, ripple > 0 ? 0xfff0c4 : 0xd9b56e, Math.abs(ripple) * 0.28);
  return grain > 0.965 ? 0xb98f56 : grain < 0.03 ? 0xfffbe8 : color;
};
export const lawn = (color = 0x6ab83f): Paint => (x, y) => {
  const n = noise(Math.floor(x * 30), Math.floor(y * 30));
  const patch = smooth(x * 1.7, y * 1.7);
  const base = blend(color, patch > 0.5 ? 0x9ad455 : 0x3f8f33, Math.abs(patch - 0.5) * 0.5);
  return n > 0.985 ? 0xfff6c9 : n > 0.8 ? blend(base, 0xb5e56a, 0.4) : n < 0.2 ? blend(base, 0x2f7a2c, 0.35) : base;
};
export const leaves = (color: number): Paint => (x, y, z) => {
  const n = noise(Math.floor(x * 26), Math.floor(y * 26) + Math.floor(z * 26) * 31);
  return n > 0.66 ? blend(color, 0xc5f07a, 0.4) : n < 0.3 ? blend(color, 0x123d2a, 0.34) : color;
};
/** Tuiles en rangs décalés sur un toit. */
export const shingles = (color: number): Paint => (x, _y, z) => {
  const line = Math.floor(z / 0.085);
  const down = mod(z / 0.085, 1);
  const across = mod(x / 0.17 + (line % 2) * 0.5, 1);
  if (down < 0.2) return blend(color, 0x101430, 0.42);
  if (across < 0.1) return blend(color, 0x101430, 0.28);
  return blend(color, noise(Math.floor(x / 0.17 + (line % 2) * 0.5), line) > 0.5 ? 0xffffff : 0x101430, 0.09);
};
/** Bardage vertical peint. */
export const cladding = (color: number, axis: 0 | 1 = 0, width = 0.12): Paint => (...at) => (mod(at[axis] / width, 1) < 0.14 ? blend(color, 0x1c1c40, 0.3) : color);

/** Bassin complet : margelle arrondie, frise de mosaïque sous le bord, eau. */
export function basin(b: Baker, shape: readonly Flat[], wide: readonly Flat[], paint: Paint, rim: number = WHITE, frieze = 0x1767ac): void {
  const xs = wide.map(([x]) => x);
  const ys = wide.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  b.gloss = 0.25;
  b.floor(
    x,
    y,
    Math.max(...xs) - x,
    Math.max(...ys) - y,
    (px, py) => {
      if (!contains(wide, px, py) || contains(shape, px, py)) return null;
      const angle = Math.atan2(py - y - (Math.max(...ys) - y) / 2, px - x - (Math.max(...xs) - x) / 2);
      return mod(angle * 9, 1) < 0.06 ? blend(rim, 0x33405a, 0.3) : edgeDistance(shape, px, py) < 0.035 ? blend(rim, 0xffffff, 0.6) : rim;
    },
    0.035,
  );
  // Le bord extérieur de la margelle est un peu plus haut que les dalles.
  wide.forEach((a, i) => {
    const c = wide[(i + 1) % wide.length]!;
    b.quad([a[0], a[1], 0], [c[0], c[1], 0], [c[0], c[1], 0.035], [a[0], a[1], 0.035], blend(rim, DARK, 0.25), false);
  });
  b.gloss = 0;
  b.pool(shape, paint, (px, py, pz) => (pz > -0.045 ? rim : pz > -0.11 ? (Math.floor((px + py) * 14) % 2 ? frieze : blend(frieze, 0xffffff, 0.5)) : 0xa9e6ec));
}

export function parasol(b: Baker, x: number, y: number, color: number, height = 0.95, other = WHITE): void {
  b.cone(x, y, 0, 0.11, 0.09, 0.05, 0x8b95a5);
  b.line([x, y, 0], [x, y, height + 0.16], 0xe9e2d0, 1.6);
  const sector = (px: number, py: number) => ((Math.atan2(py - y, px - x) / TAU + 1) * 12) % 12;
  const paint: Paint = (px, py) => {
    const at = sector(px, py);
    if (Math.abs(at - Math.round(at)) < 0.07) return blend(color, 0x201840, 0.35);
    return Math.floor(at) % 2 ? color : other;
  };
  b.cone(x, y, height - 0.1, 0.52, 0.3, 0.13, paint, null);
  b.cone(x, y, height + 0.03, 0.3, 0.02, 0.11, paint, null);
  // Volant festonné
  b.cone(x, y, height - 0.18, 0.52, 0.52, 0.08, (px, py, pz) => (pz < height - 0.18 + Math.abs(mod(sector(px, py), 1) - 0.5) * 0.09 ? null : Math.floor(sector(px, py)) % 2 ? blend(color, 0x201840, 0.12) : other), null);
  b.ball(x, y, height + 0.18, 0.045, YELLOW);
}

export function palm(b: Baker, x: number, y: number, height = 1.9, turn = 0, lean = 0.22): void {
  const at = (t: number): Vec => [x + lean * t * t, y - lean * 0.3 * t * t, t * height];
  const n = 11;
  b.cone(x, y, 0, 0.17, 0.1, 0.1, 0x8a5f38);
  for (let i = 0; i < n; i++) {
    const [px, py, pz] = at(i / n);
    const r = 0.092 - (i / n) * 0.034;
    b.cone(px, py, pz, r * 0.84, r * 1.12, height / n + 0.012, (_a, _b, c) => (mod((c - pz) / (height / n), 1) > 0.8 ? 0x73492a : i % 2 ? 0xa87546 : 0xb98654), 0x9b6b3f);
  }
  const top = at(1);
  const fronds = 11;
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < fronds - layer * 3; i++) {
      const angle = turn + layer * 0.35 + (i / (fronds - layer * 3)) * TAU + noise(i, layer + turn) * 0.25;
      const reach = (layer === 0 ? 0.98 : 0.72) * (0.9 + noise(i + turn, 4) * 0.2);
      const rise = layer === 0 ? 0.16 : 0.38;
      const fall = layer === 0 ? 0.52 : 0.26;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const spine = (t: number): Vec => [top[0] + c * reach * t, top[1] + s * reach * t, top[2] + 0.04 + rise * Math.sin(t * 2.2) - fall * t * t];
      const color = blend(0x3f9a35, 0x86c94a, layer * 0.45 + noise(i, 9) * 0.35);
      const steps = 11;
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        const [p, q] = [spine(t), spine(t + 0.11)];
        const size = 0.25 * Math.sin(Math.min(1, t * 1.25 + 0.16) * Math.PI) + 0.035;
        for (const side of [-1, 1]) {
          const tip: Vec = [p[0] + c * 0.13 - s * size * side, p[1] + s * 0.13 + c * size * side, p[2] - 0.09 - size * 0.2];
          b.triangle(p, q, tip, side > 0 ? color : blend(color, 0x14502c, 0.22));
        }
      }
      for (let k = 0; k < 6; k++) b.line(spine(k / 6), spine((k + 1) / 6), blend(color, 0xe4e58a, 0.45), 0.8);
    }
  }
  for (let i = 0; i < 4; i++) b.ball(top[0] + Math.cos(i * 1.7 + 0.4) * 0.09, top[1] + Math.sin(i * 1.7 + 0.4) * 0.09, top[2] - 0.05, 0.062, i % 2 ? 0x7a4a26 : 0x5f8f2f);
}

/** Feuillage : un tas de petites touffes, plus claires en haut. */
export function foliage(b: Baker, x: number, y: number, z: number, r: number, color: number, seed = 0, squash = 0.85): void {
  b.ball(x, y, z, r * 0.82, leaves(blend(color, 0x123d2a, 0.3)), squash);
  const n = Math.round(16 + r * 30);
  for (let i = 0; i < n; i++) {
    const up = 1 - (i / n) * 1.5;
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    const angle = i * 2.399 + seed;
    const size = r * (0.27 + noise(i, seed) * 0.12);
    const tone = blend(color, up > 0 ? 0xb9e268 : 0x123d2a, Math.abs(up) * 0.3);
    b.ball(x + Math.cos(angle) * flat * r * 0.78, y + Math.sin(angle) * flat * r * 0.78, z + up * r * 0.78 * squash, size, leaves(tone), 0.85);
  }
}

export function flowers(b: Baker, x: number, y: number, z: number, r: number, colors: readonly number[], seed = 0): void {
  const n = Math.round(r * 75);
  for (let i = 0; i < n; i++) {
    const [d, a] = [r * Math.sqrt((i + 0.5) / n), i * 2.399 + seed];
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d];
    const h = 0.09 + noise(i, seed) * 0.07 + (1 - d / r) * 0.05;
    b.ball(px, py, z + 0.03, 0.055, 0x3f8f35, 0.8);
    b.line([px, py, z], [px, py, z + h], 0x3f8f35, 0.7);
    b.ball(px, py, z + h, 0.05, colors[i % colors.length]!, 0.7);
    b.ball(px, py, z + h + 0.03, 0.018, 0xffe36b);
  }
}

/** Jardinière en bois fleurie. */
export function planter(b: Baker, x: number, y: number, w: number, d: number, colors: readonly number[] = [PINK, WHITE, YELLOW]): void {
  b.box(x, y, 0, w, d, 0.17, planks(0xa8683a, 0.09, 1), 0x5b3d25);
  const long = Math.max(w, d);
  for (let i = 0; i < Math.round(long / 0.24); i++) {
    const t = (i + 0.5) / Math.round(long / 0.24);
    flowers(b, x + (w > d ? w * t : w / 2), y + (w > d ? d / 2 : d * t), 0.15, Math.min(w, d) * 0.48, colors, i);
  }
}

export function lounger(b: Baker, x: number, y: number, color: number): void {
  for (const px of [x + 0.03, x + 0.29]) {
    b.line([px, y - 0.02, 0], [px, y + 0.05, 0.13], 0xded6c4, 1.2);
    b.line([px, y + 0.55, 0], [px, y + 0.55, 0.13], 0xded6c4, 1.2);
    b.line([px, y, 0.12], [px, y + 0.64, 0.12], 0xffffff, 1.2);
    b.line([px, y, 0.12], [px, y - 0.27, 0.42], 0xffffff, 1.2);
  }
  const cloth: Paint = (_x, py) => (mod(py * 9, 1) < 0.28 ? blend(color, 0xffffff, 0.75) : color);
  b.box(x + 0.02, y, 0.12, 0.28, 0.62, 0.045, cloth);
  b.quad([x + 0.02, y, 0.165], [x + 0.3, y, 0.165], [x + 0.3, y - 0.27, 0.45], [x + 0.02, y - 0.27, 0.45], cloth);
  b.quad([x + 0.3, y, 0.165], [x + 0.3, y - 0.27, 0.45], [x + 0.3, y - 0.27, 0.4], [x + 0.3, y, 0.12], blend(color, 0x201840, 0.2));
  // Coussin
  b.ball(x + 0.16, y - 0.19, 0.4, 0.085, 0xfffbee, 0.5, 1.25);
}

export function towel(b: Baker, x: number, y: number, color: number, along = false): void {
  const [w, d] = along ? [0.62, 0.32] : [0.32, 0.62];
  b.floor(x, y, w, d, (px, py) => {
    const at = along ? px - x : py - y;
    return at < 0.03 || at > 0.59 ? WHITE : mod(at * 8, 1) < 0.35 ? blend(color, 0xffffff, 0.65) : color;
  }, 0.045);
}

export function bag(b: Baker, x: number, y: number, color: number): void {
  b.box(x, y, 0, 0.17, 0.1, 0.13, stripes(color, WHITE, 0.04), blend(color, 0x201840, 0.35));
  b.line([x + 0.04, y + 0.05, 0.13], [x + 0.085, y + 0.05, 0.21], WHITE, 0.8);
  b.line([x + 0.13, y + 0.05, 0.13], [x + 0.085, y + 0.05, 0.21], WHITE, 0.8);
}

export function ladder(b: Baker, x: number, y: number, facing: "x" | "y" = "x"): void {
  b.gloss = 0.8;
  const p = (out: number, side: number, z: number): Vec => (facing === "x" ? [x + out, y + side, z] : [x + side, y + out, z]);
  for (const side of [0, 0.26]) {
    b.line(p(0.24, side, 0), p(0.24, side, 0.3), 0xe4ebf2, 1.4);
    b.line(p(0.24, side, 0.3), p(0.12, side, 0.38), 0xe4ebf2, 1.4);
    b.line(p(0.12, side, 0.38), p(0, side, 0.3), 0xe4ebf2, 1.4);
    b.line(p(0, side, 0.3), p(0, side, -0.14), 0xe4ebf2, 1.4);
  }
  for (const z of [-0.02, -0.1]) b.line(p(0, 0, z), p(0, 0.26, z), 0xc3ced9, 1.2);
  b.gloss = 0;
}

export function ring(b: Baker, x: number, y: number, z: number, r: number, color: number, thick = 0.07, upright = false): void {
  const n = 20;
  const path = Array.from({ length: n + 1 }, (_, i): Vec => {
    const a = (i / n) * TAU;
    return upright ? [x + Math.cos(a) * r, y, z + Math.sin(a) * r] : [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
  });
  path.slice(1).forEach((to, i) => {
    const from = path[i]!;
    b.ball((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2, thick, Math.floor(i / 2.5) % 2 ? color : WHITE);
  });
}

/** Bouée de sauvetage sur son poteau. */
export function lifebuoy(b: Baker, x: number, y: number): void {
  b.line([x, y, 0], [x, y, 0.78], WHITE, 2);
  b.box(x - 0.16, y - 0.02, 0.36, 0.32, 0.04, 0.34, 0x2b77cf);
  ring(b, x, y + 0.05, 0.53, 0.115, RED, 0.035, true);
}

/** Chaise haute de maître-nageur. Il regarde vers l'avant, ou vers le fond si `away`. */
export function lifeguardChair(b: Baker, x: number, y: number, away = false): void {
  for (const [dx, dy] of [[0, 0], [0.42, 0], [0, 0.42], [0.42, 0.42]] as Flat[]) b.line([x + dx * 1.15 - 0.03, y + dy * 1.15 - 0.03, 0], [x + 0.05 + dx * 0.76, y + 0.05 + dy * 0.76, 0.85], WHITE, 1.8);
  for (let i = 1; i < 5; i++) b.line([x, y + (away ? 0.01 : 0.45) - i * 0.012, i * 0.17], [x + 0.44, y + (away ? 0.01 : 0.45) - i * 0.012, i * 0.17], 0xe7dcc4, 1.3);
  b.box(x + 0.02, y + 0.02, 0.83, 0.38, 0.38, 0.06, RED);
  const back = away ? y + 0.36 : y;
  b.box(x + 0.02, back, 0.89, 0.38, 0.05, 0.34, RED, WHITE);
  // La croix blanche, sur la face du dossier que l'on voit
  b.box(x + 0.15, back + 0.05, 1.0, 0.12, 0.012, 0.04, WHITE);
  b.box(x + 0.19, back + 0.05, 0.96, 0.04, 0.012, 0.12, WHITE);
  parasol(b, x + 0.02, away ? y + 0.44 : y, RED, 1.6, YELLOW);
}

export function bin(b: Baker, x: number, y: number, color = TEAL): void {
  b.cone(x, y, 0, 0.1, 0.12, 0.27, cladding(color, 0, 0.05), 0x20303a);
  b.cone(x, y, 0.27, 0.13, 0.13, 0.03, blend(color, 0x101430, 0.35), 0x20303a);
}

/** Pancarte sur pied avec un dessin simple. */
export function sign(b: Baker, x: number, y: number, color: number, icon: "wave" | "drop" | "arrow" = "wave"): void {
  b.line([x, y, 0], [x, y, 0.6], WOOD, 2);
  b.plate([[x - 0.24, 0.5], [x + 0.24, 0.5], [x + 0.24, 0.8], [x - 0.24, 0.8]], y, 0.04, (px, _y, pz) => {
    const [u, v] = [(px - x) / 0.24, (pz - 0.65) / 0.15];
    if (Math.abs(u) > 0.88 || Math.abs(v) > 0.84) return blend(color, 0x101430, 0.35);
    if (icon === "wave") return Math.abs(v * 0.9 - Math.sin(u * 5) * 0.3) < 0.24 ? WHITE : color;
    if (icon === "drop") return u * u * 5 + (v + 0.15) ** 2 * (v > 0 ? 1 : 2.4) < 0.42 - v * 0.3 ? WHITE : color;
    return (Math.abs(v) < 0.22 && u > -0.6 && u < 0.2) || (u >= 0.1 && Math.abs(v) < (0.7 - u) * 1.1) ? WHITE : color;
  }, 0x7d4e2a);
}

export function rock(b: Baker, x: number, y: number, r: number, seed = 0): void {
  const stone: Paint = (px, py, pz) => {
    const n = smooth(px * 6 + seed, py * 6 + pz * 9);
    const moss = pz > r * 0.55 && smooth(px * 5, py * 5 + seed) > 0.6;
    return moss ? 0x7fa650 : blend(0x9d9a96, n > 0.5 ? 0xe4dccb : 0x55546a, Math.abs(n - 0.5) * 0.9);
  };
  b.ball(x, y, r * 0.2, r, stone, 0.75, 1.1);
  b.ball(x + r * 0.55, y + r * 0.35, r * 0.1, r * 0.55, stone, 0.8);
  b.ball(x - r * 0.45, y + r * 0.5, r * 0.05, r * 0.42, stone, 0.75);
}

/** Clôture basse, de point en point. */
export function railing(b: Baker, points: readonly Flat[], color = WHITE, height = 0.34): void {
  points.slice(1).forEach((to, i) => {
    const from = points[i]!;
    const n = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.4));
    for (let k = 0; k <= n; k++) {
      const [x, y] = [from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n];
      b.line([x, y, 0], [x, y, height], color, 1.3);
      b.ball(x, y, height + 0.01, 0.028, blend(color, 0xffffff, 0.4));
    }
    for (const z of [height * 0.55, height * 0.95]) b.line([from[0], from[1], z], [to[0], to[1], z], color, 0.9);
  });
}

export function table(b: Baker, x: number, y: number, color: number): void {
  b.cone(x, y, 0, 0.09, 0.06, 0.03, DARK);
  b.line([x, y, 0], [x, y, 0.3], STEEL, 1.6);
  b.cone(x, y, 0.3, 0.23, 0.23, 0.03, WHITE);
  b.ball(x - 0.07, y + 0.04, 0.37, 0.035, ORANGE, 1.4);
  b.box(x + 0.04, y - 0.04, 0.33, 0.09, 0.07, 0.03, RED, YELLOW);
  for (let i = 0; i < 3; i++) {
    const [px, py] = [x + Math.cos(i * 2.1 + 0.5) * 0.36, y + Math.sin(i * 2.1 + 0.5) * 0.36];
    b.line([px, py, 0], [px, py, 0.17], STEEL, 1.2);
    b.cone(px, py, 0.17, 0.085, 0.085, 0.035, color);
  }
}

/** Projecteur ou lampadaire bas. */
export function spot(b: Baker, x: number, y: number, h = 0.5): void {
  b.line([x, y, 0], [x, y, h], DARK, 1.4);
  b.glow = 0.7;
  b.ball(x, y, h + 0.05, 0.065, 0xfff0a8);
  b.glow = 0;
  b.cone(x, y, h + 0.08, 0.08, 0.02, 0.05, DARK, null);
}

export { contains, edgeDistance, grainy, oval };
