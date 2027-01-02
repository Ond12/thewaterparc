import { blend, type Baker, type Flat, type Vec } from "../../game/art/baker.ts";
import { hedge, lit } from "../../game/art/extras.ts";
import { basin, flowers, foliage, GOLD, ladder, lounger, parasol, planks, STEEL, water, WHITE, WOOD } from "../../game/art/furniture.ts";
import { block, brick, type Shade, spiral, splashPool, wrap, written } from "./shapes.ts";
import type { Theme } from "./index.ts";

const [LIMESTONE, INK, YELLOW_CAB, COPPER] = [0xf3e5c8, 0x2a3040, 0xf7bd22, 0x6fb8a2];

/** Gratte-ciel à gradins : des bandes de fenêtres qui filent vers le haut. */
function skyscraper(b: Baker, x: number, y: number): void {
  const strip = (width: number, h: number, base = 0) => (s: number, v: number): number => {
    if (v > h - 0.1) return wrap(s, 0.2) < 0.1 ? 0xd2a04a : 0xf2e6cc;
    if (v < base) return v > base - 0.08 ? 0xd2a04a : wrap(s, width / 3) > 0.12 && wrap(s, width / 3) < width / 3 - 0.06 && v < base - 0.2 ? 0xf6cf7a : 0x8d7a68;
    const bay = width / Math.round(width / 0.27);
    const at = wrap(s, bay);
    if (at < 0.09) return LIMESTONE;
    return wrap(v, 0.24) < 0.08 ? 0xa98f74 : (Math.floor(s / bay) * 7 + Math.floor(v / 0.24) * 5) % 6 === 0 ? 0xffe3a0 : 0x55708c;
  };
  let z = 0;
  b.glow = 0.18;
  for (const [r, h, base] of [[0.84, 2.6, 0.55], [0.62, 1.15, 0], [0.42, 0.7, 0]] as const) {
    block(b, x - r, y - r, z, r * 2, r * 2, h, strip(r * 2, h, base), 0xb9a98e);
    z += h;
  }
  b.glow = 0;
  // Couronne en écailles d'acier
  b.gloss = 0.8;
  for (const [r, R, h] of [[0.34, 0.26, 0.24], [0.26, 0.17, 0.24], [0.17, 0.07, 0.28]] as const) {
    b.cone(x, y, z, r, R, h, (px, py, pz) => (Math.abs(Math.sin(Math.atan2(py - y, px - x) * 4)) * 0.16 > pz - z + 0.02 ? 0x6b7c90 : 0xd5dee6));
    z += h;
  }
  b.line([x, y, z], [x, y, z + 0.85], 0xd5dee6, 1.8);
  b.gloss = 0;
}

function waterTank(b: Baker, x: number, y: number, z: number): void {
  for (const [dx, dy] of [[-0.18, 0.18], [0.18, 0.18], [0.18, -0.18]] as const) b.line([x + dx, y + dy, z], [x + dx, y + dy, z + 0.36], INK, 1.6);
  b.cone(x, y, z + 0.34, 0.27, 0.27, 0.46, (px, py, pz) => (wrap(Math.atan2(py - y, px - x) * 4, 1) < 0.14 || Math.abs(pz - z - 0.44) < 0.014 || Math.abs(pz - z - 0.68) < 0.014 ? 0x6b4630 : 0xa5714a));
  b.cone(x, y, z + 0.8, 0.31, 0.02, 0.24, 0x6e5a4c, null);
}

