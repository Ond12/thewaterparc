import type { Emit } from "../events.ts";
import { TICKS_PER_DAY, type GameState } from "../state.ts";

/** Ouvre le parc. Depuis le bilan, passe d'abord au jour suivant. */
export function startDay(state: GameState, emit: Emit): boolean {
  const { clock } = state;
  if (clock.phase === "open") return false;
  if (clock.phase === "report") clock.day += 1;
  clock.tick = 0;
  clock.phase = "open";
  emit({ type: "dayStarted", day: clock.day });
  return true;
}

export function advanceClock(state: GameState): void {
  state.clock.tick += 1;
}

export function isClosingTime(state: GameState): boolean {
  return state.clock.tick >= TICKS_PER_DAY;
}

export function closeDay(state: GameState, dailyCostCents: number, emit: Emit): void {
  state.clock.phase = "report";
  emit({ type: "dayEnded", day: state.clock.day, dailyCostCents });
}
