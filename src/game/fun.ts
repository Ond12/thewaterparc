import type { ModelId } from "../core/catalog.ts";
import { reached, stageLevelOf } from "./tiers.ts";
import { contains, curve, oval, type Flat, type Vec } from "./art/geometry.ts";

const TAU = 2 * Math.PI;

/** Ce que font les visiteurs une fois entrés. Tout est en cases, à partir du coin de l'emplacement. */
export type Fun =
  /** Ils nagent, ou marchent dans l'eau peu profonde. */
  | { kind: "swim"; area: (x: number, y: number) => boolean; wade: boolean }
  /** Ils glissent le long d'un des chemins. Dans un tube, on ne les voit pas avant `visibleFrom`. */
  | { kind: "ride"; paths: Vec[][]; seconds: number; visibleFrom: number; ring: boolean }
  /** Ils s'installent à des places fixes. */
  | { kind: "sit"; spots: Vec[]; lying: boolean }
  /** Ils entrent dans un bâtiment. */
  | { kind: "inside" };


/** Un dessin par étape de niveau : on ne le calcule qu'une fois. */
function perLevel<T>(make: (level: number) => T): (level: number) => T {
  const known = new Map<number, T>();
  return (level) => {
    const at = stageLevelOf(level);
    if (!known.has(at)) known.set(at, make(at));
    return known.get(at)!;
  };
}
/** Remonte le départ d'un toboggan de `top` à `h` et le recule de `shift`, sans toucher à ce qui est après `foot`. */
const raise = (points: readonly Vec[], foot: Flat, top: Flat, h: number, shift: number): Vec[] =>
  points.map(([x, y, z]) => (y >= foot[0] ? [x, y, z] : [x, y - shift * Math.min(1, (foot[0] - y) / (foot[0] - top[0])), foot[1] + ((z - foot[1]) * (h - foot[1])) / (top[1] - foot[1])]));

export const paddleOf = perLevel((level) => (level >= 10 ? oval(2.35, 1.55, 2.1, 2.05, 2.3) : oval(1.95, 2.05, 1.55, 1.5, 2)));
export const mushroomsOf = (level: number): Vec[] => (level >= 12 ? [[1.35, 2.05, 1], [3.1, 0.75, 1.3]] : [[1.9, 1.9, 1]]);
export const small = oval(2.35, 2.05, 1.75, 1.25, 7);
export const LARGE = oval(3.55, 2.55, 2.75, 1.65, 3);
export const LAGOON = (x: number, y: number) => contains(LARGE, x, y);
export const SPORT = oval(3.5, 2.05, 3, 1.35, 20);
export const playOf = perLevel((level) => (level >= 10 ? oval(1.98, 1.98, 2.68, 2.68, 6) : oval(2.5, 2.5, 2.15, 2.15, 6)));

