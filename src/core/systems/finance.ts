import balance from "../../catalog/balance.json" with { type: "json" };
import { dailyCostOf } from "../difficulty.ts";
import type { DeepReadonly, GameState } from "../state.ts";
import { incomeOf } from "../stats.ts";

const isAmount = (cents: number) => Number.isSafeInteger(cents);

export function setSnackPrice(state: GameState, cents: number): boolean {
  if (!isAmount(cents) || cents < 0) return false;
  state.finance.snackPriceCents = cents;
  return true;
}

export function sellEntry(state: GameState, priceCents: number): void {
  earn(state, priceCents);
  state.today.entryIncomeCents += priceCents;
}

/** Refuse la vente si le prix dépasse le budget du visiteur. */
export function sellSnack(state: GameState, budgetCents: number): boolean {
  const { snackPriceCents } = state.finance;
  if (snackPriceCents > budgetCents) return false;
  earn(state, snackPriceCents);
  state.today.snackIncomeCents += snackPriceCents;
  return true;
}

export function setCash(state: GameState, cents: number): boolean {
  if (!isAmount(cents) || cents < 0) return false;
  state.finance.cashCents = cents;
  return true;
}

/** Dépense choisie par le joueur : refusée si la trésorerie ne suffit pas. */
export function spend(state: GameState, cents: number): boolean {
  if (state.finance.cashCents < cents) return false;
  state.finance.cashCents -= cents;
  return true;
}

export function earn(state: GameState, cents: number): void {
  state.finance.cashCents += cents;
}

/** Coûts prévus, avant leur limite. */
export const dailyCostsOf = ({ buildings, difficulty }: DeepReadonly<GameState>): number =>
  buildings.reduce((sum, { model, level }) => sum + dailyCostOf(difficulty, model, level), 0);

/** Les coûts ne prennent jamais plus qu'une part des recettes : une journée ne peut pas faire perdre d'argent. */
export const cappedCostsOf = (costCents: number, incomeCents: number): number =>
  Math.min(costCents, Math.floor((incomeCents * balance.maxCostPercent) / 100));

/** Dépense obligatoire du soir. Renvoie le montant payé. */
export function payDailyCosts(state: GameState): number {
  const cents = cappedCostsOf(dailyCostsOf(state), incomeOf(state.today));
  state.finance.cashCents -= cents;
  return cents;
}
