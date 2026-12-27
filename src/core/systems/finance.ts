import balance from "../../catalog/balance.json" with { type: "json" };
import { achievementBonusOf } from "../achievements.ts";
import type { GameState } from "../state.ts";
import { incomeOf } from "../stats.ts";

const isAmount = (cents: number) => Number.isSafeInteger(cents);

export function sellEntry(state: GameState, priceCents: number): void {
  earn(state, priceCents);
  state.today.entryIncomeCents += priceCents;
  payBonus(state);
}

export function sellSnack(state: GameState, priceCents: number): void {
  earn(state, priceCents);
  state.today.snackIncomeCents += priceCents;
  payBonus(state);
}

/** Le bonus se calcule sur les recettes de tout le jour : l'arrondi ne perd jamais plus d'un centime. */
function payBonus(state: GameState): void {
  const { today } = state;
  const cents = Math.floor(((today.entryIncomeCents + today.snackIncomeCents) * achievementBonusOf(state)) / 100);
  earn(state, cents - today.bonusCents);
  today.bonusCents = cents;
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

/** Les coûts ne prennent jamais plus qu'une part des recettes : une journée ne peut pas faire perdre d'argent. */
export const cappedCostsOf = (costCents: number, incomeCents: number): number =>
  Math.min(costCents, Math.floor((incomeCents * balance.maxCostPercent) / 100));

/** Dépense obligatoire du soir. Renvoie le montant payé. */
export function payDailyCosts(state: GameState, fullCostCents: number): number {
  const cents = cappedCostsOf(fullCostCents, incomeOf(state.today));
  state.finance.cashCents -= cents;
  return cents;
}
