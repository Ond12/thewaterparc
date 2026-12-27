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