/** Hauteur et recul de la tour de chaque toboggan. */
export const straightTower = (level: number): Flat => ([[2.7, 0], [3.5, 0.35], [4.3, 0.7], [5.1, 0.95]] as Flat[])[reached(level, 10, 14, 18)]!;
export const straightOf = perLevel((level) => {
  const [h, shift] = straightTower(level);
  return curve(raise([[1.5, 1.2, 2.75], [1.5, 1.7, 2.7], [1.5, 2.6, 2.05], [1.5, 3.1, level >= 10 ? 1.72 : 1.7], [1.5, 3.5, level >= 10 ? 1.55 : 1.35], [1.5, 4.4, 0.6], [1.5, 5, 0.16], [1.5, 5.7, 0.02]], [4.4, 0.6], [1.7, 2.7], h, shift));
});
export const STRAIGHT_POOL = oval(1.5, 5.75, 0.95, 0.85, 6);
export const raceTower = (level: number): Flat => ([[2.2, 0], [2.9, 0.3], [3.6, 0.6], [4.4, 0.85]] as Flat[])[reached(level, 10, 14, 18)]!;
export const lanesOf = perLevel((level) => {
  const [h, shift] = raceTower(level);
  const lanes = [0.9, 1.63, 2.36, 3.09, ...(level >= 14 ? [3.82] : [])];
  return lanes.map((x) => curve(raise([[x, 1.1, 2.3], [x, 1.7, 2.2], [x, 2.5, 1.5], [x, 3.1, 1.42], [x, 3.9, 0.7], [x, 4.4, 0.62], [x, 5.1, 0.12], [x, 5.8, 0.02]], [4.4, 0.62], [1.7, 2.2], h, shift)));
});
export const racePoolOf = perLevel((level) => (level >= 14 ? oval(2.36, 5.85, 2.02, 0.75, 8) : oval(2, 5.85, 1.65, 0.75, 8)));
/** Le tube fait un tour de plus à chaque palier. Tout part du bas, qui ne bouge pas. */
const TUBE_RINGS = [22, 30, 37, 44];
export const tubeTower = (level: number): number => 0.27 + TUBE_RINGS[reached(level, 10, 14, 18)]! * 0.133;
export const helixOf = perLevel((level) => {
  const n = TUBE_RINGS[reached(level, 10, 14, 18)]!;
  return curve(
    [[2.1, 2.1, 0.357 + n * 0.133], ...Array.from({ length: n }, (_, i): Vec => {
      const left = n - 1 - i;
      const angle = 10.98 - left * 0.58;
      return [2.3 + Math.cos(angle) * 1.35, 2.2 + Math.sin(angle) * 1.3, 0.357 + left * 0.133];
    }), [2.7, 3.6, 0.2], [3.3, 3.95, 0.04]],
    5,
  );
});
export const TUBE_POOL = oval(3.6, 3.95, 1.05, 0.72, 4);
export const fallTower = (level: number): Flat => ([[4.25, 0], [5.2, 0.5], [6.2, 0.95], [7.2, 1.35]] as Flat[])[reached(level, 10, 14, 18)]!;
export const fallsOf = perLevel((level) => {
  const [h, shift] = fallTower(level);
  return [1.5, ...(level >= 16 ? [2.75] : [])].map((x) => curve(raise([[x, 1.35, 4.3], [x, 1.75, 4.22], [x, 2.05, 3.5], [x, 2.3, 2.2], [x, 2.65, 1], [x, 3.3, 0.26], [x, 4.3, 0.1], [x, 5.1, 0.03]], [3.3, 0.26], [1.75, 4.22], h - 0.03, shift)));
});
export const fallPoolOf = perLevel((level) => (level >= 16 ? oval(2.12, 4.7, 1.38, 1.05, 6) : oval(1.5, 4.7, 0.75, 1.05, 6)));

/** La rivière lente : une ligne d'eau fermée, avec ses deux rives. */
type River = { out: Flat[]; inner: Flat[]; path: Vec[] };
export const riverOf = perLevel((level): River => {
  if (level < 10) {
    return {
      out: oval(4, 3, 3.65, 2.65, 2.6),
      inner: oval(4, 3, 2.45, 1.5, 2.4),
      path: Array.from({ length: 61 }, (_, i): Vec => {
        const angle = Math.PI / 2 + (i / 60) * TAU;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        return [4 + 3.05 * Math.sign(c) * Math.abs(c) ** 0.8, 3 + 2.07 * Math.sign(s) * Math.abs(s) ** 0.8, -0.14];
      }),
    };
  }
  // Des méandres, jusqu'au bord de la pelouse.
  const bends: Flat[] = [[3.5, 4.5], [2.4, 5.3], [0.9, 5.3], [-0.25, 4.6], [0.1, 3.5], [1.05, 2.9], [0.2, 2.1], [-0.3, 1.2], [0.6, 0.65], [2.1, 0.7], [3.1, 1.5], [4.2, 1.55], [5.1, 0.7], [6.5, 0.65], [7.35, 1.3], [7.2, 2.3], [6.45, 3], [7.25, 3.8], [7.3, 4.85], [6.3, 5.35], [4.8, 5.3]];
  const loop = [bends.at(-1)!, ...bends, bends[0]!, bends[1]!].map(([x, y]): Vec => [x, y, -0.14]);
  const steps = 6;
  const path = curve(loop, steps).slice(steps, steps * (bends.length + 1) + 1);
  const bank = (side: number): Flat[] =>
    path.slice(0, -1).map(([x, y], i, all) => {
      const [a, c] = [all[(i + all.length - 1) % all.length]!, all[(i + 1) % all.length]!];
      const length = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      return [x + ((c[1] - a[1]) / length) * side, y - ((c[0] - a[0]) / length) * side];
    });
  const [one, two] = [bank(0.5), bank(-0.5)];
  const reach = (shape: readonly Flat[]) => Math.max(...shape.map(([x]) => x));
  return reach(one) > reach(two) ? { out: one, inner: two, path } : { out: two, inner: one, path };
});

