import { isPath, lotAt, MAP } from "../layout.ts";
import { BORDER, ROAD, type PropId } from "../plan.ts";
import { blend, newPicture, noise, smooth, type Baker, type Flat, type Paint, type Picture } from "./baker.ts";
import { project, TILE_H, TILE_W, unproject } from "./geometry.ts";
import { bin, BLUE, cladding, DARK, flowers, foliage, GREEN, leaves, ORANGE, palm, parasol, PINK, planks, PURPLE, RED, rock, shingles, STEEL, stripes, table, TAU, TEAL, WHITE, WOOD, YELLOW } from "./furniture.ts";

const EARTH = 52;
type Prop = { w?: number; d?: number; height: number; draw: (b: Baker) => void };

function trunk(b: Baker, x: number, y: number, h: number, r: number, bark: Paint): void {
  b.cone(x, y, 0, r * 1.7, r, 0.12, bark, null);
  b.cone(x, y, 0.1, r, r * 0.75, h, bark, null);
}
const bark = (color: number): Paint => (x, y, z) => (noise(Math.floor((x - y) * 30), Math.floor(z * 9)) > 0.6 ? blend(color, 0x201410, 0.35) : color);

function leafy(b: Baker, color: number, seed: number): void {
  trunk(b, 0.5, 0.5, 0.75, 0.075, bark(0x8a5f3c));
  b.line([0.5, 0.5, 0.6], [0.72, 0.42, 0.95], 0x7a5233, 2);
  b.line([0.5, 0.5, 0.55], [0.32, 0.6, 0.9], 0x7a5233, 2);
  foliage(b, 0.5, 0.5, 1.2, 0.46, color, seed);
  foliage(b, 0.76, 0.4, 1.02, 0.27, color, seed + 1);
  foliage(b, 0.26, 0.62, 0.98, 0.28, color, seed + 2);
  foliage(b, 0.52, 0.42, 1.6, 0.3, blend(color, 0xc9ea70, 0.16), seed + 3);
}
function conifer(b: Baker, scale: number, color: number, seed: number): void {
  trunk(b, 0.5, 0.5, 0.3 * scale, 0.07, bark(0x6f4a2e));
  const rings = Math.round(7 * scale);
  for (let i = 0; i < rings; i++) {
    const s = i / rings;
    const [z, r] = [(0.24 + s * 1.75) * scale, (0.5 - s * 0.42) * Math.min(1, scale + 0.1)];
    b.cone(0.5, 0.5, z, r * 0.8, 0.02, 0.45 * scale, leaves(blend(color, 0x0d3028, 0.25)), null);
    // Branches tombantes
    const n = Math.max(5, Math.round(15 * (1 - s)));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + i * 0.7 + seed;
      const reach = r * (0.88 + noise(k, i + seed) * 0.28);
      const tip = [0.5 + Math.cos(a) * reach, 0.5 + Math.sin(a) * reach, z - 0.05] as const;
      const side = 0.13 * (1 - s * 0.5);
      b.triangle([0.5, 0.5, z + 0.32 * scale], [tip[0] - Math.sin(a) * side, tip[1] + Math.cos(a) * side, z + 0.06], tip, leaves(color));
      b.triangle([0.5, 0.5, z + 0.32 * scale], [tip[0] + Math.sin(a) * side, tip[1] - Math.cos(a) * side, z + 0.06], tip, leaves(blend(color, 0xa8dc6a, 0.14)));
    }
  }
}

function car(b: Baker, color: number): void {
  const glass = 0x5e93ad;
  for (const [x, y] of [[0.35, 0.16], [1.25, 0.16], [0.35, 0.72], [1.25, 0.72]] as Flat[]) b.ball(x, y, 0.1, 0.12, (_px, _py, z) => (Math.abs(z - 0.1) < 0.045 ? 0xc3ced9 : 0x23283a), 1);
  b.gloss = 0.7;
  b.box(0.1, 0.14, 0.09, 1.45, 0.62, 0.2, (x, _y, z) => (z < 0.13 ? DARK : z > 0.2 && z < 0.225 ? blend(color, 0xffffff, 0.5) : x > 0.79 && x < 0.805 ? blend(color, DARK, 0.5) : color), color);
  b.box(0.42, 0.18, 0.29, 0.78, 0.54, 0.2, (x, y, z) => (z > 0.31 && z < 0.46 && (y > 0.71 ? Math.abs(x - 0.81) > 0.03 && x > 0.46 && x < 1.16 : y > 0.22 && y < 0.68) ? glass : color), blend(color, 0xffffff, 0.12));
  b.gloss = 0;
  b.box(1.55, 0.18, 0.18, 0.02, 0.12, 0.06, 0xfff3b8);
  b.box(1.55, 0.6, 0.18, 0.02, 0.12, 0.06, 0xfff3b8);
}

