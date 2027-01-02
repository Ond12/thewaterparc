import { arched, bamboo, stoneLantern } from "../../game/art/annexes.ts";
import { blend, noise, type Baker, type Flat } from "../../game/art/baker.ts";
import { lit } from "../../game/art/extras.ts";
import { basin, foliage, flowers, GOLD, oval, rock, water, WOOD } from "../../game/art/furniture.ts";
import { block, cobbles, hipRoof, spiral, splashPool, wrap } from "./shapes.ts";
import type { Theme } from "./index.ts";

const VERMILION = 0xd8402f;
const [TIMBER, PAPER, TILE, STONE] = [0x5b3a2a, 0xf3ead4, 0x4b5670, 0xb9b3a6];
const tiles = (color: number) => (s: number, up: number): number => (wrap(s, 0.13) < 0.035 ? blend(color, 0x141428, 0.3) : up < 0.1 ? blend(color, 0xffffff, 0.25) : color);

/** Cloison de papier dans son cadre de bois. */
const shoji = (s: number, v: number, low: number, high: number, width: number): number => {
  const at = wrap(s, width);
  if (at < 0.05 || v < low + 0.04 || v > high - 0.04) return TIMBER;
  return wrap(at, width / 4) < 0.018 || wrap(v - low, 0.17) < 0.018 ? 0x9a7a5a : 0xfdf3d8;
};

function blossom(b: Baker, x: number, y: number, z: number, r: number, color: number, seed: number): void {
  const petals = (tone: number) => (px: number, py: number, pz: number) => blend(tone, 0xffffff, noise(Math.floor((px - py) * 16), Math.floor(pz * 18)) > 0.72 ? 0.45 : 0);
  b.ball(x, y, z, r * 0.84, petals(blend(color, 0x8a2f62, 0.3)), 0.85);
  const n = Math.round(18 + r * 34);
  for (let i = 0; i < n; i++) {
    const up = 1 - (i / n) * 1.5;
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    b.ball(x + Math.cos(i * 2.399 + seed) * flat * r * 0.78, y + Math.sin(i * 2.399 + seed) * flat * r * 0.78, z + up * r * 0.66, r * (0.27 + noise(i, seed) * 0.12), petals(blend(color, up > 0 ? 0xffd9e6 : 0xa03a72, Math.abs(up) * 0.3)), 0.85);
  }
}
function cherry(b: Baker, x: number, y: number, size: number, seed: number): void {
  b.line([x, y, 0], [x + 0.06, y, 0.8 * size], 0x5a3a30, 5 * size);
  b.line([x + 0.03, y, 0.55 * size], [x + 0.36 * size, y - 0.1, 1.05 * size], 0x5a3a30, 2.6);
  b.line([x + 0.03, y, 0.6 * size], [x - 0.32 * size, y + 0.08, 1.05 * size], 0x5a3a30, 2.6);
  for (const [dx, dy, z, r, color] of [[0, 0, 1.42, 0.52, 0xf78fb6], [0.4, 0.05, 1.16, 0.36, 0xfba8c6], [-0.38, 0.12, 1.2, 0.37, 0xee78a5]] as const)
    blossom(b, x + dx * size, y + dy * size, z * size, r * size, color, seed + dx * 9);
  flowers(b, x, y + 0.1, -0.02, 0.5 * size, [0xf9c6d8, 0xf4a3c0], seed);
}
function redLantern(b: Baker, x: number, y: number, z: number): void {
  b.line([x, y, z], [x, y, z + 0.16], 0x30242a, 0.8);
  lit(b, 0.45, () => b.ball(x, y, z - 0.05, 0.11, (_x, _y, pz) => (wrap(pz, 0.05) < 0.014 ? 0xb52a22 : 0xf0533b), 1.25));
}