/** La mer : étroite près du mur, puis de plus en plus large jusqu'à une plage arrondie. */
const sea = (level: number, y: number): Flat => {
  const open = Math.min(1, Math.max(0, (y - 0.7) / 2.6)) ** 0.8;
  // Les deux rives ondulent, chacune à sa façon : criques et avancées de sable.
  const left = Math.sin(y * 2.6 + 0.6) * 0.3 * open;
  const right = Math.sin(y * 2.2 + 2.2) * 0.34 * open;
  return level >= 10 ? [0.75 - 1.1 * open + left, 5.7 + 0.72 * open + right] : [1.5 - 0.9 * open + left, 5.4 + 0.95 * open + right];
};
export const shoreAt = (level: number, x: number): number => {
  const [left, right] = sea(level, 3.2);
  const across = Math.min(1, Math.abs((2 * x - left - right) / (right - left)));
  return 4.8 - 1.9 * across ** 2.4 + Math.sin(x * 1.9) * 0.14;
};
export const seaEdge = sea;
/** Positif dans l'eau, d'autant plus qu'on est loin du bord. */
export const seaDepth = (level: number, x: number, y: number): number => {
  const [left, right] = sea(level, y);
  return Math.min(y - 0.75, x - left, right - x, shoreAt(level, x) - y);
};

const COASTERS: Vec[][] = [
  [
    [1.2, 4.6, 0.35], [1.1, 3.4, 0.9], [1.1, 1.9, 2.2], [1.5, 0.95, 3.1], [2.6, 0.8, 3.35], [3.7, 0.85, 2.6], [4.7, 0.95, 1.1], [5.6, 1, 1],
    [6.6, 1.05, 2.1], [7.6, 1.4, 2.4], [8.05, 2.4, 2], [7.7, 3.3, 1.5], [6.7, 3.55, 1.25], [5.4, 3.3, 1.5], [4.3, 3.3, 1.3], [3.3, 3.8, 0.6], [3.4, 4.6, 0.12], [4.6, 4.85, 0.02], [6.4, 4.85, 0.02],
  ],
  // Plus haut
  [
    [1.2, 4.6, 0.35], [1.1, 3.4, 1.3], [1.1, 1.9, 3.1], [1.5, 0.75, 4.35], [2.6, 0.5, 4.65], [3.7, 0.6, 3.5], [4.7, 0.8, 1.5], [5.6, 0.9, 1.35],
    [6.6, 0.95, 2.9], [7.6, 1.3, 3.3], [8.15, 2.4, 2.6], [7.7, 3.3, 1.9], [6.7, 3.55, 1.45], [5.4, 3.3, 1.7], [4.3, 3.3, 1.4], [3.3, 3.8, 0.6], [3.4, 4.6, 0.12], [4.6, 4.85, 0.02], [6.4, 4.85, 0.02],
  ],
];
/** Plus long, avec deux virages de plus au milieu. `h` : hauteur de la grande montée. */
const longCoaster = (h: number): Vec[] => [
  [1.2, 4.6, 0.35], [1.1, 3.4, h * 0.27], [1.05, 1.6, h * 0.62], [1.1, -0.2, h * 0.92], [2, -1.2, h], [3.3, -1.25, h * 0.86], [4.4, -1.2, h * 0.45], [5.4, -1.15, h * 0.36],
  [6.6, -1.2, h * 0.58], [7.9, -1.15, h * 0.62], [9.1, -0.7, h * 0.54], [9.35, 0.3, h * 0.46], [8.5, 0.95, 2.35], [7.1, 0.75, 2.05], [5.7, 0.55, 2.3], [4.4, 0.75, 2.1], [3.6, 1.45, 1.85], [4.2, 2.2, 1.7],
  [5.6, 2.15, 1.85], [7.2, 1.95, 1.95], [8.7, 2.05, 1.75], [9.35, 2.85, 1.45], [8.5, 3.55, 1.2], [6.9, 3.5, 1.3], [5.4, 3.3, 1.5], [4.3, 3.3, 1.25], [3.3, 3.8, 0.6], [3.4, 4.6, 0.12], [4.6, 4.85, 0.02], [6.4, 4.85, 0.02],
];
export const coasterOf = perLevel((level) => curve([COASTERS[0]!, COASTERS[1]!, longCoaster(5.4), longCoaster(6.8)][reached(level, 10, 14, 18)]!));
export const COASTER_POOL = oval(5.4, 4.85, 2.5, 0.7, 6);