/** Barrière en bois peint, d'une case. */
function fence(b: Baker, along: "x" | "y"): void {
  const p = (s: number, z: number, out = 0) => (along === "x" ? [s, 0.5 + out, z] : [0.5 + out, s, z]) as [number, number, number];
  for (let i = 0; i < 6; i++) {
    const s = i / 6 + 0.03;
    b.quad(p(s, 0.02), p(s + 0.1, 0.02), p(s + 0.1, 0.42), p(s, 0.42), WHITE);
    b.triangle(p(s, 0.42), p(s + 0.1, 0.42), p(s + 0.05, 0.5), WHITE);
  }
  for (const z of [0.14, 0.33]) b.line(p(0, z, -0.02), p(1, z, -0.02), 0xd9d2c0, 1.6);
}

const bed = (b: Baker, colors: readonly number[], seed: number) => {
  for (let i = 0; i < 16; i++) b.ball(0.5 + Math.cos((i / 16) * TAU) * 0.4, 0.5 + Math.sin((i / 16) * TAU) * 0.4, 0.02, 0.075, i % 2 ? 0xe8dcc0 : 0xcfbf9f, 0.8);
  b.floor(0.1, 0.1, 0.8, 0.8, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.38 ? blend(0x6b4326, 0x3e2413, noise(Math.floor(x * 30), Math.floor(y * 30)) * 0.5) : null), 0.02);
  flowers(b, 0.5, 0.5, 0.02, 0.33, colors, seed);
};