/** Maison de brique : perron, corniche et, une fois sur deux, escalier de secours. */
function brownstone(b: Baker, x: number, y: number, w: number, d: number, h: number, color: number, escape: boolean): void {
  const wall = brick(color);
  const bay = w / 2;
  block(b, x, y, 0, w, d, h, (s, v, side) => {
    if (v < 0.12) return blend(color, INK, 0.45);
    const at = wrap(s, side ? d / 2 : bay) - (side ? d / 4 : bay / 2);
    const z = wrap(v - 0.16, 0.72);
    if (!side && v < 0.9 && s > bay) return Math.abs(at) < 0.15 ? (v > 0.76 ? 0xf6cf7a : Math.abs(at) < 0.012 ? INK : 0x2f5a4a) : Math.abs(at) < 0.2 ? 0xe8dcc4 : wall(s, v);
    if (v > 0.16 && z > 0.14 && z < 0.56 && Math.abs(at) < 0.12) return Math.abs(z - 0.35) < 0.016 ? WHITE : z + at > 0.42 && z + at < 0.52 ? 0xc9e4ee : 0x4f6d86;
    if (v > 0.16 && z > 0.08 && z < 0.64 && Math.abs(at) < 0.165) return z < 0.14 || z > 0.56 ? 0xe8dcc4 : blend(color, INK, 0.25);
    return wall(s, v);
  }, 0x8b8580);
  b.box(x - 0.02, y, h, w + 0.06, d + 0.1, 0.14, (px, _y, z) => (z < h + 0.05 && wrap(px, 0.14) < 0.06 ? blend(color, INK, 0.5) : blend(color, 0xf3e3c8, 0.4)), 0x8b8580);
  for (let i = 0; i < 3; i++) b.box(x + bay + 0.1, y + d, 0, bay - 0.2, 0.36 - i * 0.12, 0.05 * (i + 1), 0xb58a6c);
  if (!escape) return;
  const [left, right, front] = [x + 0.05, x + bay - 0.02, y + d + 0.24];
  for (let floor = 1; floor * 0.72 + 0.2 < h; floor++) {
    const z = floor * 0.72 + 0.22;
    b.box(left, y + d, z, right - left, 0.24, 0.03, INK);
    for (const up of [0.14, 0.24]) {
      b.line([left, front, z + up], [right, front, z + up], INK, 1);
      b.line([right, y + d, z + up], [right, front, z + up], INK, 1);
    }
    for (let k = 0; k <= 4; k++) b.line([left + ((right - left) * k) / 4, front, z], [left + ((right - left) * k) / 4, front, z + 0.24], INK, 0.8);
    b.line([floor % 2 ? left + 0.05 : right - 0.05, y + d + 0.15, z - 0.7], [floor % 2 ? right - 0.05 : left + 0.05, y + d + 0.15, z], INK, 1.8);
  }
}

function taxi(b: Baker, x: number, y: number): void {
  b.gloss = 0.7;
  b.box(x, y, 0.1, 1.3, 0.56, 0.2, (px, py, z) => (z > 0.2 && z < 0.26 && py > y + 0.5 ? (Math.floor(px / 0.055) + Math.floor(z / 0.03)) % 2 ? INK : WHITE : YELLOW_CAB), YELLOW_CAB);
  b.box(x + 0.3, y + 0.05, 0.3, 0.68, 0.46, 0.19, (px, py, z) => (z < 0.33 || z > 0.47 || Math.abs(px - x - 0.64) < 0.02 || (py > y + 0.5 && px > x + 0.95) ? YELLOW_CAB : 0x3e566c), YELLOW_CAB);
  b.gloss = 0;
  lit(b, 0.5, () => b.box(x + 0.54, y + 0.22, 0.49, 0.2, 0.12, 0.07, 0xfff0a8));
  for (const dx of [0.28, 1.02]) {
    b.ball(x + dx, y + 0.55, 0.11, 0.12, (px, _y, z) => (Math.hypot(px - x - dx, z - 0.11) < 0.055 ? 0xd5dee6 : 0x22242e));
  }
  for (const dy of [0.1, 0.44]) b.box(x + 1.28, y + dy - 0.04, 0.19, 0.04, 0.09, 0.06, 0xfff6cf);
}

