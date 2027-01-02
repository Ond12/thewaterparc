import { blend, noise, type Baker, type Flat, type Vec } from "../../game/art/baker.ts";
import { fountain, hedge, lit, topiary } from "../../game/art/extras.ts";
import { basin, flowers, foliage, GOLD, oval, parasol, stripes, water, WHITE } from "../../game/art/furniture.ts";
import { block, hipRoof, spiral, splashPool, wrap, written } from "./shapes.ts";
import type { Theme } from "./index.ts";

const [IRON, IRON_LIGHT, GREEN_IRON, STONE, ZINC] = [0x7d5f43, 0x9c7a58, 0x2f6b52, 0xeadfc6, 0x7f8fa3];

/** Demi-largeur de la tour à une hauteur donnée. */
const half = (z: number): number => 1.12 * Math.exp(-z / 1.75) + 0.03;
function ironTower(b: Baker, x: number, y: number, h: number): void {
  const corner = (z: number, sx: number, sy: number, inset = 0): Vec => [x + sx * (half(z) - inset), y + sy * (half(z) - inset), z];
  const sides = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  for (const [sx, sy] of sides) b.box(x + sx * 1.02 - 0.2, y + sy * 1.02 - 0.2, 0, 0.4, 0.4, 0.14, 0xc9bda4, 0xe2d8c2);
  const n = 34;
  for (let i = 0; i < n; i++) {
    const [z, Z] = [0.14 + ((h - 0.14) * i) / n, 0.14 + ((h - 0.14) * (i + 1)) / n];
    const foot = z < 2.5;
    // Chaque pied est un treillis à quatre arêtes, puis les pieds se rejoignent.
    const wide = foot ? Math.max(0.1, 0.34 - z * 0.075) : 0;
    for (const [sx, sy] of sides) {
      b.line(corner(z, sx, sy), corner(Z, sx, sy), IRON_LIGHT, z < 1 ? 3 : 2.2);
      if (!foot) continue;
      const inner = (at: number, along: boolean): Vec => [x + sx * (half(at) - (along ? wide : 0)), y + sy * (half(at) - (along ? 0 : wide)), at];
      for (const along of [true, false]) {
        b.line(inner(z, along), inner(Z, along), IRON, 1.9);
        b.line(i % 2 ? corner(z, sx, sy) : inner(z, along), i % 2 ? inner(Z, along) : corner(Z, sx, sy), IRON, 1.1);
      }
    }
    if (foot) continue;
    for (const [a, c] of [[sides[0], sides[1]], [sides[0], sides[2]]] as const) {
      b.line(corner(z, a[0], a[1]), corner(Z, c[0], c[1]), IRON, 1);
      b.line(corner(z, c[0], c[1]), corner(Z, a[0], a[1]), IRON, 1);
    }
  }
  // Les grands arcs entre les pieds
  for (const face of [0, 1]) {
    for (let i = 0; i < 16; i++) {
      const arc = (s: number, lift: number): Vec => {
        const [u, z] = [Math.cos(s * Math.PI) * (0.72 + lift * 0.5), 0.62 + Math.sin(s * Math.PI) * (0.5 + lift)];
        return face ? [x + half(z), y + u * half(z) * 0.95, z] : [x + u * half(z) * 0.95, y + half(z), z];
      };
      b.line(arc(i / 16, 0), arc((i + 1) / 16, 0), IRON_LIGHT, 1.8);
      b.line(arc(i / 16, 0.14), arc((i + 1) / 16, 0.14), IRON, 1.2);
      b.line(arc(i / 16, 0), arc((i + 0.5) / 16, 0.14), IRON, 0.9);
    }
  }
  for (const [z, over] of [[1.42, 0.12], [2.62, 0.13], [5.05, 0.07]] as const) {
    const r = half(z) + over;
    b.box(x - r, y - r, z, r * 2, r * 2, 0.1, (px, py) => (wrap(px + py, 0.1) < 0.035 ? IRON : IRON_LIGHT), 0xb08c66);
    for (const [from, to] of [[[x - r, y + r], [x + r, y + r]], [[x + r, y - r], [x + r, y + r]]] as [Flat, Flat][]) b.line([...from, z + 0.24], [...to, z + 0.24], IRON_LIGHT, 1.1);
  }
  b.cone(x, y, 5.15, 0.09, 0.07, 0.2, IRON_LIGHT);
  b.line([x, y, 5.3], [x, y, 6.15], IRON_LIGHT, 1.6);
}