export const PROPS: Record<PropId, Prop> = {
  palm: { height: 3, draw: (b) => palm(b, 0.4, 0.55, 2, 0.4) },
  palmLow: { height: 2.4, draw: (b) => (palm(b, 0.6, 0.45, 1.3, 1.3, -0.18), flowers(b, 0.45, 0.6, 0, 0.2, [ORANGE, WHITE], 1)) },
  tree: { height: 2.4, draw: (b) => leafy(b, 0x55a53a, 1) },
  treeAutumn: { height: 2.4, draw: (b) => leafy(b, 0xe59a35, 4) },
  birch: {
    height: 2.5,
    draw: (b) => {
      const white: Paint = (x, y, z) => (noise(Math.floor((x - y) * 12), Math.floor(z * 26)) > 0.78 ? 0x4a4650 : 0xf1ece0);
      b.cone(0.45, 0.5, 0, 0.065, 0.045, 1.2, white, null);
      b.cone(0.62, 0.55, 0, 0.05, 0.035, 1.0, white, null);
      foliage(b, 0.45, 0.48, 1.45, 0.36, 0x8cc64a, 2, 1.15);
      foliage(b, 0.68, 0.56, 1.15, 0.27, 0x9ad052, 5, 1.1);
    },
  },
  pine: { height: 2.6, draw: (b) => conifer(b, 1, 0x3d8f55, 1) },
  pineSmall: { height: 1.8, draw: (b) => conifer(b, 0.68, 0x4a9d58, 3) },
  bush: {
    height: 1,
    draw: (b) => {
      foliage(b, 0.38, 0.52, 0.17, 0.27, 0x4f9f3a, 1);
      foliage(b, 0.68, 0.45, 0.14, 0.22, 0x6cb544, 3);
      foliage(b, 0.6, 0.74, 0.1, 0.17, 0x5aa83c, 6);
      for (let i = 0; i < 7; i++) b.ball(0.38 + Math.cos(i * 2.4) * 0.2, 0.52 + Math.sin(i * 2.4) * 0.2, 0.32 - (i % 3) * 0.05, 0.03, i % 2 ? 0xff8fbd : 0xffffff);
    },
  },
  hedge: {
    height: 0.9,
    draw: (b) => {
      b.box(0.06, 0.28, 0, 0.88, 0.44, 0.42, leaves(0x4c9a38), leaves(0x6bb544));
      for (let i = 0; i < 26; i++) b.ball(0.1 + noise(i, 1) * 0.8, 0.3 + noise(i, 2) * 0.42, 0.4, 0.07, leaves(0x74bd48), 0.6);
    },
  },
  flowers: { height: 0.6, draw: (b) => bed(b, [0xff5d7e, YELLOW, WHITE, PINK], 0) },
  flowersBlue: { height: 0.6, draw: (b) => bed(b, [0x5f8df0, WHITE, PURPLE, 0xffd76a], 2) },
  tufts: {
    height: 0.6,
    draw: (b) => {
      for (let i = 0; i < 46; i++) {
        const c = Math.floor(noise(i, 5) * 4);
        const [x, y] = [0.2 + noise(c, 1) * 0.6 + (noise(i, 1) - 0.5) * 0.2, 0.2 + noise(c, 2) * 0.6 + (noise(i, 2) - 0.5) * 0.2];
        b.line([x, y, 0], [x + (noise(i, 3) - 0.5) * 0.12, y, 0.1 + noise(i, 4) * 0.14], [0x4f9a33, 0x8ed052, 0x6cb73f][i % 3]!, 0.9);
      }
      for (let i = 0; i < 5; i++) b.ball(0.2 + noise(i, 7) * 0.6, 0.2 + noise(i, 8) * 0.6, 0.13, 0.03, [WHITE, YELLOW][i % 2]!);
    },
  },
  rocks: { height: 0.8, draw: (b) => (rock(b, 0.45, 0.5, 0.26, 3), flowers(b, 0.75, 0.7, 0, 0.12, [YELLOW, WHITE], 1)) },
  bench: {
    height: 0.8,
    draw: (b) => {
      for (let i = 0; i < 3; i++) {
        b.box(0.12, 0.4 + i * 0.085, 0.17, 0.76, 0.065, 0.035, 0xc98e54);
        b.box(0.12, 0.36, 0.24 + i * 0.075, 0.76, 0.03, 0.055, 0xd9a468);
      }
      for (const x of [0.18, 0.82]) {
        b.line([x, 0.62, 0], [x, 0.6, 0.17], DARK, 1.6);
        b.line([x, 0.36, 0], [x, 0.36, 0.45], DARK, 1.6);
        b.line([x, 0.36, 0.29], [x, 0.63, 0.29], DARK, 1.3);
      }
    },
  },
  lamp: {
    height: 1.8,
    draw: (b) => {
      b.cone(0.5, 0.5, 0, 0.11, 0.06, 0.13, 0x24555c);
      b.line([0.5, 0.5, 0], [0.5, 0.5, 1.2], 0x2f6f73, 1.9);
      b.ball(0.5, 0.5, 0.7, 0.045, YELLOW);
      b.glow = 0.65;
      b.ball(0.5, 0.5, 1.32, 0.12, 0xfff0a8);
      b.glow = 0;
      b.cone(0.5, 0.5, 1.4, 0.15, 0.03, 0.09, 0x24555c, null);
      b.ball(0.5, 0.5, 1.51, 0.03, YELLOW);
      // Panier fleuri
      b.line([0.5, 0.5, 0.95], [0.72, 0.5, 0.95], 0x24555c, 1.2);
      foliage(b, 0.72, 0.5, 0.8, 0.11, 0x4f9f3a, 2);
      for (let i = 0; i < 5; i++) b.ball(0.72 + Math.cos(i * 1.9) * 0.1, 0.5 + Math.sin(i * 1.9) * 0.1, 0.83 + (i % 2) * 0.05, 0.035, i % 2 ? PINK : WHITE);
    },
  },
  bin: { height: 0.6, draw: (b) => bin(b, 0.5, 0.5, GREEN) },
  fountain: {
    height: 1.4,
    draw: (b) => {
      b.cone(0.5, 0.5, 0, 0.47, 0.45, 0.17, (x, y, z) => (z > 0.13 ? WHITE : Math.floor((Math.atan2(y - 0.5, x - 0.5) / TAU + 1) * 18) % 2 ? 0xd9cdb4 : 0xe8dcc0), (x, y) => (Math.hypot(x - 0.5, y - 0.5) > 0.37 ? WHITE : null));
      b.floor(0.1, 0.1, 0.8, 0.8, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.38 ? (Math.sin(Math.hypot(x - 0.5, y - 0.5) * 60) > 0.6 ? 0xd8fafc : 0x55cde6) : null), 0.12);
      b.cone(0.5, 0.5, 0.1, 0.06, 0.05, 0.4, WHITE);
      b.cone(0.5, 0.5, 0.48, 0.05, 0.23, 0.1, WHITE, 0x8ce6f2);
      b.glow = 0.3;
      for (let i = 0; i < 12; i++) for (let k = 0; k < 6; k++) {
        const at = (s: number) => [0.5 + Math.cos((i / 12) * TAU) * s * 0.34, 0.5 + Math.sin((i / 12) * TAU) * s * 0.34, 0.6 + Math.sin(s * 2.6) * 0.22 - s * s * 0.5] as const;
        b.line(at(k / 6), at((k + 1) / 6), i % 2 ? WHITE : 0xb5effa, 1);
      }
      b.glow = 0;
    },
  },
  kiosk: {
    height: 1.7,
    draw: (b) => {
      b.box(0.2, 0.3, 0, 0.6, 0.42, 0.42, (x, y) => (y > 0.71 ? (Math.floor(x / 0.1) % 2 ? WHITE : PINK) : PINK), planks(0xd9a468));
      for (const x of [0.22, 0.78]) b.line([x, 0.34, 0.4], [x, 0.34, 1], WHITE, 1.5);
      parasol(b, 0.5, 0.5, PINK, 1.02);
      for (let i = 0; i < 4; i++) {
        b.cone(0.3 + i * 0.13, 0.62, 0.42, 0.012, 0.04, 0.09, 0xe9b058, null);
        b.ball(0.3 + i * 0.13, 0.62, 0.55, 0.05, [0xfff3d6, 0xff7fae, 0x8d5636, 0x9fe0c0][i]!);
      }
      b.ball(0.26, 0.73, 0.1, 0.1, (x, _y, z) => (Math.hypot(x - 0.26, z - 0.1) < 0.04 ? YELLOW : DARK));
      b.ball(0.74, 0.73, 0.1, 0.1, (x, _y, z) => (Math.hypot(x - 0.74, z - 0.1) < 0.04 ? YELLOW : DARK));
    },
  },
  statue: {
    // Un dauphin doré sur son socle.
    height: 1.7,
    draw: (b) => {
      b.box(0.22, 0.22, 0, 0.56, 0.56, 0.1, 0xd9cdb4, WHITE);
      b.box(0.3, 0.3, 0.1, 0.4, 0.4, 0.36, 0xe8dcc0, WHITE);
      b.gloss = 1;
      const at = (s: number) => [0.3 + s * 0.42, 0.5, 0.56 + Math.sin(s * 2.9) * 0.42 + s * 0.12] as const;
      for (let i = 0; i <= 16; i++) b.ball(...at(i / 16), 0.03 + Math.sin(Math.min(1, i / 13) * Math.PI * 0.75) * 0.1, 0xf6b62c);
      b.triangle([0.5, 0.5, 1.05], [0.42, 0.5, 1.02], [0.38, 0.5, 1.24], 0xf6b62c);
      b.quad([0.3, 0.5, 0.58], [0.15, 0.35, 0.5], [0.22, 0.5, 0.5], [0.15, 0.65, 0.5], 0xf6b62c);
      b.line([0.74, 0.5, 0.74], [0.86, 0.52, 0.68], 0xf6b62c, 2.4);
      b.gloss = 0;
    },
  },
  signpost: {
    height: 1.6,
    draw: (b) => {
      b.cone(0.5, 0.5, 0, 0.09, 0.06, 0.07, 0xcfc8ba);
      b.line([0.5, 0.5, 0], [0.5, 0.5, 1.15], WOOD, 2.4);
      b.ball(0.5, 0.5, 1.18, 0.055, YELLOW);
      ([[BLUE, 1, 0.92], [RED, -1, 0.72], [GREEN, 1, 0.52]] as [number, number, number][]).forEach(([color, way, z]) => {
        const x = (s: number) => 0.5 + s * way;
        b.plate([[x(-0.1), z], [x(0.28), z], [x(0.38), z + 0.075], [x(0.28), z + 0.15], [x(-0.1), z + 0.15]], 0.54, 0.035, (px, _y, pz) => (Math.abs(pz - z - 0.075) < 0.018 && Math.abs(px - x(0.08)) < 0.12 ? WHITE : color), blend(color, DARK, 0.4));
      });
    },
  },
  picnic: {
    height: 1.5,
    draw: (b) => (table(b, 0.45, 0.55, RED), parasol(b, 0.45, 0.55, GREEN, 0.95)),
  },
  shower: {
    height: 1.6,
    draw: (b) => {
      b.box(0.2, 0.25, 0, 0.6, 0.5, 0.05, 0xdfe8ec, (x, y) => ((x * 12) % 1 < 0.2 || (y * 12) % 1 < 0.2 ? 0x9fb6c2 : 0xf4f8fa));
      b.box(0.24, 0.27, 0.05, 0.52, 0.06, 1.05, (x, _y, z) => ((x * 9) % 1 < 0.12 || (z * 9) % 1 < 0.12 ? WHITE : z > 0.75 ? TEAL : 0x7fd3dc));
      for (const x of [0.38, 0.62]) {
        b.line([x, 0.34, 0.95], [x, 0.48, 0.98], STEEL, 1.5);
        b.cone(x, 0.48, 0.9, 0.065, 0.02, 0.07, 0xe4ebf2);
        for (let i = 0; i < 4; i++) b.line([x - 0.03 + i * 0.02, 0.48, 0.86], [x - 0.05 + i * 0.03, 0.5, 0.1], 0xd8fafc, 0.6);
      }
    },
  },
  fenceX: { height: 0.7, draw: (b) => fence(b, "x") },
  fenceY: { height: 0.7, draw: (b) => fence(b, "y") },
  fencePost: { height: 0.8, draw: (b) => b.box(0.43, 0.43, 0, 0.14, 0.14, 0.58, WHITE) },
  carRed: { w: 2, height: 0.8, draw: (b) => car(b, RED) },
  carBlue: { w: 2, height: 0.8, draw: (b) => car(b, 0x3b8ed8) },
  carYellow: { w: 2, height: 0.8, draw: (b) => car(b, YELLOW) },
  bus: {
    w: 4,
    height: 1.4,
    draw: (b) => {
      for (const x of [0.7, 2.9]) for (const y of [0.12, 0.86]) b.ball(x, y, 0.15, 0.17, (_x, _y, z) => (Math.abs(z - 0.15) < 0.06 ? 0xc3ced9 : 0x23283a));
      b.gloss = 0.6;
      b.box(0.1, 0.1, 0.14, 3.5, 0.82, 0.86, (x, y, z) => {
        const side = y > 0.9 ? x : y * 1.6 + 0.24;
        if (z > 0.56 && z < 0.84 && side % 0.44 > 0.06 && side > 0.3 && side < 3.45) return z - 0.56 > (side % 0.44) * 0.8 && side % 0.44 < 0.3 ? 0xa8dbea : 0x5e93ad;
        if (z > 0.3 && z < 0.5) return Math.abs(z - 0.4 - Math.sin(x * 5) * 0.05) < 0.03 ? WHITE : TEAL;
        return z < 0.2 ? DARK : YELLOW;
      }, 0xfff0b8);
      b.gloss = 0;
      b.box(1, 0.35, 1, 0.7, 0.35, 0.08, 0xe8dcc0);
      b.box(3.6, 0.2, 0.24, 0.02, 0.14, 0.09, 0xfff3b8);
      b.box(3.6, 0.66, 0.24, 0.02, 0.14, 0.09, 0xfff3b8);
    },
  },
  busStop: {
    w: 2,
    height: 1.4,
    draw: (b) => {
      for (const x of [0.12, 1.5]) b.line([x, 0.2, 0], [x, 0.2, 0.98], DARK, 2);
      b.quad([0.12, 0.2, 0.15], [1.5, 0.2, 0.15], [1.5, 0.2, 0.9], [0.12, 0.2, 0.9], (x, _y, z) => ((x + z) % 0.7 < 0.1 ? 0xd8f3fa : 0x9fd3e4));
      b.box(0.02, 0.1, 0.98, 1.6, 0.6, 0.07, TEAL, blend(TEAL, 0xffffff, 0.25));
      b.box(0.35, 0.28, 0.16, 0.9, 0.2, 0.05, planks(0xd9a468, 0.09, 1));
    },
  },
  /** Portique d'entrée, à cheval sur l'allée. */
  gate: {
    w: 3,
    height: 3.8,
    draw: (b) => {
      const brick: Paint = (x, y, z) => {
        const row = Math.floor(z / 0.11);
        const s = y > 0.79 ? x : y;
        return z % 0.11 < 0.018 || (s + (row % 2) * 0.09) % 0.18 < 0.018 ? 0xe2d3b4 : noise(Math.floor((s + (row % 2) * 0.09) / 0.18), row) > 0.6 ? 0x2fb0bf : 0x1f97a8;
      };
      for (const x of [-0.5, 2]) {
        b.box(x - 0.06, 0.14, 0, 0.62, 0.72, 0.16, 0xe8dcc0, WHITE);
        b.box(x, 0.2, 0.16, 0.5, 0.6, 1.6, brick, WHITE);
        b.box(x - 0.07, 0.13, 1.76, 0.64, 0.74, 0.12, WHITE);
        // Coupole à godrons
        b.cone(x + 0.25, 0.5, 1.88, 0.27, 0.27, 0.12, 0xfff3d6);
        b.gloss = 0.7;
        b.ball(x + 0.25, 0.5, 2.0, 0.31, (px, py) => (Math.floor((Math.atan2(py - 0.5, px - x - 0.25) / TAU + 1) * 14) % 2 ? ORANGE : 0xffa24d), 1.1);
        b.gloss = 0;
        b.line([x + 0.25, 0.5, 2.3], [x + 0.25, 0.5, 2.85], WHITE, 1.6);
        for (let i = 0; i < 6; i++) b.quad([x + 0.25 + i * 0.07, 0.5 + Math.sin(i) * 0.03, 2.83 - i * 0.012], [x + 0.32 + i * 0.07, 0.5 + Math.sin(i + 1) * 0.03, 2.82 - i * 0.012], [x + 0.32 + i * 0.07, 0.5 + Math.sin(i + 1) * 0.03, 2.6 + i * 0.012], [x + 0.25 + i * 0.07, 0.5 + Math.sin(i) * 0.03, 2.59 + i * 0.012], i % 2 ? RED : YELLOW, false);
        flowers(b, x + 0.25, 0.98, 0, 0.2, [PINK, YELLOW, WHITE], x);
      }
      // Fronton : une vague blanche, car le jeu n'a pas encore de nom.
      const arch = (x: number) => 1.42 + Math.sin(((x + 0.1) / 2.2) * Math.PI) * 0.42;
      const outline: Flat[] = [[0, 1.28], [2, 1.28], ...Array.from({ length: 21 }, (_, i): Flat => [2 - i * 0.1, arch(2 - i * 0.1) + 0.36])];
      b.plate(outline, 0.4, 0.2, (x, _y, z) => {
        const rim = Math.min(z - 1.28, arch(x) + 0.36 - z);
        if (rim < 0.05) return YELLOW;
        const mid = (1.28 + arch(x) + 0.36) / 2;
        const wave = z - mid - Math.sin(x * 9.4) * 0.08;
        return Math.abs(wave) < 0.055 ? WHITE : wave < 0 && wave > -0.14 ? 0x8fe4f2 : RED;
      }, YELLOW);
      for (let i = 0; i < 9; i++) b.triangle([0.05 + i * 0.21, 0.62, 1.29], [0.24 + i * 0.21, 0.62, 1.29], [0.145 + i * 0.21, 0.62, 1.08], [YELLOW, GREEN, BLUE, PINK][i % 4]!, false);
      b.glow = 0.8;
      for (let i = 0; i <= 14; i++) b.ball(0.05 + (i / 14) * 1.9, 0.62, arch(0.05 + (i / 14) * 1.9) + 0.37, 0.04, 0xfff0a0);
      b.glow = 0;
      // Tourniquets et guichet
      for (const x of [0.25, 1, 1.75]) {
        b.box(x - 0.05, 0.35, 0, 0.1, 0.36, 0.34, STEEL, 0xe4ebf2);
        b.line([x, 0.55, 0.26], [x + 0.26, 0.55, 0.22], RED, 1.2);
      }
      b.box(2.62, 0.25, 0, 0.62, 0.55, 0.75, cladding(0xffeebf), WHITE);
      b.quad([2.7, 0.81, 0.35], [3.16, 0.81, 0.35], [3.16, 0.81, 0.64], [2.7, 0.81, 0.64], 0x4a7f99, false);
      b.box(2.66, 0.8, 0.29, 0.54, 0.1, 0.05, WOOD);
      b.roof(2.52, 0.12, 0.75, 0.82, 0.82, 0.36, shingles(RED), stripes(WHITE, YELLOW, 0.09, 2));
    },
  },
};