/** Statue de cuivre vert sur son socle, au milieu de l'eau. */
function statue(b: Baker, x: number, y: number): void {
  b.cone(x, y, -0.16, 0.5, 0.44, 0.3, 0xb9a98e, 0x8fae6a);
  b.box(x - 0.24, y - 0.24, 0.14, 0.48, 0.48, 0.5, (px, py, z) => (z > 0.56 || wrap(px + py, 0.16) < 0.03 ? 0xf0e4ca : 0xd9c8a6));
  b.cone(x, y, 0.64, 0.19, 0.11, 0.62, (px, py) => (wrap(Math.atan2(py - y, px - x) * 3, 1) < 0.3 ? 0x57a18c : COPPER));
  b.ball(x, y, 1.27, 0.13, COPPER);
  b.ball(x, y + 0.01, 1.45, 0.085, COPPER, 1.15);
  for (let i = -2; i <= 2; i++) b.line([x, y, 1.51], [x + i * 0.065, y - i * 0.065, 1.68 - Math.abs(i) * 0.025], 0x8fd0ba, 1.1);
  b.line([x - 0.09, y + 0.07, 1.32], [x - 0.2, y + 0.16, 1.75], COPPER, 2.6);
  b.cone(x - 0.2, y + 0.16, 1.74, 0.03, 0.065, 0.07, COPPER);
  b.glow = 0.5;
  b.ball(x - 0.2, y + 0.16, 1.86, 0.06, GOLD, 1.4);
  b.glow = 0;
  b.box(x + 0.06, y + 0.06, 1.12, 0.07, 0.16, 0.22, 0x8fd0ba);
}

const POOL: Flat[] = [[1.1, 8], [4.9, 8], [4.9, 10.6], [1.1, 10.6]];
const DECK: Flat[] = [[0.92, 7.82], [5.08, 7.82], [5.08, 10.78], [0.92, 10.78]];

