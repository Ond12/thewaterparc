import { NEEDS, type Need } from "./catalog.ts";
import type { DayReport } from "./events.ts";
import { COMPLAINTS, type Complaint, type DayStats, type DeepReadonly, type GameState, type Visitor } from "./state.ts";

type ReadState = DeepReadonly<GameState>;
export type Occupancy = { using: number; queue: number[] };

/** Places occupées et file (numéros des visiteurs, dans l'ordre d'arrivée) de chaque élément. */
export function occupancyOf(state: ReadState): Map<number, Occupancy> {
  const result = new Map<number, Occupancy>(state.buildings.map(({ id }) => [id, { using: 0, queue: [] }]));
  const waiting: { id: number; building: number; since: number }[] = [];
  for (const { id, activity } of state.visitors) {
    if (activity.kind === "queueing") waiting.push({ id, building: activity.building, since: activity.since });
    if (activity.kind !== "using") continue;
    const place = result.get(activity.building);
    if (place) place.using += 1;
  }
  waiting.sort((a, b) => a.since - b.since || a.id - b.id);
  for (const { id, building } of waiting) result.get(building)?.queue.push(id);
  return result;
}

export type VisitorSummary = {
  present: number;
  walking: number;
  queueing: number;
  using: number;
  satisfaction: number;
  needs: Record<Need, number>;
};

/** Moyennes des visiteurs présents, ou null si le parc est vide. */
export function summarizeVisitors({ visitors }: ReadState): VisitorSummary | null {
  if (visitors.length === 0) return null;
  const mean = (read: (visitor: DeepReadonly<Visitor>) => number) =>
    visitors.reduce((sum, visitor) => sum + read(visitor), 0) / visitors.length;
  const count = (...kinds: string[]) => visitors.filter(({ activity }) => kinds.includes(activity.kind)).length;
  return {
    present: visitors.length,
    walking: count("walking", "strolling", "leaving", "idle"),
    queueing: count("queueing"),
    using: count("using"),
    satisfaction: mean((visitor) => visitor.satisfaction),
    needs: Object.fromEntries(NEEDS.map((need) => [need, mean((v) => v.needs[need])])) as Record<Need, number>,
  };
}

/** La plainte la plus fréquente, ou null s'il n'y en a aucune. */
export function mainComplaintOf(complaints: Readonly<Record<Complaint, number>>): Complaint | null {
  let main: Complaint | null = null;
  for (const key of COMPLAINTS) if (complaints[key] > (main ? complaints[main] : 0)) main = key;
  return main;
}

export const ratingOf = ({ departures, ratingSum }: DeepReadonly<DayStats>): number | null =>
  departures === 0 ? null : ratingSum / departures;

/** Recettes du jour, bonus des succès compris. */
export const incomeOf = ({ entryIncomeCents, snackIncomeCents, bonusCents }: DeepReadonly<DayStats>): number =>
  entryIncomeCents + snackIncomeCents + bonusCents;

/** Recettes moins salaires du jour, ou null avant la fermeture. Achats, améliorations et ventes ne comptent pas. */
export const resultOf = (day: DeepReadonly<DayStats>): number | null =>
  day.dailyCostCents === null ? null : incomeOf(day) - day.dailyCostCents;

export const averageRatingOf = ({ today }: ReadState): number | null => ratingOf(today);

export function dayReport(state: ReadState, dailyCostCents: number, fullCostCents: number): DayReport {
  const { today } = state;
  return {
    day: state.clock.day,
    visitors: today.arrivals,
    averageRating: averageRatingOf(state),
    mainComplaint: mainComplaintOf(today.complaints),
    incomeCents: incomeOf(today),
    dailyCostCents,
    fullCostCents,
  };
}