/** Le terrain entier en une image : pelouse tondue, allées, route, et la tranche de terre comme sur un plateau de jeu. */
export function drawGround(): { image: Picture; x: number; y: number } {
  const [left] = project(-BORDER, MAP.d + BORDER);
  const [right] = project(MAP.w + BORDER, -BORDER);
  const [, top] = project(-BORDER, -BORDER);
  const [, bottom] = project(MAP.w + BORDER, MAP.d + BORDER);
  const image = newPicture(right - left, bottom - top + EARTH);
  const { data, width, height } = image;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const [x, y] = unproject(px + left + 0.5, py + top + 0.5);
      const inside = x <= MAP.w + BORDER && y <= MAP.d + BORDER;
      let color = inside ? (x >= -BORDER && y >= -BORDER ? groundAt(x, y) : null) : earthAt(px + left, py + top);
      if (color === null) continue;
      // Ombre des bords : la lumière vient de la gauche.
      if (inside && isLow(x, y)) for (const s of [0.05, 0.1]) if (!isLow(x - s * 0.8, y + s)) color = blend(color, 0x181a42, 0.16);
      data.set([(color >> 16) & 255, (color >> 8) & 255, color & 255, 255], (py * width + px) * 4);
    }
  }
  return { image, x: left, y: top };
}

