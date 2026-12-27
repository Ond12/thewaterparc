import settings from "../catalog/visitors.json" with { type: "json" };
import { averageOf, type History } from "./history.ts";
import type { DeepReadonly, GameState } from "./state.ts";
import { ratingOf } from "./stats.ts";

/** Note moyenne des derniers jours notés, un jour chargé comptant plus qu'un jour calme. Null si le parc n'a pas encore de note. */
export function reputationOf(history: History): number | null {
  const rated: History[number][] = [];
  for (let i = history.length - 1; i >= 0 && rated.length < settings.reputation.days; i--) {
    const day = history[i]!;
    if (day.rating !== null && day.visitors) rated.push(day);
  }
  return averageOf(rated);
}

/** Note moyenne de tous les visiteurs depuis l'ouverture du parc, journée en cours comprise. Null si personne n'a noté. */
export function overallRatingOf({ clock, history, today }: DeepReadonly<GameState>): number | null {
  // Une fois la journée finie, elle est déjà dans l'historique.
  if (clock.phase === "report") return averageOf(history);
  return averageOf([...history, { resultCents: null, visitors: today.departures, rating: ratingOf(today) }]);
}

/** La même note, telle qu'elle était à la fin de la veille. */
export const previousOverallRatingOf = ({ clock, history }: DeepReadonly<GameState>): number | null =>
  averageOf(clock.phase === "report" ? history.slice(0, -1) : history);

/** Effet sur la fréquentation : 1 sans note ou à la note neutre. */
export function reputationFactorOf(rating: number | null): number {
  const { neutralRating, perStar } = settings.reputation;
  return rating === null ? 1 : 1 + (rating - neutralRating) * perStar;
}
