import type { ModelId } from "../core/catalog.ts";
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


export const paddle = oval(1.95, 2.05, 1.55, 1.5, 2);
export const small = oval(2.35, 2.05, 1.75, 1.25, 7);
export const LARGE = oval(3.55, 2.55, 2.75, 1.65, 3);
export const LAGOON = (x: number, y: number) => contains(LARGE, x, y);
export const SPORT = oval(3.5, 2.05, 3, 1.35, 20);
export const PLAY = oval(2.5, 2.5, 2.15, 2.15, 6);

export const STRAIGHT = curve([[1.5, 1.2, 2.75], [1.5, 1.7, 2.7], [1.5, 2.6, 2.05], [1.5, 3.5, 1.35], [1.5, 4.4, 0.6], [1.5, 5, 0.16], [1.5, 5.7, 0.02]]);
export const STRAIGHT_POOL = oval(1.5, 5.75, 0.95, 0.85, 6);
export const LANES = [0.9, 1.63, 2.36, 3.09].map((x) => curve([[x, 1.1, 2.3], [x, 1.7, 2.2], [x, 2.5, 1.5], [x, 3.1, 1.42], [x, 3.9, 0.7], [x, 4.4, 0.62], [x, 5.1, 0.12], [x, 5.8, 0.02]]));
export const RACE_POOL = oval(2, 5.85, 1.65, 0.75, 8);
export const HELIX = curve(
  [[2.1, 2.1, 3.3], ...Array.from({ length: 22 }, (_, i): Vec => {
    const angle = -1.2 + i * 0.58;
    return [2.3 + Math.cos(angle) * 1.35, 2.2 + Math.sin(angle) * 1.3, 3.15 - i * 0.133];
  }), [2.7, 3.6, 0.2], [3.3, 3.95, 0.04]],
  5,
);
export const TUBE_POOL = oval(3.6, 3.95, 1.05, 0.72, 4);
export const FALL = curve([[1.5, 1.35, 4.3], [1.5, 1.75, 4.22], [1.5, 2.05, 3.5], [1.5, 2.3, 2.2], [1.5, 2.65, 1], [1.5, 3.3, 0.26], [1.5, 4.3, 0.1], [1.5, 5.1, 0.03]]);
export const FALL_POOL = oval(1.5, 4.7, 0.75, 1.05, 6);
export const RIVER_OUT = oval(4, 3, 3.65, 2.65, 2.6);
export const RIVER_IN = oval(4, 3, 2.45, 1.5, 2.4);
export const RIVER = Array.from({ length: 61 }, (_, i): Vec => {
  const angle = Math.PI / 2 + (i / 60) * TAU;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [4 + 3.05 * Math.sign(c) * Math.abs(c) ** 0.8, 3 + 2.07 * Math.sign(s) * Math.abs(s) ** 0.8, -0.14];
});
export const inWaves = (x: number, y: number) => x > 0.75 && x < 6.3 && y > 0.75 && y < 4.4 + Math.sin(x * 1.7) * 0.12;
export const COASTER = curve([
  [1.2, 4.6, 0.35], [1.1, 3.4, 0.9], [1.1, 1.9, 2.2], [1.5, 0.95, 3.1], [2.6, 0.8, 3.35], [3.7, 0.85, 2.6], [4.7, 0.95, 1.1], [5.6, 1, 1],
  [6.6, 1.05, 2.1], [7.6, 1.4, 2.4], [8.05, 2.4, 2], [7.7, 3.3, 1.5], [6.7, 3.55, 1.25], [5.4, 3.3, 1.5], [4.3, 3.3, 1.3], [3.3, 3.8, 0.6], [3.4, 4.6, 0.12], [4.6, 4.85, 0.02], [6.4, 4.85, 0.02],
]);
export const COASTER_POOL = oval(5.4, 4.85, 2.5, 0.7, 6);
export const LOUNGERS: Flat[] = [0.35, 0.95, 1.95, 2.55].flatMap((x): Flat[] => [[x, 0.65], [x, 1.95]]);


/** Hauteur de chaque dessin, en cases, et ce que les visiteurs y font. */
export const PLAY_AREAS: Record<ModelId, { height: number; fun: Fun }> = {
  paddlingPool: { height: 1.4, fun: { kind: "swim", wade: true, area: (x, y) => contains(paddle, x, y) && Math.hypot(x - 1.9, y - 1.9) > 0.5 } },
  smallPool: { height: 1.4, fun: { kind: "swim", wade: false, area: (x, y) => contains(small, x, y) } },
  largePool: { height: 1.7, fun: { kind: "swim", wade: false, area: LAGOON } },
  sportsPool: { height: 1, fun: { kind: "swim", wade: false, area: (x, y) => contains(SPORT, x, y) } },
  jacuzzi: { height: 1.6, fun: { kind: "sit", lying: false, spots: [[0.55, 0.9, 0.14], [1.2, 0.75, 0.14], [0.85, 1.45, 0.14], [1.75, 1.85, 0.14], [2.4, 1.9, 0.14], [2, 2.45, 0.14], [1.35, 1.2, 0.14], [2.45, 2.35, 0.14]] } },
  playStructure: { height: 3.6, fun: { kind: "swim", wade: true, area: (x, y) => contains(PLAY, x, y) && (x > 3.85 || y > 3.7) } },
  straightSlide: { height: 4.6, fun: { kind: "ride", paths: [STRAIGHT], seconds: 2.6, visibleFrom: 0, ring: false } },
  racingSlide: { height: 4.2, fun: { kind: "ride", paths: LANES, seconds: 2.4, visibleFrom: 0, ring: false } },
  lazyRiver: { height: 2.8, fun: { kind: "ride", paths: [RIVER], seconds: 17, visibleFrom: 0, ring: true } },
  tubeSlide: { height: 5.2, fun: { kind: "ride", paths: [HELIX], seconds: 5, visibleFrom: 0.93, ring: true } },
  freeFall: { height: 6.2, fun: { kind: "ride", paths: [FALL], seconds: 1.5, visibleFrom: 0, ring: false } },
  wavePool: { height: 1.7, fun: { kind: "swim", wade: false, area: (x, y) => inWaves(x, y) && y > 1.2 } },
  waterCoaster: { height: 5, fun: { kind: "ride", paths: [COASTER], seconds: 7, visibleFrom: 0, ring: true } },
  deckchairs: { height: 1.5, fun: { kind: "sit", lying: true, spots: LOUNGERS.map(([x, y]): Vec => [x + 0.16, y + 0.25, 0.17]) } },
  toilets: { height: 1.7, fun: { kind: "inside" } },
  changingRooms: { height: 1.9, fun: { kind: "inside" } },
  snackBar: { height: 2.8, fun: { kind: "inside" } },
};
