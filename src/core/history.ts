import balance from "../catalog/balance.json" with { type: "json" };

/** Résultat de chaque jour terminé, dans l'ordre. Null : jour joué avant que l'historique existe. */
export type History = readonly (number | null)[];

/** Durée de chaque période, en jours de jeu. */
export const PERIOD_DAYS = {
  day: 1,
  month: balance.daysPerMonth,
  year: balance.daysPerMonth * balance.monthsPerYear,
} as const;
export type PeriodUnit = keyof typeof PERIOD_DAYS;

export type Period = {
  /** 1 pour la première période de la partie. */
  number: number;
  firstDay: number;
  lastDay: number;
  /** Jours terminés dont le résultat est connu. */
  knownDays: number;
  /** Somme des jours connus, ou null s'il n'y en a aucun. */
  resultCents: number | null;
};

/** Les dernières périodes entamées, de la plus ancienne à la plus récente. */
export function lastPeriods(history: History, unit: PeriodUnit, count: number): Period[] {
  const size = PERIOD_DAYS[unit];
  const total = Math.ceil(history.length / size);
  const first = Math.max(0, total - count);
  return Array.from({ length: total - first }, (_, i) => {
    const start = (first + i) * size;
    const known = history.slice(start, start + size).filter((result) => result !== null);
    return {
      number: first + i + 1,
      firstDay: start + 1,
      lastDay: start + size,
      knownDays: known.length,
      resultCents: known.length === 0 ? null : known.reduce((sum, result) => sum + result, 0),
    };
  });
}

export type Outlook = { totalCents: number; days: number; recentAverageCents: number; recentDays: number };

/** Gagne-t-on à long terme ? Total de la partie et moyenne du dernier mois, sur les jours connus. Null s'il n'y en a aucun. */
export function outlookOf(history: History): Outlook | null {
  const sum = (results: number[]) => results.reduce((total, result) => total + result, 0);
  const known = history.filter((result) => result !== null);
  const recent = history.slice(-PERIOD_DAYS.month).filter((result) => result !== null);
  if (recent.length === 0) return null;
  return {
    totalCents: sum(known),
    days: known.length,
    recentAverageCents: Math.round(sum(recent) / recent.length),
    recentDays: recent.length,
  };
}
