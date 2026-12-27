import { ATTRACTIONS, effectOf, NO_EFFECT, SERVICES, type Effects, type ModelId } from "./catalog.ts";
import { closureOf } from "./places.ts";
import type { DeepReadonly, GameState } from "./state.ts";

type ReadState = DeepReadonly<GameState>;

const effects = Object.fromEntries([...ATTRACTIONS, ...SERVICES].map((model) => [model, { ...NO_EFFECT, ...effectOf(model) }])) as Record<ModelId, Effects>;

/** Effet unique d'un élément dans cette partie : aucun quand la variable est coupée. */
export const effectsOf = ({ variables }: ReadState, model: ModelId): Effects =>
  variables.effects ? effects[model] : NO_EFFECT;

/** Effet le plus fort parmi les éléments ouverts, pour ce qui touche tout le parc. */
export const parkEffectOf = (state: ReadState, effect: "stayPercent" | "animationPercent"): number =>
  Math.max(NO_EFFECT[effect], ...state.buildings.filter((building) => !closureOf(building)).map(({ model }) => effectsOf(state, model)[effect]));
