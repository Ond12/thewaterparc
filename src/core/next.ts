import { ATTRACTIONS, MIN_LEVEL, priceOf, SERVICES, upgradePriceOf, type ModelId } from "./catalog.ts";
import { forecastOf } from "./forecast.ts";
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

/** Le but le plus proche : l'achat le moins cher que la trésorerie ne permet pas encore. Les vestiaires passent d'abord, car ils sont obligatoires. */
export function nextPurchaseOf(state: DeepReadonly<GameState>): NextPurchase | null {
  const { cashCents } = state.finance;
  const all = purchasesOf(state).sort((a, b) => a.priceCents - b.priceCents);
  const next =
    all.find(({ model, building }) => model === "changingRooms" && building === null) ??
    all.find(({ priceCents }) => priceCents > cashCents) ??
    all.at(-1);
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