/** L'allée d'entrée continue jusqu'à la route. */
const walkable = (i: number, j: number) => isPath(i, j) || ((i === 18 || i === 19) && j >= MAP.d && j < 34) || (j === 34 && i >= 10 && i < 28);
const isLow = (x: number, y: number) => walkable(Math.floor(x), Math.floor(y));

function groundAt(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  if (y > ROAD.from - 0.35 && y < ROAD.to + 0.25) return roadAt(x, y);
  if (!walkable(i, j)) return grassAt(x, y, i, j);
  const [fx, fy] = [x - i, y - j];
  const edge = Math.min(walkable(i - 1, j) ? 1 : fx, walkable(i + 1, j) ? 1 : 1 - fx, walkable(i, j - 1) ? 1 : fy, walkable(i, j + 1) ? 1 : 1 - fy);
  // Bordure en pierre, joint par joint
  if (edge < 0.1) return edge > 0.085 ? 0xa58567 : ((x + y) * 3) % 1 < 0.06 || ((x - y + 99) * 3) % 1 < 0.06 ? 0xcab58f : 0xf7ecd2;
  // Frise de petits pavés le long des bords, puis pavage en chevrons
  if (edge < 0.24) {
    const [u, v] = [Math.floor(x * 8), Math.floor(y * 8)];
    return (x * 8) % 1 < 0.14 || (y * 8) % 1 < 0.14 ? 0xb47f62 : (u + v) % 2 ? 0xd98f6d : 0xe8b08c;
  }
  const row = Math.floor(y * 4);
  const s = x * 2 + (row % 2) * 0.5;
  const [fs, ft] = [((s % 1) + 1) % 1, ((y * 4) % 1 + 1) % 1];
  const tone = noise(Math.floor(s), row);
  let color = blend(0xeac7a2, tone > 0.5 ? 0xfbe6c8 : 0xcf9d79, Math.abs(tone - 0.5) * 0.9);
  if (fs < 0.06 || ft < 0.12) color = 0xcaa07e;
  else if (ft > 0.88) color = blend(color, 0xffffff, 0.25);
  // Usure au milieu, quelques feuilles et flaques
  const worn = smooth(x * 1.3, y * 1.3);
  if (worn > 0.62) color = blend(color, 0xfff3dc, (worn - 0.62) * 0.9);
  if (noise(Math.floor(x * 16), Math.floor(y * 16)) > 0.9975) color = 0x7fae4a;
  return color;
}

