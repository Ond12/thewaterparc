import { ATTRACTIONS, SERVICES, type ModelId } from "../core/catalog.ts";
import type { Flat } from "./art/geometry.ts";

/** Plan du parc, en cases. x descend vers la droite de l'écran, y vers la gauche. L'entrée est en bas, le relief au fond. */
export const MAP = { w: 33, d: 33 } as const;

/** Un emplacement. Sa porte donne toujours sur l'allée qui longe son côté avant. */
export type Lot = { x: number; y: number; w: number; d: number };

export const LOTS: Record<ModelId, Lot> = {
  waterCoaster: { x: 2, y: 3, w: 9, d: 6 },
  freeFall: { x: 12, y: 3, w: 3, d: 6 },
  straightSlide: { x: 16, y: 2, w: 3, d: 7 },
  racingSlide: { x: 20, y: 2, w: 4, d: 7 },
  tubeSlide: { x: 25, y: 4, w: 5, d: 5 },
  wavePool: { x: 2, y: 11, w: 7, d: 6 },
  lazyRiver: { x: 10, y: 11, w: 8, d: 6 },
  playStructure: { x: 21, y: 12, w: 5, d: 5 },
  jacuzzi: { x: 27, y: 14, w: 3, d: 3 },
  largePool: { x: 2, y: 19, w: 7, d: 5 },
  sportsPool: { x: 10, y: 20, w: 7, d: 4 },
  smallPool: { x: 21, y: 20, w: 5, d: 4 },
  paddlingPool: { x: 27, y: 20, w: 4, d: 4 },
  deckchairs: { x: 3, y: 26, w: 4, d: 3 },
  snackBar: { x: 10, y: 26, w: 3, d: 3 },
  toilets: { x: 14, y: 26, w: 3, d: 3 },
  changingRooms: { x: 21, y: 26, w: 5, d: 3 },
};
/** Pelouse réservée autour d'un emplacement, en cases : le bâtiment s'y étend en montant de niveau. */
export type Growth = { left: number; right: number; back: number };
const lawn = (left: number, right: number, back: number): Growth => ({ left, right, back });
export const GROWTH: Record<ModelId, Growth> = {
  waterCoaster: lawn(0, 1, 2),
  freeFall: lawn(0, 1, 2),
  straightSlide: lawn(0, 1, 1),
  racingSlide: lawn(0, 1, 1),
  tubeSlide: lawn(0, 1, 2),
  wavePool: lawn(1, 0, 0),
  lazyRiver: lawn(1, 0, 0),
  playStructure: lawn(1, 0, 1),
  jacuzzi: lawn(0, 1, 2),
  largePool: lawn(1, 0, 0),
  sportsPool: lawn(0, 1, 1),
  smallPool: lawn(1, 0, 1),
  paddlingPool: lawn(0, 1, 1),
  deckchairs: lawn(0, 2, 0),
  snackBar: lawn(0, 1, 0),
  toilets: lawn(0, 1, 0),
  changingRooms: lawn(1, 0, 0),
};
/** L'emplacement et sa pelouse. */
export function groundOf(model: ModelId): Lot {
  const { x, y, w, d } = LOTS[model];
  const { left, right, back } = GROWTH[model];
  return { x: x - left, y: y - back, w: w + left + right, d: d + back };
}
export const PLACES = [...ATTRACTIONS, ...SERVICES] as ModelId[];

const PATHS: Lot[] = [
  ...[9, 17, 24, 29].map((y) => ({ x: 2, y, w: 29, d: 2 })),
  { x: 18, y: 9, w: 2, d: 24 },
  { x: 9, y: 9, w: 1, d: 22 },
  { x: 26, y: 9, w: 1, d: 22 },
];

/** Là où les visiteurs entrent et sortent. */
export const GATE = { x: 18, y: 32 } as const;

const within = ({ x, y, w, d }: Lot, px: number, py: number) => px >= x && px < x + w && py >= y && py < y + d;
export const isPath = (x: number, y: number): boolean =>
  PATHS.some((path) => within(path, x, y)) && !PLACES.some((model) => within(groundOf(model), x, y));
export const lotAt = (x: number, y: number): ModelId | null => PLACES.find((model) => within(groundOf(model), x, y)) ?? null;

/** Case d'allée devant la porte. */
export const doorOf = (model: ModelId): { x: number; y: number } => {
  const { x, y, w, d } = LOTS[model];
  return { x: x + Math.floor(w / 2), y: y + d };
};

/** Place dans la file, à partir de la porte, le long de l'emplacement. */
export function queueSpot(model: ModelId, index: number): Flat {
  const { x, y, w, d } = LOTS[model];
  const perRow = Math.max(4, Math.floor(w / 0.34) - 1);
  const row = Math.floor(index / perRow) % 4;
  const column = index % perRow;
  return [x + w - 0.35 - (row % 2 ? perRow - 1 - column : column) * 0.34, y + d + 0.2 + row * 0.36];
}

export const PATH_TILES: { x: number; y: number }[] = [];
for (let y = 0; y < MAP.d; y++) for (let x = 0; x < MAP.w; x++) if (isPath(x, y)) PATH_TILES.push({ x, y });

const fields = new Map<number, Int16Array>();
/** Distance de chaque case d'allée jusqu'à la cible. -1 : hors des allées. */
function fieldTo(tx: number, ty: number): Int16Array {
  const target = ty * MAP.w + tx;
  const known = fields.get(target);
  if (known) return known;
  const field = new Int16Array(MAP.w * MAP.d).fill(-1);
  field[target] = 0;
  const next = [target];
  for (const at of next) {
    for (const [x, y] of neighbours(at % MAP.w, Math.floor(at / MAP.w))) {
      const i = y * MAP.w + x;
      if (field[i] !== -1) continue;
      field[i] = field[at]! + 1;
      next.push(i);
    }
  }
  fields.set(target, field);
  return field;
}

const neighbours = (x: number, y: number): Flat[] =>
  ([[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Flat[]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < MAP.w && ny < MAP.d && isPath(nx, ny));

/** Un des plus courts chemins par les allées, au hasard. Vide si l'une des cases n'est pas une allée. */
export function route(from: { x: number; y: number }, to: { x: number; y: number }, random: () => number = Math.random): Flat[] {
  const field = fieldTo(to.x, to.y);
  let [x, y] = [from.x, from.y];
  if ((field[y * MAP.w + x] ?? -1) < 0) return [];
  const path: Flat[] = [[x, y]];
  let last: Flat = [0, 0];
  while (field[y * MAP.w + x]! > 0) {
    const closer = neighbours(x, y).filter(([nx, ny]) => field[ny * MAP.w + nx]! < field[y * MAP.w + x]!);
    // Plutôt tout droit : on ne zigzague pas dans une allée large.
    const straight = closer.find(([nx, ny]) => nx - x === last[0] && ny - y === last[1]);
    const step = straight && random() < 0.85 ? straight : closer[Math.floor(random() * closer.length)]!;
    last = [step[0] - x, step[1] - y];
    [x, y] = step;
    path.push([x, y]);
  }
  return path;
}
