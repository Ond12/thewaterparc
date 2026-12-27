import settings from "../catalog/tips.json" with { type: "json" };
import { forecastOf } from "./forecast.ts";
import type { DeepReadonly, GameState } from "./state.ts";

/** Un pourboire vaut une part des recettes d'une journée ordinaire : il garde son intérêt quand le parc grandit. */
export const tipValueOf = (state: DeepReadonly<GameState>): number =>
  Math.max(settings.minCents, Math.round((forecastOf(state).incomeCents * settings.incomePercent) / 100));