function grassAt(x: number, y: number, i: number, j: number): number {
  const grain = noise(Math.floor(x * 32), Math.floor(y * 32));
  const outside = i < 0 || j < 0 || i >= MAP.w || j >= MAP.d;
  const patch = smooth(x * 0.7 + 5, y * 0.7) * 0.6 + smooth(x * 2.3, y * 2.3 + 9) * 0.4;
  // Bandes de tonte dans le parc, herbe plus libre dehors
  const mown = !outside && Math.floor(x + 100) % 2 === 0;
  let color = outside ? 0x62a93c : mown ? 0x79c446 : 0x6cb83e;
  color = blend(color, patch > 0.5 ? 0xa6d855 : 0x3f8f38, Math.abs(patch - 0.5) * (outside ? 1.1 : 0.65));
  // Pied des bordures et des attractions : un peu plus sombre
  const [fx, fy] = [x - i, y - j];
  const solid = (a: number, b: number) => walkable(a, b) || lotAt(a, b) !== null;
  const near = Math.min(solid(i - 1, j) ? fx : 1, solid(i + 1, j) ? 1 - fx : 1, solid(i, j - 1) ? fy : 1, solid(i, j + 1) ? 1 - fy : 1);
  if (near < 0.16 && lotAt(i, j) === null) color = blend(color, 0x2d6e35, 0.45 * (1 - near / 0.16));
  if (grain > 0.9) return blend(color, 0xd6f07a, 0.45);
  if (grain < 0.12) return blend(color, 0x2c7030, 0.4);
  // Pâquerettes, trèfle
  const bloom = noise(Math.floor(x * 14) + 0.3, Math.floor(y * 14) + 0.7);
  if (bloom > 0.993 && patch > 0.45) return bloom > 0.9965 ? 0xfff8dc : 0xffd94f;
  return color;
}