function pagoda(b: Baker, x: number, y: number): void {
  b.box(x - 0.95, y - 0.95, 0, 1.9, 1.9, 0.16, 0xa9a294, STONE);
  let z = 0.16;
  for (let i = 0; i < 5; i++) {
    const r = 0.66 - i * 0.055;
    block(b, x - r, y - r, z, r * 2, r * 2, 0.62, (s, v) => (v < 0.1 || v > 0.54 || wrap(s, r * 0.66) < 0.06 || s > r * 2 - 0.06 ? VERMILION : v < 0.16 || wrap(s, r * 0.66) < 0.1 ? 0xc9b48c : PAPER));
    for (const [px, py] of [[x + r + 0.1, y + r + 0.1], [x - r - 0.1, y + r + 0.1], [x + r + 0.1, y - r - 0.1]] as Flat[]) b.line([px, py, z + 0.06], [px, py, z + 0.24], VERMILION, 1);
    b.line([x - r - 0.1, y + r + 0.1, z + 0.24], [x + r + 0.1, y + r + 0.1, z + 0.24], VERMILION, 1.3);
    b.line([x + r + 0.1, y - r - 0.1, z + 0.24], [x + r + 0.1, y + r + 0.1, z + 0.24], VERMILION, 1.3);
    const last = i === 4;
    hipRoof(b, x, y, z + 0.6, [r + 0.36, r + 0.36], last ? [0.03, 0.03] : [r - 0.05, r - 0.05], last ? 0.55 : 0.3, tiles(TILE), 0.15, 1.3);
    z += 0.88;
  }
  b.gloss = 0.8;
  b.line([x, y, z + 0.1], [x, y, z + 1.05], GOLD, 2.4);
  for (let i = 0; i < 5; i++) b.cone(x, y, z + 0.28 + i * 0.13, 0.11 - i * 0.012, 0.11 - i * 0.012, 0.04, GOLD);
  b.ball(x, y, z + 1.06, 0.06, GOLD);
  b.gloss = 0;
}

const BATH = oval(3, 9.2, 1.95, 1.25, 2.3);

