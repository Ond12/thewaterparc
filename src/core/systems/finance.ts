import { statsOf } from "../catalog.ts";
import type { GameState } from "../state.ts";

const isAmount = (cents: number) => Number.isSafeInteger(cents);

export function setEntryPrice(state: GameState, cents: number): boolean {
  if (!isAmount(cents) || cents < 0) return false;
  state.finance.entryPriceCents = cents;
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

/** Dépense obligatoire du soir : la trésorerie peut devenir négative. Renvoie le montant payé. */
export function payDailyCosts(state: GameState): number {
  const cents = state.buildings.reduce((sum, { model, level }) => sum + statsOf(model, level).dailyCostCents, 0);
  state.finance.cashCents -= cents;
  return cents;
}