export const newYork: Theme = {
  id: "newyork",
  name: "New York",
  text: "Brique rouge, acier et touches de jaune : un bout de ville autour de l'eau.",
  changes: {
    Entrée: "pont suspendu aux deux tours de pierre",
    "Tour à toboggan": "gratte-ciel des années 30, couronne d'acier",
    Bassin: "piscine sur terrasse de bois, statue de cuivre vert",
    Vestiaires: "maisons de brique, perrons et citernes sur le toit",
    Snack: "diner chromé et chariot à hot-dogs",
    Plantes: "arbres de rue, bacs fleuris, taxi et lampadaires",
  },
  path: (x, y) => (wrap(x, 0.6) < 0.03 || wrap(y, 0.6) < 0.03 ? 0x9a9a9c : (Math.floor(x / 0.6) + Math.floor(y / 0.6)) % 2 ? 0xcfcdc8 : 0xc4c2be),
  grass: 0x67ab49,
  pools: [POOL, splashPool(3.2, 3.2, 1.62)],
  draw(b, t) {
    b.box(2, 2, 0, 2.4, 2.4, 0.06, 0xb5b3b0, 0xcfcdc8);
    skyscraper(b, 3.2, 3.2);
    b.box(3.05, 4, 2.72, 0.3, 0.7, 0.07, 0xd2a04a, 0xc4c2be);
    spiral(b, 3.2, 3.2, 1.62, 2.75, 1.75, YELLOW_CAB, { shallow: 0x62d3ec, deep: 0x1f86cc, rim: 0xe6e3dc, frieze: INK }, t, INK);

    // Vestiaires
    [[1.28, 2.45, 0x9c4a38, true], [1.2, 2.1, 0xb9785a, false], [1.28, 2.75, 0x7f3b34, true], [1.2, 2.3, 0xa9583e, false]].reduce((x, [w, h, color, escape]) => {
      brownstone(b, x, 1, w as number, 1.65, h as number, color as number, escape as boolean);
      return x + (w as number);
    }, 7.1);
    waterTank(b, 7.7, 1.8, 2.59);
    waterTank(b, 11.5, 1.75, 2.44);

    // Diner
    b.gloss = 0.7;
    block(b, 9.8, 4.9, 0, 2.6, 1.35, 0.95, (s, v, side) => {
      if (v < 0.1) return 0x3a4152;
      if (v < 0.38) return wrap(v, 0.07) < 0.02 ? 0x8d9aa8 : 0xdbe3ea;
      if (v > 0.8) return 0xd23c3c;
      const at = wrap(s, side ? 0.45 : 0.52);
      if (!side && s > 1.1 && s < 1.5) return s < 1.15 || s > 1.45 ? 0xdbe3ea : 0x8fc4d6;
      return at < 0.05 ? 0xdbe3ea : at + v > 0.84 && at + v < 0.96 ? 0xfff4cf : 0xffd98a;
    }, 0xc8d2da);
    b.box(9.72, 4.82, 0.95, 2.76, 1.51, 0.08, 0xe6edf2, 0xb9c4cd);
    b.gloss = 0;
    b.box(10.25, 6.1, 1.03, 1.7, 0.1, 0.5, (x, _y, z) => (x < 10.3 || x > 11.9 || z < 1.08 || z > 1.48 ? 0xf7bd22 : written("DINER", (x - 10.5) / 1.2, (z - 1.15) / 0.26) ? 0xfff0b8 : 0x1f6f78));
    // Chariot à hot-dogs
    b.box(9.1, 7.35, 0.16, 0.75, 0.42, 0.34, (_x, _y, z) => (z > 0.4 ? 0xd23c3c : z > 0.37 ? 0xf7bd22 : 0xdbe3ea), 0xc8d2da);
    for (const x of [9.22, 9.72]) b.ball(x, 7.77, 0.11, 0.11, 0x2a2c36);
    for (let i = 0; i < 3; i++) {
      b.ball(9.28 + i * 0.2, 7.58, 0.53, 0.055, 0xe0a050, 0.8, 1.5);
      b.ball(9.28 + i * 0.2, 7.58, 0.56, 0.032, 0xc24a30, 0.9, 2.5);
    }
    parasol(b, 9.48, 7.5, 0xf7bd22, 1.05, 0xd23c3c);
    for (const x of [10.9, 12]) {
      b.cone(x, 7.6, 0, 0.1, 0.05, 0.04, STEEL);
      b.line([x, 7.6, 0], [x, 7.6, 0.32], STEEL, 2);
      b.cone(x, 7.6, 0.32, 0.25, 0.25, 0.04, 0xd23c3c, 0xfaf6ea);
      for (const [dx, dy] of [[0.4, 0], [-0.1, 0.38], [-0.3, -0.25]] as const) {
        b.line([x + dx, 7.6 + dy, 0], [x + dx, 7.6 + dy, 0.18], STEEL, 2);
        b.cone(x + dx, 7.6 + dy, 0.18, 0.1, 0.1, 0.05, 0xdbe3ea, 0xd23c3c);
      }
    }

    // Piscine
    const wood = planks(0xb9804f) as Shade;
    b.floor(0.3, 7.2, 5.4, 4.2, (x, y) => (x > 0.95 && x < 5.05 && y > 7.85 && y < 10.75 ? null : wood(x, y, 0)), 0.012);
    basin(b, POOL, DECK, water(POOL, t, 0x62d3ec, 0x1f86cc), 0xf1ede2, INK);
    statue(b, 3, 9.2);
    ladder(b, 4.9, 9.9);
    for (const x of [1.1, 2, 3.4, 4.3]) lounger(b, x, 7.3, x === 2 || x === 4.3 ? YELLOW_CAB : 0xd23c3c);

    // Entrée : pont suspendu
    for (const x of [5.72, 8.3]) {
      const face = (s: number, v: number, side: boolean) => (wrap(v, 0.17) < 0.022 || wrap(s + (Math.floor(v / 0.17) % 2) * 0.12, 0.24) < 0.02 ? 0x9a8265 : v > 1.2 && v < 2.05 && !side && Math.abs(s - 0.19) < 0.07 && v < 2.05 - Math.abs(s - 0.19) * 1.6 ? 0x54463c : 0xcdb28c);
      block(b, x, 10.8, 0, 0.38, 0.4, 2.45, face, 0xe3d3b4);
      b.box(x - 0.05, 10.75, 2.45, 0.48, 0.5, 0.13, 0xe3d3b4);
    }
    const [A, B] = [5.91, 8.49];
    for (const y of [10.86, 11.14]) {
      const cable = (s: number): Vec => [A + s * (B - A), y, 2.5 - Math.sin(s * Math.PI) * 0.72];
      for (let i = 0; i < 16; i++) {
        b.line(cable(i / 16), cable((i + 1) / 16), 0x6d7a8a, 2);
        if (i > 1 && i < 15) b.line(cable(i / 16), [cable(i / 16)[0], y, 1.55], 0x8d9aa8, 0.8);
      }
      for (const [from, to] of [[A, 4.3], [B, 10.1]] as Flat[]) {
        b.line([from, y, 2.5], [to, y, 0.1], 0x6d7a8a, 2);
        b.box(to - 0.12, y - 0.1, 0, 0.24, 0.2, 0.14, 0x9a8265);
      }
    }
    b.box(6.1, 10.82, 1.2, 2.2, 0.36, 0.36, (x, _y, z) => (z < 1.24 || z > 1.52 ? 0x8d9aa8 : written("PARC", (x - 6.74) / 0.94, (z - 1.265) / 0.225) ? WHITE : 0x1f6b4a), 0x6d7a8a);

    // Rue
    b.floor(9, 9.3, 5, 2.1, (x, y) => (y < 9.42 || y > 11.28 ? 0xd9d6cf : Math.abs(y - 10.35) < 0.035 && wrap(x, 0.6) < 0.36 && x > 10.1 ? 0xf7d56a : x > 9.15 && x < 9.95 && wrap(y, 0.34) < 0.18 ? 0xf1efe8 : 0x5d626e), 0.014);
    taxi(b, 11.2, 10.55);
    b.cone(9.1, 8.95, 0, 0.1, 0.08, 0.05, 0xb52a2a);
    b.cone(9.1, 8.95, 0.05, 0.07, 0.07, 0.24, 0xd83a34);
    b.ball(9.1, 8.95, 0.3, 0.075, 0xd83a34);
    b.line([8.98, 9.02, 0.2], [9.22, 8.88, 0.2], 0xd5dee6, 2.4);
    // Feu de carrefour
    b.line([9.05, 11.6, 0], [9.05, 11.6, 1.35], INK, 2.2);
    b.box(8.98, 11.58, 1, 0.16, 0.13, 0.42, INK);
    for (const [z, color] of [[1.33, 0x6a3232], [1.21, 0x6a5a2c], [1.09, 0x4fe08a]] as const) b.ball(9.06, 11.71, z, 0.042, color);

    for (const [x, y, s] of [[0.7, 1, 1], [0.8, 5.6, 2], [5.8, 1.1, 3], [13.1, 1.6, 4], [13.2, 5.2, 5], [13.2, 8.4, 6]] as const) {
      b.box(x - 0.24, y - 0.24, 0, 0.48, 0.48, 0.03, 0x8d8a86, 0x6b4a34);
      b.line([x, y, 0], [x, y, 0.95], 0x6b4a34, 3);
      foliage(b, x, y, 1.3, 0.46, s % 2 ? 0x4f9a3c : 0x67ab3c, s, 1.1);
    }
    for (const [x, y] of [[5.9, 6.3], [8.55, 5.5], [5.95, 9.2], [8.55, 9.4]] as Flat[]) {
      b.cone(x, y, 0, 0.1, 0.05, 0.14, INK);
      b.line([x, y, 0], [x, y, 1.3], INK, 2);
      b.line([x, y, 1.3], [x + 0.3, y, 1.38], INK, 1.8);
      lit(b, 0.75, () => b.ball(x + 0.3, y, 1.3, 0.09, 0xfff0b8));
    }
    hedge(b, 9.1, 11.7, 1.6, 0.16, 0.2);
    flowers(b, 12, 11.7, 0, 0.3, [0xf7bd22, 0xd23c3c], 1);
    b.box(5.1, 6.55, 0, 0.9, 0.3, 0.2, WOOD, 0x5b3d25);
    flowers(b, 5.55, 6.7, 0.18, 0.3, [0xf7bd22, 0xfaf6ea], 3);
  },
};
