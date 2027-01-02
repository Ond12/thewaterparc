import settings from "../catalog/pearls.json" with { type: "json" };
import { ATTRACTIONS, capacityOf, effectOf, NO_EFFECT, SERVICES, starGainOf, type Effects, type ModelId } from "./catalog.ts";
import { starsOf } from "./pearls.ts";
import { closureOf } from "./places.ts";
import type { DeepReadonly, GameState } from "./state.ts";

type ReadState = DeepReadonly<GameState>;

/** L'effet unique d'un élément avec ses étoiles. Chacune le renforce et ajoute des places. Une attraction attire aussi plus de monde. */
export function starredEffectOf(model: ModelId, stars: number): Effects {
  const effects: Effects = { ...NO_EFFECT, ...effectOf(model) };
  effects.crowdPercent += settings.starVisitorsPercent * stars;
  for (const [key, gain] of Object.entries(starGainOf(model)) as [keyof ReturnType<typeof starGainOf>, number][]) effects[key] += gain * stars;
  return effects;
}

/** Calculés une fois : le moteur les lit à chaque tour. */
const table = Object.fromEntries(
  [...ATTRACTIONS, ...SERVICES].map((model) => [model, Array.from({ length: settings.maxStars + 1 }, (_, stars) => starredEffectOf(model, stars))]),
) as Record<ModelId, Effects[]>;

/** Effet unique d'un élément dans cette partie, étoiles comprises : aucun quand la variable est coupée. */
export const effectsOf = (state: ReadState, model: ModelId): Effects =>
  state.variables.effects ? table[model][starsOf(state, model)]! : NO_EFFECT;

/** Places d'un élément dans cette partie, étoiles comprises. */
export const seatsOf = (state: ReadState, { model, level }: { model: ModelId; level: number }): number =>
  Math.round((capacityOf(model, level) * effectsOf(state, model).crowdPercent) / 100);

/** Effet le plus fort parmi les éléments ouverts, pour ce qui touche tout le parc. */
export const parkEffectOf = (state: ReadState, effect: "stayPercent" | "animationPercent"): number =>
  Math.max(NO_EFFECT[effect], ...state.buildings.filter((building) => !closureOf(building)).map(({ model }) => effectsOf(state, model)[effect]));

/** Satisfaction ajoutée à l'arrivée : ce que donne chaque élément ouvert s'additionne. */
export const arrivalJoyOf = (state: ReadState): number =>
  state.buildings.reduce((sum, building) => sum + (closureOf(building) ? 0 : effectsOf(state, building.model).arrivalJoy), 0);
