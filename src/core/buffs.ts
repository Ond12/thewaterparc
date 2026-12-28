import settings from "../catalog/buffs.json" with { type: "json" };
import type { DeepReadonly, GameState } from "./state.ts";

/** Une récompense pour un parc bien tenu : elle grandit chaque jour sans faute, et disparaît à la première. */
export type BuffId = keyof typeof settings.list;
export const BUFFS = Object.keys(settings.list) as BuffId[];

/** Ce qu'un buff améliore. En pourcentage, sauf la satisfaction, donnée en points à chaque arrivée. */
export type BuffEffect = "income" | "visitors" | "satisfaction" | "patience" | "wages" | "tips";

export type Buff = {
  effect: BuffEffect;
  /** Jours de suite sans faute avant que le buff commence. */
  startDays: number;
  /** Force le premier jour, puis ajout de chaque jour de plus, jusqu'au maximum. */
  start: number;
  perDay: number;
  max: number;
};

export const buffOf = (id: BuffId): Buff => settings.list[id] as Buff;
export const MODEL_PARK = settings.modelPark as { activeBuffs: number; effect: BuffEffect; strength: number };

type ReadState = DeepReadonly<GameState>;

export const newBuffs = (): GameState["buffs"] => ({
  days: Object.fromEntries(BUFFS.map((id) => [id, 0])) as Record<BuffId, number>,
  lostToday: [],
});

/** Force après ce nombre de jours sans faute, 0 avant le premier palier. */
export function strengthAfter(id: BuffId, days: number): number {
  const { startDays, start, perDay, max } = buffOf(id);
  return days < startDays ? 0 : Math.min(max, Math.round((start + perDay * (days - startDays)) * 100) / 100);
}

/** Force actuelle, 0 si le buff n'est pas actif ou si les buffs sont coupés. */
export const buffStrengthOf = ({ buffs, variables }: ReadState, id: BuffId): number =>
  variables.buffs ? strengthAfter(id, buffs.days[id]) : 0;

export const activeBuffsOf = (state: ReadState): BuffId[] => BUFFS.filter((id) => buffStrengthOf(state, id) > 0);

/** Assez de buffs en même temps donnent un bonus de plus. */
export const isModelPark = (state: ReadState): boolean => activeBuffsOf(state).length >= MODEL_PARK.activeBuffs;

/** Total de tous les buffs actifs sur une même chose. */
export function buffEffectOf(state: ReadState, effect: BuffEffect): number {
  const total = BUFFS.filter((id) => buffOf(id).effect === effect).reduce((sum, id) => sum + buffStrengthOf(state, id), 0);
  return total + (MODEL_PARK.effect === effect && isModelPark(state) ? MODEL_PARK.strength : 0);
}
