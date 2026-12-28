import settings from "../catalog/tips.json" with { type: "json" };
import { buffEffectOf } from "./buffs.ts";
import { forecastOf } from "./forecast.ts";
import type { DeepReadonly, GameState } from "./state.ts";

/** Un pourboire vaut une part des recettes d'une journée ordinaire : il garde son intérêt quand le parc grandit. */
export const tipValueOf = (state: DeepReadonly<GameState>): number =>
  Math.round((Math.max(settings.minCents, (forecastOf(state).incomeCents * settings.incomePercent) / 100) * (100 + buffEffectOf(state, "tips"))) / 100);
