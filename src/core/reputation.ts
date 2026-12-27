import settings from "../catalog/visitors.json" with { type: "json" };
import { averageOf, type History } from "./history.ts";

/** Note moyenne des derniers jours notés, un jour chargé comptant plus qu'un jour calme. Null si le parc n'a pas encore de note. */
export function reputationOf(history: History): number | null {
  const rated: History[number][] = [];
  for (let i = history.length - 1; i >= 0 && rated.length < settings.reputation.days; i--) {
    const day = history[i]!;
    if (day.rating !== null && day.visitors) rated.push(day);
  }
  return averageOf(rated);
}

/** Effet sur la fréquentation : 1 sans note ou à la note neutre. */
export function reputationFactorOf(rating: number | null): number {
  const { neutralRating, perStar } = settings.reputation;
  return rating === null ? 1 : 1 + (rating - neutralRating) * perStar;
}
