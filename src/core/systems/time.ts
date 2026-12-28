import type { DayReport, Emit } from "../events.ts";
import { restoreOvernight } from "./maintenance.ts";
import { emptyDay, TICKS_PER_DAY, type GameState } from "../state.ts";
import { advanceWeather } from "./weather.ts";

/** Ouvre le parc. Depuis le bilan, passe d'abord au jour suivant. */
export function startDay(state: GameState, emit: Emit): boolean {
  const { clock } = state;
  if (clock.phase === "open") return false;
  if (clock.phase === "report") {
    clock.day += 1;
    state.yesterday = state.today;
    restoreOvernight(state);
  }
  clock.tick = 0;
  clock.phase = "open";
  state.today = { ...emptyDay(), staff: { ...state.staff } };
  state.buffs.lostToday = [];
  emit({ type: "dayStarted", day: clock.day });
  return true;
}

export function advanceClock(state: GameState): void {
  state.clock.tick += 1;
}

export function isClosingTime(state: GameState): boolean {
  return state.clock.tick >= TICKS_PER_DAY;
}

export function closeDay(state: GameState, report: DayReport, emit: Emit): void {
  state.clock.phase = "report";
  advanceWeather(state, emit);
  emit({ type: "dayEnded", report });
}
