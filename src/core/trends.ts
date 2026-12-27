import settings from "../catalog/visitors.json" with { type: "json" };
import type { DeepReadonly, GameState } from "./state.ts";
import { averageRatingOf, ratingOf } from "./stats.ts";
import { expectedVisitors } from "./systems/visitors.ts";

export type Trend = { today: number; yesterday: number };

/** Visiteurs prévus ce soir : ceux déjà arrivés, plus ceux attendus d'ici la fin des arrivées. */
function forecastVisitors(state: DeepReadonly<GameState>): number {
  const { clock, today } = state;
  const left = Math.max(0, settings.arrivalsStopAtTick - clock.tick) / settings.arrivalsStopAtTick;
  return Math.round(today.arrivals + left * expectedVisitors(state));
}

/** Fréquentation et note comparées au jour précédent, ou null tant qu'il manque un des deux chiffres. */
export function trendsOf(state: DeepReadonly<GameState>): { visitors: Trend | null; rating: Trend | null } {
  if (!state.yesterday) return { visitors: null, rating: null };
  const rating = averageRatingOf(state);
  const yesterdayRating = ratingOf(state.yesterday);
  return {
    visitors: { today: forecastVisitors(state), yesterday: state.yesterday.arrivals },
    rating: rating === null || yesterdayRating === null ? null : { today: rating, yesterday: yesterdayRating },
  };
}