/** Immeuble en pierre de taille : boutiques, deux étages à balcons, toit de zinc. */
function facade(s: number, v: number, width: number): number {
  if (v < 0.1) return 0xb9ab90;
  if (v > 0.9 && v < 0.98) return blend(STONE, 0x6a5a48, 0.3);
  const bay = width / Math.round(width / 0.62);
  const at = wrap(s, bay) - bay / 2;
  const upper = v > 0.98;
  const z = upper ? wrap(v - 0.98, 0.68) : v - 0.1;
  if (!upper) {
    if (Math.abs(at) < 0.2 && z < 0.68 - Math.max(0, Math.abs(at) - 0.1)) return Math.abs(at) > 0.165 ? 0x24385c : z < 0.24 ? 0x2f4a7a : Math.abs(at) < 0.014 ? 0x24385c : 0xf7d489;
    return wrap(z, 0.16) < 0.02 ? blend(STONE, 0x6a5a48, 0.25) : STONE;
  }
  // Garde-corps en fer forgé devant chaque fenêtre
  if (Math.abs(at) < 0.19 && z > 0.06 && z < 0.24 && (z > 0.215 || z < 0.085 || wrap(at, 0.062) < 0.022)) return 0x2b2a35;
  if (Math.abs(at) < 0.12 && z > 0.06 && z < 0.54) return Math.abs(at) < 0.014 || wrap(z, 0.16) < 0.015 ? WHITE : z * 1.2 + at > 0.42 && z * 1.2 + at < 0.52 ? 0xc4e0ee : 0x56789a;
  if (Math.abs(at) < 0.155 && z > 0.06 && z < 0.58) return 0xfaf3e2;
  if (Math.abs(at) < 0.2 && z > 0.1 && z < 0.54) return wrap(z, 0.055) < 0.02 ? 0xaebac4 : 0xd3dce2;
  return z > 0.64 ? 0xd2c4a6 : STONE;
}
function lampPost(b: Baker, x: number, y: number): void {
  b.cone(x, y, 0, 0.1, 0.05, 0.16, GREEN_IRON);
  b.line([x, y, 0], [x, y, 1.25], GREEN_IRON, 2);
  b.line([x - 0.2, y + 0.2, 1.08], [x + 0.2, y - 0.2, 1.08], GREEN_IRON, 1.5);
  for (const [dx, z] of [[-0.2, 1.14], [0, 1.34], [0.2, 1.14]] as const) {
    lit(b, 0.75, () => b.ball(x + dx, y - dx, z, 0.085, 0xfff0b8));
    b.cone(x + dx, y - dx, z + 0.07, 0.05, 0.01, 0.06, GREEN_IRON, null);
  }
}
/** Arbre d'alignement taillé en rideau. */
function planeTree(b: Baker, x: number, y: number, seed: number): void {
  b.cone(x, y, 0, 0.2, 0.2, 0.02, 0x8f8672);
  b.line([x, y, 0], [x, y, 0.85], 0x8a6a4a, 3.4);
  foliage(b, x, y, 1.18, 0.44, 0x5aa03c, seed, 1.05);
}

const GARDEN = oval(3, 9.2, 1.3, 1, 2);
const BED = [0xd8405a, 0xf6f1e4, 0xe87a9a];

