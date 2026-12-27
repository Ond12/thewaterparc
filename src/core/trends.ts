import settings from "../catalog/visitors.json" with { type: "json" };
import { achievementBonusOf } from "./achievements.ts";
import { withoutAnimation } from "./animations.ts";
import { overallRatingOf, previousOverallRatingOf } from "./reputation.ts";
import { TICKS_PER_DAY, type DayStats, type DeepReadonly, type GameState } from "./state.ts";
import { incomeOf } from "./stats.ts";
import { entryPriceOf, expectedVisitors } from "./systems/visitors.ts";

export type Trend = { today: number; yesterday: number };

export type Trends = { visitors: Trend | null; rating: Trend | null; income: Trend | null };

/** Arrivées encore attendues aujourd'hui. Une animation peut s'arrêter avant la fin de la journée. */
function arrivalsLeft(state: DeepReadonly<GameState>): number {
  const left = Math.max(0, settings.arrivalsStopAtTick - state.clock.tick);
  const animated = Math.min(left, state.animations.running?.ticksLeft ?? 0);
  return (animated * expectedVisitors(state) + (left - animated) * expectedVisitors(withoutAnimation(state))) / settings.arrivalsStopAtTick;
}

/** Recettes prévues ce soir. Pour le snack, on suppose que chacun dépense comme la veille pendant le reste du jour. */
function forecastIncome(state: DeepReadonly<GameState>, yesterday: DeepReadonly<DayStats>): number {
  const { clock, today } = state;
  const hasSnackBar = state.buildings.some(({ model }) => model === "snackBar");
  const snackPerVisitor = hasSnackBar && yesterday.arrivals > 0 ? yesterday.snackIncomeCents / yesterday.arrivals : 0;
  const dayLeft = 1 - clock.tick / TICKS_PER_DAY;
  const entries = arrivalsLeft(state) * entryPriceOf(state);
  const snacks = dayLeft * (today.arrivals + arrivalsLeft(state)) * snackPerVisitor;
  // Une prévision au centime près serait trompeuse : la part estimée est arrondie à dix centimes.
  return incomeOf(today) + Math.round(((entries + snacks) * (1 + achievementBonusOf(state) / 100)) / 10) * 10;
}

/**
 * Fréquentation, note et recettes comparées au jour précédent, ou null tant qu'il manque un des deux chiffres.
 * La note est la moyenne depuis l'ouverture du parc. En pleine journée, fréquentation et recettes sont celles prévues ce soir.
 */
export function trendsOf(state: DeepReadonly<GameState>): Trends {
  const { today, yesterday } = state;
  if (!yesterday) return { visitors: null, rating: null, income: null };
  const rating = overallRatingOf(state);
  const yesterdayRating = previousOverallRatingOf(state);
  return {
    visitors: { today: Math.round(today.arrivals + arrivalsLeft(state)), yesterday: yesterday.arrivals },
    rating: rating === null || yesterdayRating === null ? null : { today: rating, yesterday: yesterdayRating },
    income: { today: forecastIncome(state, yesterday), yesterday: incomeOf(yesterday) },
  };
}
