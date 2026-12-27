import levels from "../catalog/difficulty.json" with { type: "json" };
import { statsOf, type ModelId } from "./catalog.ts";

export type Difficulty = keyof typeof levels;
/** Multiplicateurs appliqués aux visiteurs attendus, aux coûts du jour et à la montée des besoins. */
export type DifficultyFactors = { visitors: number; dailyCosts: number; needs: number };

export const DIFFICULTIES = Object.keys(levels) as Difficulty[];
export const DEFAULT_DIFFICULTY: Difficulty = "normal";

export const isDifficulty = (value: unknown): value is Difficulty =>
  typeof value === "string" && Object.hasOwn(levels, value);

export const factorsOf = (difficulty: Difficulty): DifficultyFactors => levels[difficulty];

/** Coût par jour réellement payé pour un élément. */
export const dailyCostOf = (difficulty: Difficulty, model: ModelId, level: number): number =>
  Math.round(statsOf(model, level).dailyCostCents * factorsOf(difficulty).dailyCosts);
