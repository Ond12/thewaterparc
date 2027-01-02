import { ATTRACTIONS, isAttraction, MIN_LEVEL, priceOf, SERVICES, upgradePriceOf, type ModelId } from "./catalog.ts";
import { seatsOf } from "./effects.ts";
import { forecastOf } from "./forecast.ts";
import { reportOf } from "./places.ts";
import type { DeepReadonly, GameState } from "./state.ts";

/** Un achat (`building` null) ou une amélioration vers `level`. */
export type Purchase = { model: ModelId; building: number | null; level: number; priceCents: number };

export type NextPurchase = Purchase & {
  missingCents: number;
  /** Jours de parc pour réunir la somme, ou null si le parc ne gagne rien. */
  days: number | null;
  /** Nombre d'achats et d'améliorations déjà possibles. */
  affordable: number;
};

/** Éléments absents du parc, et amélioration suivante de chaque élément présent. */
function purchasesOf({ buildings }: DeepReadonly<GameState>): Purchase[] {
  const missing = [...ATTRACTIONS, ...SERVICES]
    .filter((model) => !buildings.some((building) => building.model === model))
    .map((model) => ({ model, building: null, level: MIN_LEVEL, priceCents: priceOf(model) }));
  const upgrades = buildings.flatMap(({ id, model, level }) => {
    const priceCents = upgradePriceOf(model, level);
    return priceCents === null ? [] : [{ model, building: id, level: level + 1, priceCents }];
  });
  return [...missing, ...upgrades];
}

/** Un service où l'on a trop attendu le dernier jour terminé. Un service agrandi depuis attend les chiffres du jour suivant. */
function reliefPurchaseOf(state: DeepReadonly<GameState>, purchases: Purchase[]): Purchase | null {
  const lastDay = state.clock.phase === "report" ? state.today : state.yesterday;
  const crowded = state.buildings.filter((building) => {
    const { id, model } = building;
    const day = lastDay?.places[id];
    const status = reportOf(state, lastDay, building)?.status;
    if (isAttraction(model) || !day || (status !== "blocked" && status !== "busy")) return false;
    return seatsOf(state, building) <= day.seatTicks / day.openTicks;
  });
  return purchases.find(({ building }) => crowded.some(({ id }) => id === building)) ?? null;
}

/**
 * Le prochain achat utile, possible ou non : de quoi ouvrir, puis les services manquants, puis un service débordé,
 * puis l'attraction ou l'amélioration d'attraction la moins chère. Les autres améliorations de services n'attirent personne.
 */
export function nextPurchaseOf(state: DeepReadonly<GameState>): NextPurchase | null {
  const { cashCents } = state.finance;
  const all = purchasesOf(state).sort((a, b) => a.priceCents - b.priceCents);
  const cheapestAttraction = all.find(({ model }) => isAttraction(model));
  const hasAttraction = state.buildings.some(({ model }) => isAttraction(model));
  const next =
    all.find(({ model, building }) => model === "changingRooms" && building === null) ??
    (hasAttraction ? null : cheapestAttraction) ??
    all.find(({ model, building }) => !isAttraction(model) && building === null) ??
    reliefPurchaseOf(state, all) ??
    cheapestAttraction;
  if (!next) return null;
  const missingCents = Math.max(0, next.priceCents - cashCents);
  const { gainCents } = forecastOf(state);
  return {
    ...next,
    missingCents,
    days: missingCents === 0 ? 0 : gainCents > 0 ? missingCents / gainCents : null,
    affordable: all.filter(({ priceCents }) => priceCents <= cashCents).length,
  };
}
