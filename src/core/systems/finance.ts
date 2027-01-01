import balance from "../../catalog/balance.json" with { type: "json" };
import { incomeBonusOf } from "../income.ts";
import type { GameState } from "../state.ts";
import { incomeOf } from "../stats.ts";

const isAmount = (cents: number) => Number.isSafeInteger(cents);

export function sellEntry(state: GameState, priceCents: number): void {
  earn(state, priceCents);
  state.today.entryIncomeCents += priceCents;
  payBonus(state, priceCents);
}

export function sellSnack(state: GameState, priceCents: number): void {
  earn(state, priceCents);
  state.today.snackIncomeCents += priceCents;
  payBonus(state, priceCents);
}

/** Le bonus du moment s'applique à cette vente. La fraction de centime attend la vente suivante : rien ne se perd. */
function payBonus(state: GameState, priceCents: number): void {
  const { today } = state;
  const due = today.bonusRest + priceCents * Math.round(incomeBonusOf(state) * 100);
  const cents = Math.floor(due / 10_000);
  today.bonusRest = due % 10_000;
  earn(state, cents);
  today.bonusCents += cents;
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

/** Les salaires ne prennent jamais plus qu'une part des recettes : une journée ne peut pas faire perdre d'argent. */
export const cappedCostsOf = (costCents: number, incomeCents: number): number =>
  Math.min(costCents, Math.floor((incomeCents * balance.maxCostPercent) / 100));

/** Dépense obligatoire du soir. Renvoie le montant payé. */
export function payDailyCosts(state: GameState, fullCostCents: number): number {
  const cents = cappedCostsOf(fullCostCents, incomeOf(state.today));
  state.finance.cashCents -= cents;
  return cents;
}
