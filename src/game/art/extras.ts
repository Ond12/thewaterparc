import { blend, noise, type Baker, type Flat, type Paint, type Vec } from "./baker.ts";
import { BLUE, DARK, flowers, foliage, GOLD, GREEN, leaves, ORANGE, PINK, planks, PURPLE, RED, STEEL, stripes, TAU, TEAL, WHITE, YELLOW } from "./furniture.ts";

/** Ce que les bâtiments gagnent avec les niveaux : mobilier de pelouse, statues, lumières. */
export const PARTY = [RED, YELLOW, BLUE, GREEN, PINK, ORANGE, PURPLE, TEAL];

export function shiny(b: Baker, amount: number, draw: () => void): void {
  b.gloss = amount;
  draw();
  b.gloss = 0;
}
export function lit(b: Baker, amount: number, draw: () => void): void {
  b.glow = amount;
  draw();
  b.glow = 0;
}

export function hedge(b: Baker, x: number, y: number, w: number, d: number, h = 0.32): void {
  b.box(x, y, 0, w, d, h, leaves(0x3f8f35), leaves(0x62ad3f));
}
/** Buis taillé en boules, dans un pot. */
export function topiary(b: Baker, x: number, y: number, pot = WHITE, balls = 3): void {
  b.cone(x, y, 0, 0.12, 0.16, 0.2, pot, 0x5b3d25);
  b.line([x, y, 0.2], [x, y, 0.3 + balls * 0.26], 0x7a4a26, 1.6);
  for (let i = 0; i < balls; i++) b.ball(x, y, 0.42 + i * 0.29, 0.2 - i * 0.045, leaves(0x4c9c37));
}
export function lamp(b: Baker, x: number, y: number, h = 1.1, color = DARK): void {
  b.cone(x, y, 0, 0.09, 0.05, 0.12, color);
  b.line([x, y, 0], [x, y, h], color, 1.8);
  lit(b, 0.8, () => b.ball(x, y, h + 0.1, 0.11, 0xfff0a8));
  b.cone(x, y, h + 0.19, 0.12, 0.02, 0.07, color, null);
}
export function torch(b: Baker, x: number, y: number, t: number, h = 0.85): void {
  b.line([x, y, 0], [x, y, h], 0x8d5a33, 2.2);
  b.cone(x, y, h, 0.05, 0.1, 0.12, 0x6b4a30);
  const lean = Math.sin(t * TAU + x * 3) * 0.02;
  lit(b, 0.9, () => {
    b.cone(x + lean, y, h + 0.12, 0.085, 0.01, 0.24, 0xff8a1e, null);
    b.cone(x + lean, y + 0.02, h + 0.12, 0.055, 0.01, 0.15, 0xffe26a, null);
  });
}
/** Guirlande d'ampoules entre deux points. */
export function lights(b: Baker, from: Vec, to: Vec, t: number, sag = 0.2): void {
  const n = Math.max(4, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) * 3.5));
  const at = (s: number): Vec => [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s, from[2] + (to[2] - from[2]) * s - Math.sin(s * Math.PI) * sag];
  for (let i = 0; i < n; i++) {
    b.line(at(i / n), at((i + 1) / n), 0x4a4038, 0.7);
    const [x, y, z] = at((i + 0.5) / n);
    lit(b, 0.65 + 0.3 * Math.sin(t * TAU + i * 1.6), () => b.ball(x, y, z - 0.05, 0.055, [0xfff0a8, 0xffb35c, 0xff8fb4, 0x9fe9ff][i % 4]!));
  }
}
/** Fontaine à vasques : des nappes d'eau continues, qui respirent doucement. */
export function fountain(b: Baker, x: number, y: number, r: number, t: number, color = WHITE, tiers = 2): void {
  b.gloss = 0.4;
  b.cone(x, y, 0, r, r * 1.04, 0.2, color, (px, py) => (Math.hypot(px - x, py - y) < r * 0.88 ? 0x4fc6e2 : blend(color, 0xffffff, 0.4)));
  let z = 0.2;
  for (let i = 1; i <= tiers; i++) {
    const size = r * (0.72 - i * 0.2);
    b.cone(x, y, z - 0.02, r * 0.14, r * 0.12, 0.34, color);
    z += 0.32;
    b.cone(x, y, z - 0.07, r * 0.12, size, 0.1, color, 0x7fe0f2);
    const next = i === 1 ? r * 0.72 : r * (0.72 - (i - 1) * 0.2) * 0.8;
    const fall = i === 1 ? 0.36 : 0.32;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const reach = size + (next - size) * (0.5 + 0.06 * Math.sin(t * TAU + k * 1.8));
      const bright = k % 2 ? 0xffffff : 0xb9eff9;
      b.glow = 0.3;
      b.line([x + c * size, y + s * size, z], [x + c * reach, y + s * reach, z - fall * 0.3], bright, 1);
      b.line([x + c * reach, y + s * reach, z - fall * 0.3], [x + c * (reach + 0.03), y + s * (reach + 0.03), z - fall], bright, 1);
      b.glow = 0;
      b.gloss = 0.4;
    }
    z += 0.02;
  }
  b.gloss = 0;
}
/** Vase débordant de fleurs sur un socle. Au dernier palier, il est en or. */
export function vase(b: Baker, x: number, y: number, size: number, color: number): void {
  const gold = color === GOLD;
  const z = 0.12 + 0.4 * size;
  b.gloss = gold ? 0.9 : 0.4;
  b.box(x - 0.24 * size, y - 0.24 * size, 0, 0.48 * size, 0.48 * size, 0.12, gold ? GOLD : 0xcfc8ba);
  b.cone(x, y, 0.12, 0.17 * size, 0.13 * size, 0.4 * size, gold ? stripes(GOLD, WHITE, 0.11 * size, 2) : 0xf1ebdc);
  b.cone(x, y, z, 0.1 * size, 0.3 * size, 0.3 * size, color, 0x5b3d25);
  b.cone(x, y, z + 0.3 * size, 0.33 * size, 0.33 * size, 0.06 * size, color, 0x5b3d25);
  b.gloss = 0;
  flowers(b, x, y, z + 0.34 * size, 0.3 * size, [PINK, WHITE, RED], 3);
}
/** Ballon de plage géant. */
export function beachBall(b: Baker, x: number, y: number, r: number): void {
  b.gloss = 0.8;
  b.ball(x, y, r, r, (px, py, pz) => {
    // Quartiers inclinés vers la caméra, autour d'une pastille blanche
    const [u, v, w] = [(px - x) / r, (py - y) / r, (pz - r) / r];
    const front = (u + v) * 0.45 + w * 0.77;
    if (front > 0.95) return WHITE;
    const turn = Math.atan2((u + v) * -0.545 + w * 0.637, (u - v) * 0.707) / TAU + 1;
    return [RED, WHITE, BLUE, WHITE, YELLOW, WHITE][Math.floor(turn * 6) % 6]!;
  });
  b.gloss = 0;
}
/** Coffre au trésor ouvert, plein de pièces. */
export function treasure(b: Baker, x: number, y: number, size: number): void {
  const [w, d, h] = [1.1 * size, 0.7 * size, 0.45 * size];
  const [X, Y] = [x - w / 2, y - d / 2];
  b.box(X, Y, 0, w, d, h, planks(0x9a5a2c, 0.12), 0x5b3218);
  // Le couvercle, relevé vers l'arrière
  b.quad([X, Y, h], [X + w, Y, h], [X + w, Y - 0.22 * size, h + 0.5 * size], [X, Y - 0.22 * size, h + 0.5 * size], planks(0xb06a35, 0.12));
  shiny(b, 1, () => {
    for (const px of [X, X + w / 2 - 0.05 * size, X + w - 0.1 * size]) b.box(px, Y + d, 0, 0.1 * size, 0.03, h, GOLD);
    b.box(X, Y + d, h - 0.07 * size, w, 0.03, 0.07 * size, GOLD);
    b.box(X + w, Y, h - 0.07 * size, 0.03, d, 0.07 * size, GOLD);
    b.box(X + w / 2 - 0.1 * size, Y + d + 0.03, h - 0.2 * size, 0.2 * size, 0.04, 0.2 * size, 0xffe07a);
    for (let i = 0; i < 46; i++) {
      const [u, v] = [noise(i, 3), noise(i, 8)];
      const heap = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      b.ball(X + (0.1 + u * 0.8) * w, Y + (0.12 + v * 0.76) * d, h + heap * 0.2 * size, 0.09 * size, i % 9 === 4 ? RED : i % 9 === 7 ? TEAL : i % 2 ? GOLD : 0xffd76a, 0.6);
    }
  });
}
/** Petit voilier qui se balance sur l'eau. */
export function sailboat(b: Baker, x: number, y: number, size: number, t: number): void {
  const z = Math.sin(t * TAU) * 0.04 - 0.06;
  const lean = Math.sin(t * TAU + 1) * 0.05;
  const hull = Array.from({ length: 13 }, (_, i) => (i / 12) * 2 - 1);
  const half = (s: number) => (s > 0 ? 1 - s ** 2.2 : 1 - 0.35 * s * s) * 0.27 * size;
  b.gloss = 0.5;
  hull.slice(1).forEach((q, i) => {
    const p = hull[i]!;
    const [px, qx] = [x + p * 0.75 * size, x + q * 0.75 * size];
    for (const side of [-1, 1])
      b.quad([px, y + side * half(p), z + 0.32 * size], [qx, y + side * half(q), z + 0.32 * size], [qx, y + side * half(q) * 0.55, z], [px, y + side * half(p) * 0.55, z], (_x, _y, h) => (h > z + 0.22 * size ? WHITE : RED));
    b.quad([px, y - half(p), z + 0.3 * size], [qx, y - half(q), z + 0.3 * size], [qx, y + half(q), z + 0.3 * size], [px, y + half(p), z + 0.3 * size], planks(0xd9a468, 0.1));
  });
  b.quad([x - 0.75 * size, y - half(-1), z + 0.32 * size], [x - 0.75 * size, y + half(-1), z + 0.32 * size], [x - 0.75 * size, y + half(-1) * 0.55, z], [x - 0.75 * size, y - half(-1) * 0.55, z], RED);
  b.gloss = 0;
  const top: Vec = [x + 0.05 * size, y + lean, z + 1.85 * size];
  b.line([x + 0.05 * size, y, z + 0.3 * size], top, 0x8d5a33, 2.4);
  const cloth = stripes(WHITE, BLUE, 0.24 * size, 2);
  b.triangle([top[0] - 0.03, top[1], top[2] - 0.06], [x - 0.68 * size, y + 0.1 * size, z + 0.5 * size], [x + 0.02 * size, y, z + 0.5 * size], cloth);
  b.triangle([top[0] + 0.03, top[1], top[2] - 0.2 * size], [x + 0.12 * size, y, z + 0.5 * size], [x + 0.7 * size, y, z + 0.42 * size], YELLOW);
  b.ball(...top, 0.05, RED);
}
export function trophy(b: Baker, x: number, y: number, size: number): void {
  b.box(x - 0.26 * size, y - 0.26 * size, 0, 0.52 * size, 0.52 * size, 0.3 * size, DARK);
  shiny(b, 1, () => {
    b.cone(x, y, 0.3 * size, 0.2 * size, 0.06 * size, 0.18 * size, GOLD);
    b.cone(x, y, 0.48 * size, 0.06 * size, 0.06 * size, 0.18 * size, GOLD);
    b.cone(x, y, 0.64 * size, 0.1 * size, 0.34 * size, 0.55 * size, GOLD, 0xc98418);
    for (const side of [-1, 1]) {
      const path = Array.from({ length: 9 }, (_, i): Vec => [x + side * (0.26 + 0.2 * Math.sin((i / 8) * Math.PI)) * size, y, (0.72 + (i / 8) * 0.4) * size]);
      path.slice(1).forEach((to, i) => b.line(path[i]!, to, GOLD, 2.4 * size));
    }
  });
}
export function star(b: Baker, x: number, y: number, z: number, r: number, color = GOLD): void {
  const shape = Array.from({ length: 10 }, (_, i): Flat => [x + Math.sin((i / 10) * TAU) * r * (i % 2 ? 0.45 : 1), z + Math.cos((i / 10) * TAU) * r * (i % 2 ? 0.45 : 1)]);
  lit(b, 0.45, () => b.plate(shape, y, 0.07, color, blend(color, 0x7a3b00, 0.35)));
}
/** Tente de plage à rideaux. */
export function cabana(b: Baker, x: number, y: number, w: number, d: number, color: number, h = 0.95): void {
  b.box(x, y, 0, w, d, 0.07, planks(0xd9a468, 0.12));
  for (const px of [x + 0.05, x + w - 0.05]) for (const py of [y + 0.05, y + d - 0.05]) b.line([px, py, 0], [px, py, h], WHITE, 2.2);
  const cloth = stripes(color, WHITE, 0.14);
  b.quad([x + 0.05, y + 0.05, 0.07], [x + w - 0.05, y + 0.05, 0.07], [x + w - 0.05, y + 0.05, h], [x + 0.05, y + 0.05, h], cloth);
  b.quad([x + 0.05, y + 0.05, 0.07], [x + 0.05, y + d - 0.05, 0.07], [x + 0.05, y + d - 0.05, h], [x + 0.05, y + 0.05, h], stripes(color, WHITE, 0.14, 1));
  // Rideau attaché au poteau avant
  b.cone(x + w - 0.07, y + d - 0.07, 0.07, 0.09, 0.04, h * 0.45, WHITE);
  b.cone(x + w - 0.07, y + d - 0.07, 0.07 + h * 0.45, 0.04, 0.09, h * 0.42, WHITE);
  b.box(x + 0.16, y + 0.16, 0.07, w - 0.4, d * 0.42, 0.17, WHITE, blend(color, 0xffffff, 0.55));
  for (let i = 0; i < 2; i++) b.ball(x + 0.3 + i * (w - 0.7), y + 0.22, 0.31, 0.09, PARTY[(i * 3 + 1) % 8]!, 0.7, 1.3);
  const peak: Vec = [x + w / 2, y + d / 2, h + 0.42];
  const rim: Vec[] = [[x - 0.08, y - 0.08, h], [x + w + 0.08, y - 0.08, h], [x + w + 0.08, y + d + 0.08, h], [x - 0.08, y + d + 0.08, h]];
  rim.forEach((a, i) => {
    const c = rim[(i + 1) % 4]!;
    b.triangle(a, c, peak, stripes(color, WHITE, 0.2, i % 2 ? 1 : 0));
    b.quad(a, c, [c[0], c[1], h - 0.09], [a[0], a[1], h - 0.09], blend(color, 0x201840, 0.12));
  });
  b.ball(peak[0], peak[1], peak[2] + 0.04, 0.06, YELLOW);
}
/** Tribune, plus haute vers le fond. `full` : part des places occupées. */
export function bleachers(b: Baker, x: number, y: number, w: number, rows: number, full = 0, rise = 0.24): void {
  for (let i = 0; i < rows; i++) {
    const [py, h] = [y - (i + 1) * 0.28, 0.16 + i * rise];
    b.box(x, py, 0, w, 0.28, h, cladding2(0xd9e2ea), 0xeef3f7);
    const seats = Math.floor(w / 0.24);
    for (let k = 0; k < seats; k++) {
      const px = x + 0.05 + k * 0.24;
      const color = k % 7 === 6 ? null : PARTY[(Math.floor(k / 7) * 2 + i) % 3 === 0 ? 0 : 2]!;
      if (color === null) continue;
      b.box(px, py + 0.03, h, 0.18, 0.15, 0.06, color);
      if (noise(k + i * 31, 4) < full) {
        b.ball(px + 0.09, py + 0.11, h + 0.15, 0.085, PARTY[Math.floor(noise(k, i + 9) * 8)]!, 1.2);
        b.ball(px + 0.09, py + 0.11, h + 0.31, 0.062, [0xf2c49b, 0xc98a5c, 0x8a5a3a][Math.floor(noise(k, i) * 3)]!);
        b.ball(px + 0.09, py + 0.09, h + 0.345, 0.058, [0x4a2c1c, 0x201830, 0xd9a03c][Math.floor(noise(k + 5, i) * 3)]!, 0.8);
      }
    }
  }
}
const cladding2 = (color: number): Paint => (x, y) => ((x * 6 + y * 6) % 1 < 0.12 ? blend(color, DARK, 0.25) : color);
export function balloons(b: Baker, x: number, y: number, t: number, h = 1.3, n = 5): void {
  b.box(x - 0.07, y - 0.07, 0, 0.14, 0.14, 0.1, RED);
  b.gloss = 0.8;
  for (let i = 0; i < n; i++) {
    const at: Vec = [x + Math.cos(i * 2.4) * 0.2 + Math.sin(t * TAU + i) * 0.025, y + Math.sin(i * 2.4) * 0.2, h + (i % 3) * 0.17];
    b.line([x, y, 0.1], at, 0xe8e0cc, 0.6);
    b.ball(...at, 0.14, PARTY[i % 8]!, 1.18);
  }
  b.gloss = 0;
}
/** Arche de ballons, face à l'avant. */
export function balloonArch(b: Baker, x: number, X: number, y: number, h: number): void {
  const n = Math.round((X - x + h) * 7);
  b.gloss = 0.6;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    for (const side of [-1, 1]) b.ball((x + X) / 2 - (Math.cos(a) * (X - x)) / 2, y + side * 0.07, Math.sin(a) ** 0.7 * h, 0.1 + noise(i, side) * 0.03, PARTY[(i + (side > 0 ? 3 : 0)) % 8]!);
  }
  b.gloss = 0;
}
/** Arceau à rayures autour d'une glissière, en travers de y. */
export function hoop(b: Baker, x: number, y: number, z: number, r: number, color: number, glow = 0): void {
  const n = 26;
  const at = (i: number): Vec => [x + Math.cos((i / n) * TAU) * r, y, z + Math.sin((i / n) * TAU) * r];
  for (let i = 0; i < n; i++) {
    const [p, q] = [at(i), at(i + 1)];
    b.glow = glow;
    if (!glow) b.gloss = 0.6;
    b.line(p, q, Math.floor(i / 2) % 2 ? color : WHITE, 4.2);
    b.glow = 0;
    b.gloss = 0;
  }
  if (z - r > 0.1) b.line([x, y, 0], [x, y, z - r], STEEL, 2.4);
}
const straw: Paint = (x, y, z) => (((z % 0.11) + 0.11) % 0.11 < 0.03 ? 0x9c7230 : noise(Math.floor(x * 22), Math.floor(y * 22)) > 0.55 ? 0xe9c468 : 0xd2a748);
/** Bar de plage au toit de paille. */
export function beachBar(b: Baker, x: number, y: number, w: number, color: number): void {
  const d = 0.75;
  for (const px of [x + 0.05, x + w - 0.05]) for (const py of [y + 0.05, y + d - 0.05]) b.line([px, py, 0], [px, py, 0.95], 0x8d5a33, 2.2);
  b.box(x, y + 0.05, 0, w, 0.12, 0.8, planks(0xa8683a, 0.1));
  for (let i = 0; i * 0.13 < w - 0.2; i++) b.cone(x + 0.13 + i * 0.13, y + 0.2, 0.55, 0.035, 0.025, 0.14, PARTY[i % 8]!);
  b.box(x, y + d - 0.22, 0, w, 0.2, 0.42, (px) => (px % 0.14 < 0.03 ? 0x6b4a30 : color), 0xe0aa72);
  for (let i = 0; i < 3; i++) {
    b.cone(x + 0.18 + (i * (w - 0.36)) / 2, y + d - 0.1, 0.42, 0.03, 0.05, 0.1, [ORANGE, PINK, GREEN][i]!, 0xfff3c4);
    b.line([x + 0.18 + (i * (w - 0.36)) / 2, y + d + 0.17, 0], [x + 0.18 + (i * (w - 0.36)) / 2, y + d + 0.17, 0.24], STEEL, 1.4);
    b.cone(x + 0.18 + (i * (w - 0.36)) / 2, y + d + 0.17, 0.24, 0.08, 0.08, 0.04, RED);
  }
  b.roof(x - 0.14, y - 0.12, 0.92, w + 0.28, d + 0.28, 0.42, straw, straw);
}
/** Parasol de paille. */
export function strawParasol(b: Baker, x: number, y: number, h = 0.95): void {
  b.line([x, y, 0], [x, y, h], 0x8d5a33, 2);
  b.cone(x, y, h - 0.14, 0.52, 0.32, 0.17, straw, null);
  b.cone(x, y, h, 0.36, 0.03, 0.26, straw, null);
}
/** Moulinet qui tourne d'une pale par boucle. */
export function pinwheel(b: Baker, x: number, y: number, h: number, t: number, seed = 0): void {
  b.line([x, y, 0], [x, y, h], WHITE, 1.4);
  for (let i = 0; i < 6; i++) {
    const a = ((i + t + seed * 0.3) / 6) * TAU;
    const at = (angle: number, r: number): Vec => [x + Math.cos(angle) * r, y + 0.05, h + Math.sin(angle) * r];
    b.triangle([x, y + 0.05, h], at(a, 0.24), at(a + 0.8, 0.15), PARTY[(i % 2) * 3 + seed]!);
  }
  b.ball(x, y + 0.07, h, 0.035, YELLOW);
}
export function flamingo(b: Baker, x: number, y: number, z: number, size: number, color = PINK): void {
  b.gloss = 0.7;
  const n = 18;
  for (let i = 0; i < n; i++) b.ball(x + Math.cos((i / n) * TAU) * 0.27 * size, y + Math.sin((i / n) * TAU) * 0.27 * size, z, 0.1 * size, blend(color, 0xffffff, 0.12));
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * 2.6;
    b.ball(x + (0.3 + Math.sin(a) * 0.13) * size, y, z + (0.05 + i * 0.055) * size, 0.055 * size, color);
  }
  b.ball(x + 0.37 * size, y, z + 0.63 * size, 0.085 * size, color);
  b.ball(x + 0.47 * size, y, z + 0.58 * size, 0.045 * size, 0x201830, 0.8, 1.5);
  b.ball(x - 0.32 * size, y, z + 0.13 * size, 0.12 * size, color, 0.8, 1.4);
  b.gloss = 0;
}
/** Petit bosquet. */
export function grove(b: Baker, x: number, y: number, r: number, seed = 0): void {
  foliage(b, x, y, r * 0.55, r, [0x4c9c37, 0x5fae3f, 0x67b340][seed % 3]!, seed);
  foliage(b, x + r * 0.9, y + r * 0.5, r * 0.35, r * 0.62, 0x55a53a, seed + 1);
}
/** Dôme sur un tambour. */
export function dome(b: Baker, x: number, y: number, z: number, r: number, color: number): void {
  b.cone(x, y, z, r, r, r * 0.35, WHITE);
  b.gloss = color === GOLD ? 1 : 0.5;
  b.ball(x, y, z + r * 0.35, r * 0.96, (px, py, pz) => (pz < z + r * 0.35 ? null : Math.abs(Math.sin(Math.atan2(py - y, px - x) * 5)) < 0.12 ? blend(color, 0x201840, 0.25) : color));
  b.line([x, y, z + r * 1.25], [x, y, z + r * 1.65], GOLD, 2);
  b.ball(x, y, z + r * 1.7, r * 0.1 + 0.02, GOLD);
  b.gloss = 0;
}
/** Tour de l'horloge. */
export function clockTower(b: Baker, x: number, y: number, h: number, wall: number, roof: number): void {
  const w = 0.62;
  b.box(x, y, 0, w, w, h, (px, py, pz) => (pz < 0.12 ? 0xb8ad9a : pz % 0.34 < 0.025 ? blend(wall, DARK, 0.2) : wall));
  b.box(x - 0.05, y - 0.05, h - 0.02, w + 0.1, w + 0.1, 0.07, WHITE);
  const dial = (u: number, v: number) => {
    const far = Math.hypot(u, v);
    if (far > 0.21) return null;
    if (far > 0.175) return GOLD;
    return (Math.abs(u) < 0.016 && v > -0.02 && v < 0.15) || (Math.abs(v - u * 0.5) < 0.018 && u > 0 && u < 0.11) ? 0x201830 : WHITE;
  };
  b.quad([x, y + w + 0.01, h - 0.55], [x + w, y + w + 0.01, h - 0.55], [x + w, y + w + 0.01, h - 0.03], [x, y + w + 0.01, h - 0.03], (px, _y, pz) => dial(px - x - w / 2, pz - h + 0.28), false);
  b.quad([x + w + 0.01, y, h - 0.55], [x + w + 0.01, y + w, h - 0.55], [x + w + 0.01, y + w, h - 0.03], [x + w + 0.01, y, h - 0.03], (_x, py, pz) => dial(y + w / 2 - py, pz - h + 0.28), false);
  const peak: Vec = [x + w / 2, y + w / 2, h + 0.75];
  const e = 0.1;
  const rim: Vec[] = [[x - e, y - e, h + 0.05], [x + w + e, y - e, h + 0.05], [x + w + e, y + w + e, h + 0.05], [x - e, y + w + e, h + 0.05]];
  b.gloss = roof === GOLD ? 0.9 : 0;
  rim.forEach((a, i) => b.triangle(a, rim[(i + 1) % 4]!, peak, (_x, _y, z) => (z % 0.1 < 0.02 ? blend(roof, 0x201840, 0.35) : roof)));
  b.gloss = 0.8;
  b.ball(peak[0], peak[1], peak[2] + 0.05, 0.07, GOLD);
  b.gloss = 0;
}
/** Projecteurs de stade sur un mât. */
export function floodlight(b: Baker, x: number, y: number, h: number): void {
  b.line([x, y, 0], [x, y, h], STEEL, 2.8);
  b.box(x - 0.24, y - 0.04, h, 0.48, 0.07, 0.3, DARK);
  lit(b, 0.95, () => {
    for (let i = 0; i < 6; i++) b.ball(x - 0.15 + (i % 3) * 0.15, y + 0.05, h + 0.08 + Math.floor(i / 3) * 0.14, 0.055, 0xfffbe0);
  });
}
