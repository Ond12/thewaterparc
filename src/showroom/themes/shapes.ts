import { blend, noise, type Baker, type Flat, type Paint, type Vec } from "../../game/art/baker.ts";
import { posts, slide, splash } from "../../game/art/attractions.ts";
import { basin, oval, TAU, water, WHITE } from "../../game/art/furniture.ts";

/** Ce que les thèmes ont en commun : murs peints par endroit, toits, toboggan en spirale, lettres. */

/** Une couleur qui dépend de l'endroit, et qui peint toujours quelque chose. */
export type Shade = (x: number, y: number, z: number) => number;
export const wrap = (value: number, by: number): number => ((value % by) + by) % by;
/** `s` avance le long de la face, `v` monte. `side` : la face tournée vers la droite de l'écran. */
export type Face = (s: number, v: number, side: boolean) => number;

/** Une boîte dont chaque face visible se peint avec ses propres mesures. */
export function block(b: Baker, x: number, y: number, z: number, w: number, d: number, h: number, face: Face, top: Paint = WHITE): void {
  b.box(x, y, z, w, d, h, (px, py, pz) => (py > y + d - 1e-3 ? face(px - x, pz - z, false) : face(y + d - py, pz - z, true)), top);
}

/** Toit à quatre pans, creusé et relevé aux coins si `flare` n'est pas nul. */
export function hipRoof(b: Baker, cx: number, cy: number, z: number, low: Flat, high: Flat, h: number, paint: (s: number, up: number) => number, flare = 0, curve = 1): void {
  const [n, m] = [flare ? 10 : 1, flare || curve !== 1 ? 6 : 1];
  for (let side = 0; side < 4; side++) {
    const along = side % 2 === 0;
    const sign = side < 2 ? 1 : -1;
    const at = (u: number, v: number): Vec => {
      const [hw, hd] = [low[0] + (high[0] - low[0]) * v, low[1] + (high[1] - low[1]) * v];
      const up = z + h * v ** curve + flare * Math.abs(u) ** 3 * (1 - v) ** 2;
      return along ? [cx + u * hw, cy + sign * hd, up] : [cx + sign * hw, cy + u * hd, up];
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const [u, U, v, V] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n, j / m, (j + 1) / m];
        b.quad(at(u, v), at(U, v), at(U, V), at(u, V), (x, y, pz) => paint(along ? x - cx : y - cy, (pz - z) / h));
      }
  }
  if (high[0] > 0.02) b.floor(cx - high[0], cy - high[1], high[0] * 2, high[1] * 2, paint(0, 1), z + h);
}

/** Toit à deux pentes dont le pignon regarde l'allée. */
export function gable(b: Baker, x: number, y: number, z: number, w: number, d: number, h: number, paint: Paint, front: Paint, over = 0.08): void {
  const [X, Y, m, Z] = [x + w, y + d, x + w / 2, z + h];
  b.triangle([x, Y, z], [X, Y, z], [m, Y, Z], front);
  b.triangle([x, y, z], [X, y, z], [m, y, Z], front);
  const low = z - (over * h * 2) / w;
  for (const [a, lift] of [[x - over, 0], [X + over, 0]] as Flat[]) {
    b.quad([a, y - over, low + lift], [a, Y + over, low + lift], [m, Y + over, Z + 0.02], [m, y - over, Z + 0.02], paint);
    b.line([a, Y + over, low], [m, Y + over, Z + 0.02], 0x5a3a26, 1.6);
  }
}

/** Toboggan qui descend en spirale autour d'un point, puis file vers son bassin. */
export function spiral(b: Baker, cx: number, cy: number, r: number, top: number, turns: number, color: number, pool: { shallow: number; deep: number; rim: number; frieze: number }, t: number, post: number): void {
  const n = Math.round(turns * 30);
  const path: Vec[] = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n - 1) * turns * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, top + (0.42 - top) * (i / n)];
  });
  for (let i = 1; i <= 11; i++) path.push([cx + r, cy + (i / 11) * 2.1, 0.42 - 0.42 * Math.sin((i / 11) * (Math.PI / 2))]);
  posts(b, path, 9, post);
  slide(b, path, 0.27, color, t, 8);
  const shape = splashPool(cx, cy, r);
  basin(b, shape, oval(cx + r, cy + 2.55, 1.16, 0.86), water(shape, t, pool.shallow, pool.deep), pool.rim, pool.frieze);
  splash(b, cx + r, cy + 2.3, t, 0.4);
}
export const splashPool = (cx: number, cy: number, r: number): Flat[] => oval(cx + r, cy + 2.55, 1, 0.7);

/** Lettres de 3 points sur 5, pour les enseignes. */
const FONT: Record<string, string> = {
  A: "010101111101101", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100", I: "111010010010111", K: "101101110101101", N: "110101101101101",
  P: "110101110100100", R: "110101110101101", S: "011100010001110", T: "111010010010010", U: "101101101101111", É: "111100110100111",
};
/** La lettre couvre-t-elle ce point ? `u` et `v` vont de 0 à 1 sur toute l'enseigne. */
export function written(word: string, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
  const column = Math.floor(u * (word.length * 4 - 1));
  if (column % 4 === 3) return false;
  return FONT[word[Math.floor(column / 4)]!]![Math.floor((1 - v) * 4.999) * 3 + (column % 4)] === "1";
}

/** Fenêtre à petits bois, dans un mur : sa couleur à cet endroit, ou null à côté. */
export function window(s: number, v: number, left: number, low: number, w: number, h: number, frame: number, glass = 0x4f83a8): number | null {
  const [a, c] = [s - left, v - low];
  if (a < -0.035 || c < -0.035 || a > w + 0.035 || c > h + 0.035) return null;
  if (a < 0 || c < 0 || a > w || c > h || Math.abs(a - w / 2) < 0.016) return frame;
  return a / w + c / h > 0.9 && a / w + c / h < 1.2 ? 0xc4e6f2 : glass;
}

export const brick = (color: number, joint = 0xd9b9a0) => (s: number, v: number): number => {
  const row = Math.floor(v / 0.075);
  if (wrap(v, 0.075) < 0.013) return blend(color, joint, 0.55);
  const at = s + (row % 2) * 0.07;
  return wrap(at, 0.14) < 0.014 ? blend(color, joint, 0.45) : blend(color, noise(Math.floor(at / 0.14), row) > 0.5 ? 0xffffff : 0x201020, 0.08);
};

/** Une feuille, une brique ou une dalle : un sol en pavés décalés. */
export const cobbles = (color: number, joint: number, size = 0.2): Paint => (x, y) => {
  const row = Math.floor(y / size);
  const at = x + (row % 2) * size * 0.5;
  if (wrap(y, size) < size * 0.14 || wrap(at, size) < size * 0.14) return joint;
  const tone = noise(Math.floor(at / size), row);
  return blend(color, tone > 0.5 ? 0xffffff : joint, Math.abs(tone - 0.5) * 0.6);
};
