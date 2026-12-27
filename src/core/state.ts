import balance from "../catalog/balance.json" with { type: "json" };
import type { ModelId } from "./catalog.ts";
import { isSeed } from "./lib/random.ts";

export const SAVE_VERSION = 2;
export const TICK_MS = 100;
export const TICKS_PER_DAY = balance.ticksPerDay;

export const PHASES = ["preparation", "open", "report"] as const;
export type Phase = (typeof PHASES)[number];

export const SPEEDS = [0, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export type Building = {
  id: number;
  model: ModelId;
  /** De 1 à `MAX_LEVEL`. */
  level: number;
};

/** Toutes les données d'une partie. Uniquement des données simples : ce bloc est sauvegardé tel quel. */
export type GameState = {
  version: number;
  seed: number;
  /** Position du hasard. */
  rng: number;
  clock: {
    day: number;
    /** Tours écoulés depuis l'ouverture du jour. */
    tick: number;
    phase: Phase;
    speed: Speed;
  };
  finance: {
    /** Peut être négatif. */
    cashCents: number;
    entryPriceCents: number;
  };
  /** Attractions et services achetés, du plus ancien au plus récent. */
  buildings: Building[];
  nextBuildingId: number;
};

export type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

export function createState(seed: number): GameState {
  if (!isSeed(seed)) throw new RangeError("La graine doit être un entier entre 0 et 4294967295.");
  return {
    version: SAVE_VERSION,
    seed,
    rng: seed,
    clock: { day: 1, tick: 0, phase: "preparation", speed: 1 },
    finance: {
      cashCents: balance.startCashCents,
      entryPriceCents: balance.startEntryPriceCents,
    },
    buildings: [],
    nextBuildingId: 1,
  };
}