export const japan: Theme = {
  id: "japon",
  name: "Japon",
  text: "Un jardin de temple au printemps : vermillon, bois sombre et cerisiers en fleurs.",
  changes: {
    Entrée: "grand torii vermillon",
    "Tour à toboggan": "pagode à cinq étages",
    Bassin: "source chaude entre les rochers, petit pont rouge",
    Vestiaires: "maison de bois, cloisons de papier et rideaux indigo",
    Snack: "comptoir à ramen, lanternes rouges",
    Plantes: "cerisiers, bambous, jardin de sable ratissé",
  },
  path: cobbles(0xc9c2b2, 0x8f9a72, 0.34),
  grass: 0x6fae50,
  pools: [BATH, splashPool(3.2, 3.2, 1.62)],
  draw(b, t) {
    pagoda(b, 3.2, 3.2);
    b.box(3.05, 3.8, 2.72, 0.3, 0.9, 0.07, VERMILION, WOOD);
    spiral(b, 3.2, 3.2, 1.62, 2.75, 1.75, 0xf3a0bd, { shallow: 0x7fe0dc, deep: 0x2f9fb6, rim: 0xd8d0bf, frieze: VERMILION }, t, VERMILION);

    // Vestiaires
    b.box(7, 1, 0, 5.2, 1.9, 0.14, 0x8a7a6a, WOOD);
    block(b, 7.15, 1.1, 0.14, 4.9, 1.55, 0.95, (s, v, side) => shoji(s, v, 0, 0.95, side ? 0.77 : 0.7));
    hipRoof(b, 9.6, 1.9, 1.08, [2.85, 1.25], [1.9, 0.06], 0.85, tiles(TILE), 0.13, 1.25);
    b.box(7.6, 1.84, 1.9, 4, 0.12, 0.1, 0x343c52);
    for (const x of [8.55, 9.95]) {
      b.quad([x, 2.72, 0.5], [x + 0.95, 2.72, 0.5], [x + 0.95, 2.72, 1.02], [x, 2.72, 1.02], (px, _y, z) => (wrap(px - x, 0.318) < 0.02 && z < 0.9 ? null : Math.hypot(px - x - 0.475, z - 0.76) < 0.13 ? 0xf6f1e4 : 0x2c4a86), false);
      b.line([x - 0.03, 2.72, 1.02], [x + 0.98, 2.72, 1.02], TIMBER, 1.6);
    }

    // Comptoir à ramen
    block(b, 9.9, 4.9, 0, 2.5, 1.35, 1.15, (s, v, side) => (!side && v > 0.42 && v < 0.98 && s > 0.1 && s < 2.4 ? (v < 0.7 ? 0x8a5a3c : 0x4a3030) : wrap(s, 0.16) < 0.025 ? TIMBER : 0x8d5b3a));
    b.box(9.95, 6.2, 0.38, 2.4, 0.26, 0.06, 0xe0b070);
    hipRoof(b, 11.15, 5.65, 1.12, [1.55, 1.05], [1, 0.05], 0.62, tiles(0xa83a34), 0.12, 1.2);
    b.quad([10, 6.3, 0.78], [12.3, 6.3, 0.78], [12.3, 6.3, 1.06], [10, 6.3, 1.06], (px) => (wrap(px, 0.383) < 0.02 ? null : 0xf3ead4), false);
    for (let i = 0; i < 4; i++) redLantern(b, 9.85 + i * 0.86, 6.75, 0.9);
    for (let i = 0; i < 4; i++) {
      b.cone(10.25 + i * 0.6, 6.85, 0, 0.1, 0.1, 0.24, 0x7a4a30, 0xd8402f);
      b.cone(10.25 + i * 0.6, 6.33, 0.44, 0.05, 0.09, 0.06, 0x2f3f66, 0xf0c070);
    }
    for (const x of [9.6, 11.6]) {
      b.box(x, 7.55, 0.2, 0.85, 0.42, 0.05, 0xc98e54);
      for (const dx of [0.08, 0.7]) b.box(x + dx, 7.6, 0, 0.07, 0.32, 0.2, TIMBER);
      for (const dy of [-0.28, 0.6]) b.box(x + 0.05, 7.55 + dy, 0.1, 0.75, 0.16, 0.05, VERMILION);
    }

    // Source chaude
    basin(b, BATH, oval(3, 9.2, 2.2, 1.48, 2.3), water(BATH, t, 0x8fe4dc, 0x3aa7b4, false), 0xa59f95, 0x6f6a66);
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * 2 * Math.PI;
      if (Math.sin(a) < 0.75 || i % 2) rock(b, 3 + Math.cos(a) * 2.14, 9.2 + Math.sin(a) * 1.42, 0.17 + (i % 3) * 0.06, i);
    }
    arched(b, 1, 5, 8.9, 0.55, VERMILION);
    // Palissade de bambou derrière le bain
    b.box(0.6, 7.3, 0, 4.6, 0.07, 0.62, (x, _y, z) => (wrap(x, 0.09) < 0.02 ? 0x8f8a3c : z > 0.46 && z < 0.52 ? 0x6b4a2a : 0xcdbf68));

    // Torii
    for (const x of [6.1, 8.3]) {
      b.cone(x, 11, 0, 0.19, 0.17, 0.14, 0x3a3440);
      b.cone(x, 11, 0.14, 0.13, 0.11, 2.2, VERMILION);
    }
    b.box(5.75, 10.93, 1.78, 2.9, 0.14, 0.15, VERMILION);
    b.box(7.05, 10.95, 1.93, 0.3, 0.1, 0.3, 0x2f3f66, GOLD);
    for (let i = 0; i < 14; i++) {
      const [u, v] = [-1 + i / 7, -1 + (i + 1) / 7];
      const z = (s: number) => 2.24 + Math.abs(s) ** 3 * 0.18;
      const [x, X] = [7.2 + u * 1.8, 7.2 + v * 1.8];
      for (const [low, high, y, color] of [[0, 0.15, 11.1, VERMILION], [0.15, 0.25, 11.16, 0x3a3440]] as const) {
        b.quad([x, y, z(u) + low], [X, y, z(v) + low], [X, y, z(v) + high], [x, y, z(u) + high], color);
        b.quad([x, y - 0.3, z(u) + high], [X, y - 0.3, z(v) + high], [X, y, z(v) + high], [x, y, z(u) + high], color);
      }
      if (i === 13) b.quad([X, 10.84, z(1)], [X, 11.16, z(1)], [X, 11.16, z(1) + 0.25], [X, 10.84, z(1) + 0.25], 0x3a3440);
    }

    // Jardin de sable
    const stones: Flat[] = [[10.1, 10], [11.7, 10.6]];
    b.box(9.1, 9.2, 0, 3.8, 2.2, 0.06, 0x7a6a58, (x, y) => {
      if (x < 9.2 || x > 12.8 || y < 9.3 || y > 11.3) return 0x8a7a66;
      const near = Math.min(...stones.map(([sx, sy]) => Math.hypot(x - sx, y - sy)));
      return wrap(near < 0.85 ? near : y, 0.15) < 0.05 ? 0xd3c6a4 : 0xf0e6ca;
    });
    rock(b, 10.1, 10, 0.3, 2);
    rock(b, 11.7, 10.6, 0.22, 5);

    for (const [x, y] of [[5.85, 7.6], [8.6, 8.9], [5.85, 10], [8.6, 4.95]] as Flat[]) stoneLantern(b, x, y);
    for (const [x, y] of [[0.6, 6.6], [0.5, 7.9], [12.9, 3.5], [13, 5.4], [13.2, 4.6]] as Flat[]) bamboo(b, x, y);
    cherry(b, 1, 1.1, 1.05, 1);
    cherry(b, 6, 1.2, 1.1, 4);
    cherry(b, 13.2, 1.3, 0.95, 7);
    cherry(b, 0.9, 11.2, 0.85, 3);
    cherry(b, 13.4, 11.2, 0.95, 5);
    cherry(b, 0.9, 4.3, 1, 8);
    cherry(b, 2, 6.3, 0.75, 6);
    foliage(b, 4.9, 11.3, 0.14, 0.3, 0x4c9c37, 2);
    foliage(b, 9.2, 11.7, 0.1, 0.22, 0x5fae3f, 3);
  },
};
