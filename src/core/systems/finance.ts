import { dailyCostOf } from "../difficulty.ts";
import type { DeepReadonly, GameState } from "../state.ts";

const isAmount = (cents: number) => Number.isSafeInteger(cents);

export function setEntryPrice(state: GameState, cents: number): boolean {
  if (!isAmount(cents) || cents < 0) return false;
  state.finance.entryPriceCents = cents;
  return true;
}

export function setSnackPrice(state: GameState, cents: number): boolean {
  if (!isAmount(cents) || cents < 0) return false;
  state.finance.snackPriceCents = cents;
  return true;
}

export function sellEntry(state: GameState): void {
  earn(state, state.finance.entryPriceCents);
  state.today.entryIncomeCents += state.finance.entryPriceCents;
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
  if (!isAmount(cents)) return false;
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

export const dailyCostsOf = ({ buildings, difficulty }: DeepReadonly<GameState>): number =>
  buildings.reduce((sum, { model, level }) => sum + dailyCostOf(difficulty, model, level), 0);

/** Dépense obligatoire du soir : la trésorerie peut devenir négative. Renvoie le montant payé. */
export function payDailyCosts(state: GameState): number {
  const cents = dailyCostsOf(state);
  state.finance.cashCents -= cents;
  return cents;
}
