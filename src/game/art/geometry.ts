export type Vec = readonly [x: number, y: number, z: number];
export type Flat = readonly [x: number, y: number];

/** Taille d'une case à l'écran, et hauteur d'une case vue de côté. */
export const TILE_W = 64;
export const TILE_H = 32;
export const TILE_Z = 39;

export const project = (x: number, y: number, z = 0): Flat => [((x - y) * TILE_W) / 2, ((x + y) * TILE_H) / 2 - z * TILE_Z];
export const unproject = (sx: number, sy: number): Flat => [sx / TILE_W + sy / TILE_H, sy / TILE_H - sx / TILE_W];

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

/** Côté des cases qui se partagent une liste de côtés, en cases du parc. */
const NEARBY = 0.2;
type Sides = { all: Float64Array; near: Map<number, Float64Array> };
const known = new WeakMap<readonly Flat[], Sides>();
/** Distance au plus proche des côtés donnés. */
function nearest(list: Float64Array, x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i < list.length; i += 5) {
    const px = x - list[i]!;
    const py = y - list[i + 1]!;
    const dx = list[i + 2]!;
    const dy = list[i + 3]!;
    let t = (px * dx + py * dy) * list[i + 4]!;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - dx * t;
    const ey = py - dy * t;
    const far = ex * ex + ey * ey;
    if (far < best) best = far;
  }
  return Math.sqrt(best);
}
/** Distance au bord d'une forme. Appelé pour chaque pixel d'eau : on ne regarde que les côtés qui peuvent être les plus proches de cet endroit. */
export function edgeDistance(shape: readonly Flat[], x: number, y: number): number {
  let sides = known.get(shape);
  if (!sides) {
    const all = Float64Array.from(shape.flatMap((b, i) => {
      const a = shape.at(i - 1)!;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      return [a[0], a[1], dx, dy, 1 / (dx * dx + dy * dy || 1)];
    }));
    known.set(shape, (sides = { all, near: new Map() }));
  }
  const i = Math.floor(x / NEARBY);
  const j = Math.floor(y / NEARBY);
  const key = i * 4096 + j;
  let list = sides.near.get(key);
  if (!list) {
    const [cx, cy] = [(i + 0.5) * NEARBY, (j + 0.5) * NEARBY];
    const { all } = sides;
    const most = nearest(all, cx, cy) + NEARBY * 1.5;
    const kept: number[] = [];
    for (let k = 0; k < all.length; k += 5) {
      const side = all.subarray(k, k + 5);
      if (nearest(side, cx, cy) <= most) kept.push(...side);
    }
    sides.near.set(key, (list = Float64Array.from(kept)));
  }
  return nearest(list, x, y);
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
export function oval(cx: number, cy: number, rx: number, ry: number, square = 2, n = 48): Flat[] {
  return Array.from({ length: n }, (_, i): Flat => {
    const angle = (i / n) * 2 * Math.PI;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [cx + rx * Math.sign(c) * Math.abs(c) ** (2 / square), cy + ry * Math.sign(s) * Math.abs(s) ** (2 / square)];
  });
}

/** Hasard fixe : le même dessin à chaque fabrication. */
export function noise(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
/** Hasard doux, qui varie peu entre deux points voisins. */
export function smooth(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(noise(i, j), noise(i + 1, j), u), mix(noise(i, j + 1), noise(i + 1, j + 1), u), v);
}