export const loungersOf = perLevel((level): Flat[] => [0.35, 0.95, 1.95, 2.55, ...(level >= 10 ? [4.15, 4.75] : [])].flatMap((x): Flat[] => [[x, 0.65], [x, 1.95]]));
/** Bains à remous : centre et rayon de chaque cuve. */
export const tubsOf = (level: number): Vec[] => [[0.95, 1, 0.8], [2.05, 2.1, 0.8], ...(level >= 10 ? [[2.75, -0.45, 0.8] as Vec] : []), ...(level >= 14 ? [[0.95, -0.95, 0.8] as Vec] : [])];

/** Hauteur de chaque dessin, en cases, et ce que les visiteurs y font. */
export type PlayArea = { height: number; fun: Fun };
const inside = (height: number): PlayArea => ({ height, fun: { kind: "inside" } });
const swim = (height: number, area: (x: number, y: number) => boolean, wade = false): PlayArea => ({ height, fun: { kind: "swim", wade, area } });
const ride = (height: number, paths: Vec[][], seconds: number, ring = false, visibleFrom = 0): PlayArea => ({ height, fun: { kind: "ride", paths, seconds, visibleFrom, ring } });

const AREAS: Record<ModelId, (level: number) => PlayArea> = {
  paddlingPool: (level) => swim(level >= 12 ? 2.4 : 1.8, (x, y) => contains(paddleOf(level), x, y) && mushroomsOf(level).every(([mx, my, size]) => Math.hypot(x - mx, y - my) > 0.5 * size), true),
  smallPool: () => swim(2.4, (x, y) => contains(small, x, y)),
  largePool: () => swim(2.6, LAGOON),
  sportsPool: () => swim(3, (x, y) => contains(SPORT, x, y)),
  jacuzzi: (level) => ({ height: 2.6, fun: { kind: "sit", lying: false, spots: tubsOf(level).flatMap(([x, y]): Vec[] => [[x - 0.4, y - 0.1, 0.14], [x + 0.25, y - 0.25, 0.14], [x - 0.1, y + 0.45, 0.14], [x + 0.4, y + 0.2, 0.14]]) } }),
  playStructure: (level) => swim(5.4, (x, y) => contains(playOf(level), x, y) && (x > 3.85 || y > 3.7), true),
  straightSlide: (level) => ride(straightTower(level)[0] + 2, [straightOf(level)], 2.6 + 0.35 * reached(level, 10, 14, 18)),
  racingSlide: (level) => ride(raceTower(level)[0] + 2, lanesOf(level), 2.4 + 0.35 * reached(level, 10, 14, 18)),
  lazyRiver: (level) => ride(3.4, [riverOf(level).path], level >= 10 ? 26 : 17, true),
  tubeSlide: (level) => ride(tubeTower(level) + 2, [helixOf(level)], 5 + 1.6 * reached(level, 10, 14, 18), true, 0.93),
  freeFall: (level) => ride(fallTower(level)[0] + 2, fallsOf(level), 1.5 + 0.2 * reached(level, 10, 14, 18)),
  wavePool: (level) => swim(3.6, (x, y) => seaDepth(level, x, y) > 0.05 && y > 1.2),
  waterCoaster: (level) => ride([5, 6, 6.8, 8.2][reached(level, 10, 14, 18)]!, [coasterOf(level)], 7 + 2 * reached(level, 14, 18), true),
  deckchairs: (level) => ({ height: 2.4, fun: { kind: "sit", lying: true, spots: loungersOf(level).map(([x, y]): Vec => [x + 0.16, y + 0.25, 0.17]) } }),
  toilets: () => inside(4),
  changingRooms: () => inside(4),
  snackBar: () => inside(5.4),
};
const areas = Object.fromEntries(Object.entries(AREAS).map(([model, make]) => [model, perLevel(make)])) as typeof AREAS;
/** Le bâtiment à ce niveau : sa hauteur, en cases, et ce que les visiteurs y font. */
export const playAreaOf = (model: ModelId, level: number): PlayArea => areas[model](level);
