import { arched } from "../../game/art/annexes.ts";
import { blend, noise, type Baker, type Flat } from "../../game/art/baker.ts";
import { lit } from "../../game/art/extras.ts";
import { basin, flowers, foliage, water, WHITE, WOOD } from "../../game/art/furniture.ts";
import { block, cobbles, gable, hipRoof, type Shade, spiral, splashPool, wrap } from "./shapes.ts";
import type { Theme } from "./index.ts";

const [BEAM, SANDSTONE, ROOF] = [0x5a3826, 0xe3978a, 0xcf6440];
const GERANIUM = [0xd8263c, 0xe8485a, 0xf07a90];
const ashlar = (color: number) => (s: number, v: number): number => {
  const row = Math.floor(v / 0.18);
  const at = s + (row % 2) * 0.17;
  return wrap(v, 0.18) < 0.02 || wrap(at, 0.34) < 0.02 ? blend(color, 0x4a2430, 0.28) : blend(color, 0xffffff, noise(Math.floor(at / 0.34), row) * 0.16);
};
/** Tuiles en écaille, avec quelques rangs plus clairs. */
const scales = (color: number): Shade => (x, y, z) => {
  const row = Math.floor(z / 0.085);
  const along = wrap(y + x * 0.001 + (row % 2) * 0.06, 0.12);
  return wrap(z, 0.085) < 0.02 + Math.abs(along - 0.06) * 0.5 ? blend(color, 0x2a1420, 0.35) : blend(color, noise(Math.floor((y + (row % 2) * 0.06) / 0.12), row) > 0.65 ? 0xf0a060 : 0x50202a, 0.14);
};
/** Colombages : poteaux, traverses, croix, et une fenêtre par travée. */
function timbered(s: number, v: number, width: number, wall: number, floor: number): number {
  const bays = Math.max(2, Math.round(width / 0.5));
  const bay = width / bays;
  const [at, z] = [wrap(s, bay), wrap(v, floor)];
  if (s < 0.055 || s > width - 0.055 || Math.min(at, bay - at) < 0.03 || z < 0.05 || z > floor - 0.045) return BEAM;
  const u = at - bay / 2;
  if (z > 0.22 && z < floor - 0.1 && Math.abs(u) < 0.125) {
    if (Math.abs(u) > 0.1 || z < 0.245 || z > floor - 0.125) return WHITE;
    return Math.abs(u) < 0.012 || Math.abs(z - floor * 0.55) < 0.011 ? WHITE : 0x53748e;
  }
  if (z > 0.24 && z < floor - 0.1 && Math.abs(u) < 0.18) return wrap(z, 0.06) < 0.018 ? 0x24543c : 0x3a7a55;
  if (z < 0.22 && z > 0.19) return BEAM;
  // Croix sous la fenêtre
  if (z < 0.2 && Math.abs(Math.abs(u) / (bay / 2) - Math.abs((z - 0.125) / 0.07)) < 0.13) return BEAM;
  return wall;
}
function geraniums(b: Baker, x: number, y: number, z: number, w: number, side = false): void {
  b.box(x, y, z, side ? 0.1 : w, side ? w : 0.1, 0.07, 0x7a4a2c);
  const n = Math.round(w * 20);
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) / n) * w;
    b.ball(x + (side ? 0.07 : s), y + (side ? s : 0.07), z + 0.08 + (i % 3) * 0.02, 0.04, i % 4 === 3 ? 0x4c9c37 : GERANIUM[i % 3]!);
  }
}
/** Maison à pans de bois, pignon sur l'allée. */
function house(b: Baker, x: number, y: number, w: number, d: number, floors: number, wall: number): void {
  const [base, floor] = [0.72, 0.62];
  const stone = ashlar(0xd9b08c);
  block(b, x + 0.05, y, 0, w - 0.1, d - 0.08, base, (s, v, side) => {
    const at = s - (w - 0.1) / 2;
    if (!side && Math.abs(at) < 0.2 && v < 0.5 + Math.sqrt(Math.max(0, 0.04 - at * at)) * 0.6) return Math.abs(at) < 0.012 ? 0x3a2418 : wrap(s, 0.07) < 0.014 ? 0x5a3422 : 0x8a5230;
    if (!side && Math.abs(at) < 0.27 && v < 0.68 - Math.abs(at) * 0.3) return SANDSTONE;
    return stone(s, v);
  });
  const h = floors * floor;
  block(b, x, y, base, w, d, h, (s, v, side) => timbered(s, v, side ? d : w, wall, floor));
  const rise = w * 0.86;
  b.glow = 0.22;
  gable(b, x, y, base + h, w, d, rise, scales(ROOF), (px, _y, z) => {
    const [u, v] = [px - x - w / 2, z - base - h];
    if (v < 0.045 || Math.abs(v - rise * 0.5) < 0.025 || Math.abs(u) < 0.025) return Math.abs(u) < 0.1 && v > 0.14 && v < rise * 0.42 ? (Math.abs(u) < 0.014 ? WHITE : 0x53748e) : BEAM;
    if (Math.abs(u) < 0.1 && v > 0.14 && v < rise * 0.42) return Math.abs(u) > 0.08 ? WHITE : 0x53748e;
    return Math.abs(wrap(Math.abs(u) + v * 0.6, 0.3) - 0.15) < 0.025 ? BEAM : wall;
  });
  b.glow = 0;
  for (let i = 0; i < floors; i++) geraniums(b, x + 0.1, y + d, base + i * floor + 0.13, w - 0.2);
  b.box(x + w * 0.72, y + 0.3, base + h + rise * 0.3, 0.2, 0.2, rise * 0.68, 0xb9684a, 0x5a3422);
}
function stork(b: Baker, x: number, y: number, z: number): void {
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    b.line([x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, z + (i % 4) * 0.035], [x + Math.cos(a + 1.1) * 0.3, y + Math.sin(a + 1.1) * 0.3, z + ((i + 2) % 4) * 0.035], i % 3 ? 0x8a6238 : 0xb98d54, 1.5);
  }
  for (const dx of [-0.03, 0.05]) b.line([x + dx, y, z + 0.08], [x + dx, y, z + 0.38], 0xe0492e, 1.3);
  b.ball(x, y, z + 0.47, 0.13, (px) => (px < x - 0.07 ? 0x22242e : 0xffffff), 0.8, 1.5);
  b.line([x + 0.13, y, z + 0.5], [x + 0.2, y, z + 0.74], 0xffffff, 2.8);
  b.ball(x + 0.21, y, z + 0.77, 0.06, 0xffffff);
  b.line([x + 0.24, y, z + 0.77], [x + 0.46, y, z + 0.71], 0xe0492e, 1.7);
}
/** Bretzel découpé dans une plaque dorée. */
function pretzel(b: Baker, x: number, y: number, z: number, r: number): void {
  const at = (s: number): Flat => {
    const a = s * 2 * Math.PI;
    return [x + Math.sin(a) * r * (1.05 + 0.25 * Math.cos(2 * a)) * (1 - 0.35 * Math.cos(a)) , z + (Math.cos(a) * 0.72 + Math.abs(Math.sin(a)) * 0.35 - 0.1) * -r];
  };
  for (let i = 0; i < 30; i++) b.line([at(i / 30)[0], y, at(i / 30)[1]], [at((i + 1) / 30)[0], y, at((i + 1) / 30)[1]], 0xc9782e, 3.4);
  for (const side of [-1, 1]) b.line([x + side * r * 0.12, y + 0.02, z + r * 0.38], [x - side * r * 0.62, y + 0.02, z - r * 0.5], 0xdb8f3e, 3);
}
function barrel(b: Baker, x: number, y: number): void {
  for (const [z, r, R, h] of [[0, 0.16, 0.2, 0.17], [0.17, 0.2, 0.16, 0.17]] as const)
    b.cone(x, y, z, r, R, h, (px, py, pz) => (Math.abs(pz - 0.08) < 0.018 || Math.abs(pz - 0.26) < 0.018 ? 0x4a4650 : wrap(Math.atan2(py - y, px - x) * 3, 1) < 0.1 ? 0x6b4126 : 0xa86a3c), 0xc08a54);
}