export const paris: Theme = {
  id: "paris",
  name: "Paris",
  text: "Pierre claire, toits de zinc et fer forgé, autour d'un jardin à la française.",
  changes: {
    Entrée: "arche en fer forgé vert, façon vieux métro",
    "Tour à toboggan": "tour de fer, toboggan autour des pieds",
    Bassin: "bassin rond à fontaine, buis taillés et parterres",
    Vestiaires: "immeuble en pierre de taille, balcons et toit de zinc",
    Snack: "café de quartier, store rayé et terrasse",
    Plantes: "platanes alignés, buis en boules, colonne d'affiches",
  },
  path: (x, y) => {
    // Petits pavés posés en éventail
    const [u, v] = [wrap(x + (Math.floor(y / 0.3) % 2) * 0.3, 0.6) - 0.3, wrap(y, 0.3)];
    const far = Math.hypot(u, v);
    return wrap(far, 0.1) < 0.02 ? 0xa39a8c : wrap(Math.atan2(v, u) * 5, 1) < 0.1 && far > 0.08 ? 0xafa698 : 0xd2cabb;
  },
  grass: 0x6bb04a,
  pools: [GARDEN, splashPool(3.2, 3.2, 1.62)],
  draw(b, t) {
    ironTower(b, 3.2, 3.2, 5.1);
    b.box(3.05, 3.4, 2.72, 0.3, 1.3, 0.07, IRON_LIGHT, 0xc39a6c);
    spiral(b, 3.2, 3.2, 1.62, 2.75, 1.75, 0x3568b8, { shallow: 0x6fd9ec, deep: 0x2b8fd0, rim: 0xf1e8d4, frieze: 0x24498a }, t, IRON);

    // Vestiaires
    const [w, d, h] = [4.9, 1.7, 2.34];
    block(b, 7.15, 1, 0, w, d, h, (s, v, side) => facade(s, v, side ? d : w));
    b.box(7.07, 0.92, h, w + 0.16, d + 0.16, 0.08, 0xfaf3e2);
    hipRoof(b, 7.15 + w / 2, 1 + d / 2, h + 0.08, [w / 2 + 0.02, d / 2 + 0.02], [w / 2 - 0.28, d / 2 - 0.28], 0.55, (s, up) => (up > 0.93 ? blend(ZINC, 0xffffff, 0.35) : wrap(s, 0.2) < 0.03 ? blend(ZINC, 0x1c2438, 0.3) : ZINC), 0, 1.7);
    for (let i = 0; i < 4; i++) {
      const x = 7.62 + i * 1.18;
      b.box(x, 2.3, h + 0.08, 0.36, 0.34, 0.36, (px, _y, z) => (Math.abs(px - x - 0.18) < 0.11 && z > h + 0.13 && z < h + 0.38 ? 0x56789a : 0xfaf3e2), ZINC);
      b.cone(x + 0.18, 2.47, h + 0.44, 0.2, 0.02, 0.1, ZINC, null);
    }
    for (const x of [7.9, 9.9, 11.5]) {
      b.box(x, 1.4, h + 0.6, 0.5, 0.2, 0.32, 0xd9a67c);
      for (const dx of [0.1, 0.25, 0.4]) b.cone(x + dx, 1.5, h + 0.92, 0.045, 0.035, 0.12, 0xc9683f);
    }
    for (const x of [7.5, 8.8, 10.1, 11.4]) topiary(b, x, 2.95, 0xb9ab90, 2);

    // Café
    block(b, 9.9, 4.9, 0, 2.5, 1.35, 1.2, (s, v, side) => {
      if (v > 0.94 && v < 1.14) return !side && written("CAFÉ", (s - 0.72) / 1.06, (v - 0.965) / 0.15) ? 0xffe08a : 0x6e2028;
      const bay = wrap(s, side ? 0.675 : 0.625);
      if (v < 0.22 || v > 0.86 || bay < 0.07) return 0x8c2a32;
      return v < 0.25 || bay < 0.1 ? 0xb4444a : bay + v > 0.75 && bay + v < 0.9 ? 0xfff0c0 : 0xf3c873;
    }, 0x93a0b0);
    b.box(9.85, 4.85, 1.2, 2.6, 1.45, 0.07, 0xfaf3e2, 0x93a0b0);
    b.quad([9.85, 6.27, 0.92], [12.45, 6.27, 0.92], [12.45, 6.95, 0.68], [9.85, 6.95, 0.68], stripes(0xc63a40, WHITE, 0.2));
    b.quad([9.85, 6.95, 0.68], [12.45, 6.95, 0.68], [12.45, 6.95, 0.57], [9.85, 6.95, 0.57], stripes(0xa52f38, 0xe6dfd0, 0.2), false);
    for (const [x, y, shade] of [[9, 7.5, 1], [10.3, 7.7, 0], [11.5, 7.6, 1]] as const) {
      b.cone(x, y, 0, 0.1, 0.04, 0.03, 0x2b2a35);
      b.line([x, y, 0], [x, y, 0.32], 0x2b2a35, 1.6);
      b.cone(x, y, 0.32, 0.22, 0.22, 0.03, 0xe8dcc4, 0xfaf6ea);
      b.cone(x + 0.06, y + 0.04, 0.35, 0.04, 0.045, 0.06, WHITE, 0x6b4028);
      for (const [dx, dy] of [[0.4, 0.05], [-0.1, 0.4]] as const) {
        b.cone(x + dx, y + dy, 0.18, 0.11, 0.11, 0.03, 0xd9a05a);
        b.line([x + dx, y + dy, 0], [x + dx, y + dy, 0.18], 0xb07a42, 2);
        b.box(x + dx * 1.35 - 0.02, y + dy * 1.35 - 0.02, 0.18, 0.05, 0.05, 0.24, 0xc98e4c);
      }
      if (shade) parasol(b, x - 0.05, y - 0.05, 0xc63a40, 1);
    }

    // Jardin à la française
    b.floor(0.3, 7, 5.5, 4.6, (x, y) => (Math.hypot((x - 3) / 1.45, (y - 9.2) / 1.15) < 1 ? null : noise(Math.floor(x * 18), Math.floor(y * 18)) > 0.7 ? 0xd3bf94 : 0xe3d2a8), 0.01);
    basin(b, GARDEN, oval(3, 9.2, 1.55, 1.24, 2), water(GARDEN, t, 0x74dbe8, 0x2f93c4, false), 0xefe6d2, 0xb9ab90);
    fountain(b, 3, 9.2, 0.62, t, 0xe6dbc2, 2);
    for (const [x, y] of [[0.7, 7.4], [4, 7.4], [0.7, 10.3], [4, 10.3]] as Flat[]) {
      for (const [dx, dy, hw, hd] of [[0, 0, 1.3, 0.13], [0, 0.97, 1.3, 0.13], [0, 0, 0.13, 1.1], [1.17, 0, 0.13, 1.1]] as const) hedge(b, x + dx, y + dy, hw, hd, 0.2);
      flowers(b, x + 0.42, y + 0.55, 0, 0.27, BED, x);
      flowers(b, x + 0.88, y + 0.55, 0, 0.27, [0x7a5fc0, 0xd9c8f2], y);
      b.cone(x + 0.65, y + 0.55, 0, 0.17, 0.02, 0.62, 0x3f8f35, null);
    }

    // Entrée
    const arch = (s: number, lift = 0): Vec => [7.2 - Math.cos(s * Math.PI) * 1.1, 11, 1.5 + Math.sin(s * Math.PI) * (0.62 + lift)];
    for (const x of [6.1, 8.3]) {
      b.cone(x, 11, 0, 0.17, 0.1, 0.2, GREEN_IRON);
      b.line([x, 11, 0], [x, 11, 1.55], GREEN_IRON, 3.8);
      const out = x < 7 ? -1 : 1;
      for (let i = 0; i < 6; i++) {
        const stem = (k: number): Vec => [x + out * Math.sin((k / 6) * 2.3) * 0.34, 11, 1.3 + (k / 6) * 0.95];
        b.line(stem(i), stem(i + 1), GREEN_IRON, 2.2);
      }
      lit(b, 0.65, () => b.ball(x + out * 0.2, 11, 2.3, 0.14, 0xffa63a, 1.15));
      for (let k = 0; k < 4; k++) b.line([x, 11, 0.3 + k * 0.3], [x + out * 0.18, 11, 0.42 + k * 0.3], GREEN_IRON, 1.4);
    }
    for (let i = 0; i < 18; i++) {
      b.line(arch(i / 18), arch((i + 1) / 18), GREEN_IRON, 2.6);
      b.line(arch(i / 18, 0.3), arch((i + 1) / 18, 0.3), GREEN_IRON, 2);
      if (i % 2) b.line(arch(i / 18), arch((i + 1) / 18, 0.3), 0x4f8f70, 1.3);
    }
    b.box(6.32, 10.95, 1.3, 1.76, 0.1, 0.46, (x, _y, z) => (x < 6.37 || x > 8.03 || z < 1.34 || z > 1.72 ? GREEN_IRON : written("PARIS", (x - 6.56) / 1.28, (z - 1.41) / 0.25) ? GREEN_IRON : 0xf7e7a6));
    for (const [x, X] of [[5.1, 5.95], [8.45, 9.3]] as Flat[]) {
      for (let px = x; px <= X; px += 0.14) b.line([px, 11, 0], [px, 11, 0.5], GREEN_IRON, 1.2);
      for (const z of [0.12, 0.44]) b.line([x, 11, z], [X, 11, z], GREEN_IRON, 1.5);
    }

    // Colonne d'affiches
    const [cx, cy] = [9.5, 9.9];
    b.cone(cx, cy, 0, 0.36, 0.33, 0.16, GREEN_IRON);
    b.cone(cx, cy, 0.16, 0.29, 0.29, 1, (x, y, z) => {
      const turn = ((Math.atan2(y - cy, x - cx) / (2 * Math.PI)) * 5 + 5) % 5;
      const [u, v] = [turn % 1, (z - 0.16) % 0.5];
      if (u < 0.07 || v < 0.04) return 0xefe6d2;
      const ink = [0xd8405a, 0x2f5fa8, 0xf0b53a, 0x3f8f72, 0xe8763a][(Math.floor(turn) + Math.floor((z - 0.16) / 0.5) * 2) % 5]!;
      return v > 0.34 && v < 0.4 ? 0xfaf3e2 : Math.hypot(u - 0.5, (v - 0.2) * 2) < 0.2 ? 0xfaf3e2 : ink;
    });
    b.cone(cx, cy, 1.16, 0.38, 0.38, 0.09, GREEN_IRON);
    b.ball(cx, cy, 1.25, 0.31, (_x, _y, z) => (z < 1.25 ? null : 0x3f8060), 0.9);
    b.ball(cx, cy, 1.57, 0.05, GOLD);

    for (let i = 0; i < 4; i++) planeTree(b, 13.3, 5.3 + i * 1.75, i);
    for (const [x, y] of [[0.7, 1], [0.7, 3], [0.7, 5], [5.5, 1]] as Flat[]) planeTree(b, x, y, x + y);
    for (const [x, y] of [[10.8, 11.1], [12.1, 11.1]] as Flat[]) {
      b.box(x, y - 0.6, 0.17, 0.85, 0.24, 0.05, 0x4f8f5a);
      b.box(x, y - 0.66, 0.3, 0.85, 0.05, 0.14, 0x4f8f5a);
      for (const dx of [0.05, 0.75]) b.box(x + dx, y - 0.6, 0, 0.05, 0.22, 0.18, 0x2b2a35);
    }
    flowers(b, 11.3, 9.5, 0, 0.5, BED, 2);
    hedge(b, 10.3, 8.95, 2, 0.14, 0.22);
    for (const [x, y] of [[5.85, 6.9], [8.55, 5.4], [5.85, 9.3], [8.6, 9]] as Flat[]) lampPost(b, x, y);
  },
};
