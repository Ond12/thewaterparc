import settings from "../../catalog/achievements.json" with { type: "json" };
import { achievementOf, ACHIEVEMENTS, GOOD_RATING, measureOf, tierOf } from "../achievements.ts";
import type { Emit } from "../events.ts";
import { reportOf } from "../places.ts";
import type { GameState } from "../state.ts";
import { ratingOf, resultOf } from "../stats.ts";
import { currentWeatherOf } from "../weather.ts";

/** Donne chaque palier franchi, un par un. Un palier gagné ne se perd jamais. */
export function updateAchievements(state: GameState, emit: Emit): void {
  for (const id of ACHIEVEMENTS) {
    const { steps } = achievementOf(id);
    let tier = tierOf(state, id);
    if (tier === steps.length) continue;
    const value = measureOf(state, id);
    while (tier < steps.length && value >= steps[tier]!) {
      tier += 1;
      state.achievements[id] = tier;
      emit({ type: "achievementReached", achievement: id, tier });
    }
  }
}

/** Retient les records d'une journée qui se termine. À appeler avant que la météo change. */
export function recordDay(state: GameState): void {
  const { records, today, variables } = state;
  const result = resultOf(today) ?? 0;
  const rating = ratingOf(today);
  const places = Object.values(today.places);
  const employees = Object.values(today.staff).reduce((sum, count) => sum + count, 0);
  const best = (key: keyof typeof records, value: number) => (records[key] = Math.max(records[key], value));
  const streak = (key: keyof typeof records, holds: boolean) => (records[key] = holds ? records[key] + 1 : 0);

  records.visitors += today.arrivals;
  records.earnedCents += Math.max(0, result);
  best("dayVisitors", today.arrivals);
  best("dayGainCents", result);
  best("staff", employees);
  streak("aloneStreak", employees === 0);
  // Une variable coupée ne prouve rien : la série attend.
  if (variables.cleanliness) streak("cleanStreak", places.every(({ dirtyTicks }) => dirtyTicks === 0));
  if (variables.breakdowns) streak("soundStreak", places.every(({ brokenTicks }) => brokenTicks === 0));
  if (rating === null) return;

  const weather = currentWeatherOf(state);
  // Arrondie comme dans l'historique et à l'écran.
  const shown = Math.round(rating * 100) / 100;
  best("rating", shown);
  streak("ratingStreak", shown >= GOOD_RATING);
  if (weather === "rain" && today.arrivals >= settings.rainMinVisitors) best("rainRating", shown);
  if (variables.queues && state.buildings.every((building) => reportOf(state, today, building)?.status !== "blocked")) {
    best("calmVisitors", today.arrivals);
    if (weather === "heatwave") best("calmHeatVisitors", today.arrivals);
  }
}