function roadAt(x: number, y: number): number {
  const { from, to } = ROAD;
  if (y < from || y > to) return (x * 2) % 1 < 0.05 && (x * 2) % 1 > 0 ? 0x9b968c : Math.abs(y - (y < from ? from : to)) < 0.05 ? 0x86827c : 0xd6d0c2;
  const middle = (from + to) / 2 + 0.1;
  // Passage piéton devant l'entrée
  if (x > 17.9 && x < 20.1 && ((y - from) * 2.6) % 1 < 0.5) return 0xf2eee0;
  if (Math.abs(y - middle) < 0.035 && ((x + 50) * 0.8) % 1 < 0.55) return 0xf2eee0;
  // Places de stationnement le long du trottoir
  if (y < from + 0.85 && Math.abs(x - 18.5) > 5 && (((x + 50) / 2) % 1 < 0.025 || Math.abs(y - from - 0.83) < 0.02)) return 0xf2eee0;
  const grain = noise(Math.floor(x * 30), Math.floor(y * 30));
  const base = blend(0x6b6f7c, smooth(x * 1.5, y * 2) > 0.5 ? 0x7d808a : 0x5a5e6c, 0.5);
  return grain > 0.9 ? 0x868a94 : grain < 0.08 ? 0x545866 : base;
}

