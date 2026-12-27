import balance from "../catalog/balance.json" with { type: "json" };
import type { DayRecord, DayStats, DeepReadonly } from "./state.ts";
import { ratingOf, resultOf } from "./stats.ts";

/** Un relevé par jour terminé, dans l'ordre. */
export type History = readonly Readonly<DayRecord>[];

/** Durée de chaque période, en jours de jeu. */
export const PERIOD_DAYS = {
  day: 1,
  month: balance.daysPerMonth,
  year: balance.daysPerMonth * balance.monthsPerYear,
} as const;
export type PeriodUnit = keyof typeof PERIOD_DAYS;

/** Ce qu'on garde d'une journée terminée. La note est arrondie au centième pour alléger la sauvegarde. */
export function recordOf(day: DeepReadonly<DayStats>): DayRecord {
  const rating = ratingOf(day);
  return {
    resultCents: resultOf(day),
    visitors: day.arrivals,
    rating: rating === null ? null : Math.round(rating * 100) / 100,
  };
}

export type Period = {
  /** 1 pour la première période de la partie. */
  number: number;
  firstDay: number;
  lastDay: number;
  /** Jours terminés dont le résultat est connu. */
  knownDays: number;
  /** Somme des jours connus, ou null s'il n'y en a aucun. */
  resultCents: number | null;
  /** Moyenne des jours connus, ou null s'il n'y en a aucun. */
  visitorsPerDay: number | null;
  /** Note moyenne de tous les visiteurs, ou null si personne n'a noté. */
  rating: number | null;
};

/** Note moyenne : un jour chargé pèse plus qu'un jour calme. Null si personne n'a noté. */
export function averageOf(days: History): number | null {
  const rated = days.flatMap(({ rating, visitors: weight }) => (rating === null || !weight ? [] : [{ rating, weight }]));
  if (rated.length === 0) return null;
  return sum(rated.map(({ rating, weight }) => rating * weight)) / sum(rated.map(({ weight }) => weight));
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const resultsOf = (days: History) => days.map(({ resultCents }) => resultCents).filter((result) => result !== null);

/** Les dernières périodes entamées, de la plus ancienne à la plus récente. */
export function lastPeriods(history: History, unit: PeriodUnit, count: number): Period[] {
  const size = PERIOD_DAYS[unit];
  const total = Math.ceil(history.length / size);
  const first = Math.max(0, total - count);
  return Array.from({ length: total - first }, (_, i) => {
    const start = (first + i) * size;
    const days = history.slice(start, start + size);
    const results = resultsOf(days);
    const visitors = days.map((day) => day.visitors).filter((value) => value !== null);
    return {
      number: first + i + 1,
      firstDay: start + 1,
      lastDay: start + size,
      knownDays: results.length,
      resultCents: results.length === 0 ? null : sum(results),
      visitorsPerDay: visitors.length === 0 ? null : sum(visitors) / visitors.length,
      rating: averageOf(days),
    };
  });
}

export type Outlook = { totalCents: number; days: number; recentAverageCents: number; recentDays: number };

/** Gagne-t-on à long terme ? Total de la partie et moyenne du dernier mois, sur les jours connus. Null s'il n'y en a aucun. */
export function outlookOf(history: History): Outlook | null {
  const known = resultsOf(history);
  const recent = resultsOf(history.slice(-PERIOD_DAYS.month));
  if (recent.length === 0) return null;
  return {
    totalCents: sum(known),
    days: known.length,
    recentAverageCents: Math.round(sum(recent) / recent.length),
    recentDays: recent.length,
  };
}