const CANAL: Flat[] = [[0.9, 8], [5.1, 8], [5.1, 10.4], [0.9, 10.4]];
const QUAY: Flat[] = [[0.68, 7.78], [5.32, 7.78], [5.32, 10.62], [0.68, 10.62]];

export const alsace: Theme = {
  id: "alsace",
  name: "Alsace",
  text: "Un village à colombages : façades de couleur, grès rose et géraniums partout.",
  changes: {
    Entrée: "porche de bois à tuiles plates, enseigne en fer",
    "Tour à toboggan": "tour de garde en grès rose, nid de cigogne",
    Bassin: "canal bordé de quais fleuris, petit pont de bois",
    Vestiaires: "rangée de maisons à colombages",
    Snack: "winstub, bretzel doré et tonneaux",
    Plantes: "géraniums aux fenêtres, rangs de vigne, tilleuls",
  },
  path: cobbles(0xcdb9a2, 0x9a8672, 0.24),
  grass: 0x74b548,
  pools: [CANAL, splashPool(3.2, 3.2, 1.62)],
  draw(b, t) {
    const [x, y] = [3.2, 3.2];
    const stone = ashlar(SANDSTONE);
    block(b, x - 0.78, y - 0.78, 0, 1.56, 1.56, 2.72, (s, v, side) => {
      const u = s - 0.78;
      if (!side && Math.abs(u) < 0.26 && v < 0.6 + Math.sqrt(Math.max(0, 0.0676 - u * u))) return wrap(s, 0.1) < 0.018 ? 0x3a2418 : 0x7a4a2c;
      if (Math.abs(u) < 0.06 && (wrap(v, 0.95) > 0.2 && wrap(v, 0.95) < 0.5) && v > 0.95) return 0x3c2a34;
      return s < 0.16 || s > 1.4 ? blend(stone(s, v), 0xf6d9c0, 0.35) : stone(s, v);
    });
    b.box(x - 0.88, y - 0.88, 2.68, 1.76, 1.76, 0.1, BEAM, WOOD);
    block(b, x - 0.84, y - 0.84, 2.78, 1.68, 1.68, 0.78, (s, v) => timbered(s, v, 1.68, 0xf6e7c6, 0.78));
    geraniums(b, x - 0.7, y + 0.84, 2.93, 1.4);
    geraniums(b, x + 0.84, y - 0.7, 2.93, 1.4, true);
    // Tuiles vernissées en losanges
    hipRoof(b, x, y, 3.54, [1, 1], [0.24, 0.24], 1.35, (s, up) => {
      const [u, v] = [wrap(s, 0.44) - 0.22, wrap(up * 1.35, 0.44) - 0.22];
      const diamond = Math.abs(u) + Math.abs(v);
      const color = diamond < 0.07 ? 0xf0c04a : diamond < 0.15 ? 0x3f7a4c : diamond < 0.2 ? 0xe0a63c : ROOF;
      return wrap(up * 1.35, 0.088) < 0.02 ? blend(color, 0x2a1420, 0.35) : color;
    }, 0, 1.25);
    stork(b, x, y, 4.92);
    b.box(3.05, 4, 2.72, 0.3, 0.7, 0.07, BEAM, WOOD);
    spiral(b, x, y, 1.62, 2.75, 1.75, 0x3f9a5c, { shallow: 0x74d8dc, deep: 0x2b92b4, rim: 0xe3bda6, frieze: SANDSTONE }, t, BEAM);

    // Vestiaires
    house(b, 7.1, 1, 1.2, 1.7, 2, 0xf0c65a);
    house(b, 8.36, 1, 1.28, 1.7, 2, 0x7fb0cc);
    house(b, 9.7, 1, 1.2, 1.7, 1, 0xe08a72);
    house(b, 10.96, 1, 1.24, 1.7, 2, 0xa9c987);

    // Winstub
    house(b, 10.1, 4.75, 1.9, 1.55, 1, 0xfaf0d8);
    b.line([10.02, 6.3, 1.22], [9.45, 6.5, 1.22], 0x2b2a35, 1.8);
    b.line([9.55, 6.46, 1.22], [9.55, 6.46, 1.1], 0x2b2a35, 1);
    pretzel(b, 9.55, 6.46, 0.9, 0.2);
    barrel(b, 12.3, 6.1);
    barrel(b, 12.3, 6.55);
    for (const [tx, ty] of [[9.2, 7.5], [10.9, 7.55]] as Flat[]) {
      b.box(tx, ty, 0.28, 1, 0.36, 0.05, 0xc98e54, (px, py) => ((Math.floor(px / 0.09) + Math.floor(py / 0.09)) % 2 ? 0xd8404a : 0xfaf3e2));
      for (const dx of [0.1, 0.82]) b.box(tx + dx, ty + 0.05, 0, 0.07, 0.26, 0.28, BEAM);
      for (const dy of [-0.26, 0.48]) b.box(tx + 0.02, ty + dy, 0.13, 0.96, 0.15, 0.05, 0xb27443);
      b.cone(tx + 0.3, ty + 0.18, 0.33, 0.035, 0.05, 0.1, 0xdff0d0);
      b.cone(tx + 0.7, ty + 0.2, 0.33, 0.07, 0.07, 0.04, 0xd99a4a);
    }

    // Canal
    basin(b, CANAL, QUAY, water(CANAL, t, 0x6fcfcc, 0x2a8aa6, false), 0xe3bda6, SANDSTONE);
    arched(b, 0.7, 5.3, 8.95, 0.62, BEAM);
    for (let i = 0; i < 4; i++) {
      geraniums(b, 1 + i * 1.1, 10.64, 0.06, 0.8);
      geraniums(b, 1 + i * 1.1, 7.64, 0.06, 0.8);
    }

    // Entrée
    for (const px of [6.05, 8.25]) {
      b.box(px - 0.16, 10.74, 0, 0.32, 0.52, 0.3, (ax, ay, z) => ashlar(SANDSTONE)(ax + ay, z), 0xe3a898);
      for (const py of [10.84, 11.16]) b.box(px - 0.07, py - 0.07, 0.3, 0.14, 0.14, 1.35, BEAM);
      const into = px < 7 ? 1 : -1;
      b.line([px, 11.18, 1.15], [px + into * 0.42, 11.18, 1.62], BEAM, 3.4);
      geraniums(b, px - 0.3, 11.27, 0.32, 0.6);
    }
    b.box(5.75, 10.76, 1.62, 2.8, 0.48, 0.14, BEAM);
    b.roof(5.6, 10.5, 1.76, 3.1, 1, 0.72, (px, py, z) => scales(ROOF)(py, px, z), (_x, py) => (Math.abs(py - 11) < 0.03 ? BEAM : 0xf6e7c6));
    b.line([7.15, 11.25, 1.62], [7.15, 11.25, 1.48], 0x2b2a35, 1);
    b.box(6.7, 11.2, 1.1, 0.9, 0.05, 0.38, (px, _y, z) => {
      const [u, v] = [px - 7.15, z - 1.29];
      if (Math.abs(u) > 0.41 || Math.abs(v) > 0.155) return 0xe0a63c;
      // Un cœur, comme ceux découpés dans les volets
      const [a, c] = [u * 7, v * 7 - 0.1];
      return (a * a + c * c - 0.55) ** 3 - a * a * c ** 3 < 0 ? 0xf3ead4 : 0xa3303a;
    });

    // Vigne
    for (let row = 0; row < 4; row++) {
      const ry = 9.35 + row * 0.62;
      b.floor(9.1, ry - 0.14, 3.8, 0.28, (px, py) => (noise(Math.floor(px * 14), Math.floor(py * 14)) > 0.5 ? 0x8a5f3c : 0x7a5233), 0.01);
      for (let i = 0; i < 7; i++) {
        const px = 9.2 + i * 0.6;
        b.line([px, ry, 0], [px, ry, 0.62], 0x9a7348, 1.5);
        if (i === 6) continue;
        foliage(b, px + 0.3, ry, 0.4, 0.22, i % 2 ? 0x6fae3a : 0x86bd44, i + row, 0.9);
        for (const dx of [0.14, 0.42]) b.ball(px + dx, ry + 0.2, 0.3, 0.05, 0x6a3f8a, 1.4);
      }
      b.line([9.2, ry, 0.52], [12.8, ry, 0.52], 0xb0a694, 0.8);
    }

    for (const [px, py, s] of [[0.8, 1, 1], [0.8, 4.2, 2], [2.1, 5.9, 8], [5.9, 1.3, 3], [13.1, 2, 4], [13.2, 5.6, 5], [13.25, 8.3, 6], [0.5, 11.4, 7]] as const) {
      b.line([px, py, 0], [px, py, 0.75], 0x6b4a34, 3.6);
      foliage(b, px, py, 1.15, s === 7 ? 0.34 : 0.5, s % 2 ? 0x5aa03c : 0x77b53e, s, 1);
    }
    for (const [px, py] of [[5.85, 6.6], [8.6, 4.9], [5.85, 9.3], [8.6, 9]] as Flat[]) {
      b.line([px, py, 0], [px, py, 1.1], 0x2b2a35, 2);
      b.cone(px, py, 0, 0.09, 0.04, 0.12, 0x2b2a35);
      lit(b, 0.75, () => b.box(px - 0.07, py - 0.07, 1.1, 0.14, 0.14, 0.17, 0xffe6a0));
      b.cone(px, py, 1.27, 0.13, 0.02, 0.1, 0x2b2a35, null);
      geraniums(b, px - 0.18, py + 0.02, 0.72, 0.36);
    }
    flowers(b, 2.2, 6.9, 0, 0.35, GERANIUM, 2);
  },
};