function earthAt(sx: number, sy: number): number | null {
  const [cx, cy] = project(MAP.w + BORDER, MAP.d + BORDER);
  // Bord du plateau au-dessus de ce pixel
  const edge = cy - (Math.abs(sx - cx) * TILE_H) / TILE_W;
  const [minX] = project(-BORDER, MAP.d + BORDER);
  const [maxX] = project(MAP.w + BORDER, -BORDER);
  const deep = sy - edge;
  if (deep < 0 || deep > EARTH - 3 + noise(Math.floor(sx / 5), 8) * 2 || sx < minX || sx > maxX) return null;
  const lit = sx < cx;
  const hang = 5 + noise(Math.floor(sx / 2), 3) * 6;
  if (deep < hang) return deep > hang - 1.5 ? (lit ? 0x3f7d2f : 0x2f6128) : lit ? 0x67ab3c : 0x4a8732;
  const wave = Math.sin(sx * 0.021) * 4 + Math.sin(sx * 0.07) * 1.6;
  const depth = deep + wave;
  const layer = depth < 18 ? 0x8a5a34 : depth < 32 ? 0xb27d4c : 0x93643c;
  const n = noise(Math.floor(sx / 3), Math.floor(deep / 2));
  const stone = noise(Math.floor(sx / 9), Math.floor(deep / 7)) > 0.93 && (sx % 9) > 1 && deep % 7 > 1.5;
  const color = stone ? 0xc9bba4 : blend(layer, n > 0.5 ? 0xe2b98a : 0x4a2c1a, Math.abs(n - 0.5) * 0.5);
  return lit ? color : blend(color, 0x23183a, 0.4);
}


