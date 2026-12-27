import thresholds from "../catalog/analysis.json" with { type: "json" };
import { isAttraction } from "./catalog.ts";
import { emptyPlace, type Building, type DayStats, type DeepReadonly, type GameState, type PlaceStats } from "./state.ts";

/** Compteurs du jour d'un élément, créés au premier besoin. */
export function placeOf(state: GameState, building: number): PlaceStats {
  return (state.today.places[building] ??= emptyPlace());
}

export type Closure = "broken" | "dirty";

/** Pourquoi un élément est fermé, ou null s'il est ouvert. La panne passe avant la saleté. */
export const closureOf = ({ repairTicks, tooDirty }: DeepReadonly<Building>): Closure | null =>
  repairTicks !== null ? "broken" : tooDirty ? "dirty" : null;

/** Bloquant : on attend trop. Chargé : souvent une file. Peu utilisé : presque vide. */
export type PlaceStatus = "blocked" | "busy" | "smooth" | "quiet";

export type PlaceReport = {
  visits: number;
  /** Part des visites parmi les attractions, ou parmi les services. Null si personne n'est venu. */
  sharePercent: number | null;
  fillPercent: number;
  /** Attente moyenne, abandons compris. */
  averageWaitTicks: number;
  longestWaitTicks: number;
  longestQueue: number;
  /** Part du temps où au moins une personne attend. */
  queuePercent: number;
  gaveUp: number;
  incomeCents: number;
  /** Part de la journée où l'élément était fermé, sale ou en panne. */
  closedPercent: number;
  status: PlaceStatus;
};

type ReadState = DeepReadonly<GameState>;

/** Analyse d'un élément sur une journée, ou null s'il n'a pas de chiffres ce jour-là. */
export function reportOf(state: ReadState, day: DeepReadonly<DayStats> | null, building: DeepReadonly<Building>): PlaceReport | null {
  const place = day?.places[building.id];
  if (!day || !place || place.openTicks === 0) return null;
  const sameKind = state.buildings.filter(({ model }) => isAttraction(model) === isAttraction(building.model));
  const allVisits = sameKind.reduce((sum, { id }) => sum + (day.places[id]?.visits ?? 0), 0);
  const waited = place.visits + place.gaveUp;
  const figures = {
    visits: place.visits,
    sharePercent: allVisits === 0 ? null : (100 * place.visits) / allVisits,
    fillPercent: Math.min(100, (100 * place.usedTicks) / place.seatTicks),
    averageWaitTicks: waited === 0 ? 0 : place.waitTicks / waited,
    longestWaitTicks: place.longestWaitTicks,
    longestQueue: place.longestQueue,
    queuePercent: (100 * place.queueTicks) / place.openTicks,
    gaveUp: place.gaveUp,
    incomeCents: place.incomeCents,
    closedPercent: (100 * (place.dirtyTicks + place.brokenTicks)) / (place.openTicks + place.dirtyTicks + place.brokenTicks),
  };
  return { ...figures, status: statusOf(figures) };
}

function statusOf({ averageWaitTicks, gaveUp, queuePercent, fillPercent }: Omit<PlaceReport, "status">): PlaceStatus {
  if (averageWaitTicks >= thresholds.blockedWaitTicks || gaveUp > 0) return "blocked";
  if (queuePercent >= thresholds.busyQueuePercent) return "busy";
  return fillPercent < thresholds.quietFillPercent ? "quiet" : "smooth";
}

/** La journée en cours dès qu'elle dit quelque chose, sinon la veille. */
export function latestReportOf(state: ReadState, building: DeepReadonly<Building>): PlaceReport | null {
  const ticks = state.today.places[building.id]?.openTicks ?? 0;
  const yesterday = reportOf(state, state.yesterday, building);
  return ticks < thresholds.minTicks && yesterday ? yesterday : reportOf(state, state.today, building);
}

/** L'élément bloquant où l'on attend le plus, ou null si aucun ne bloque. */
export function worstPlaceOf(state: ReadState): { building: DeepReadonly<Building>; report: PlaceReport } | null {
  let worst: { building: DeepReadonly<Building>; report: PlaceReport } | null = null;
  for (const building of state.buildings) {
    const report = latestReportOf(state, building);
    if (report?.status !== "blocked") continue;
    if (!worst || report.averageWaitTicks > worst.report.averageWaitTicks) worst = { building, report };
  }
  return worst;
}
