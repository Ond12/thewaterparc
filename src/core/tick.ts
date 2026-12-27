import type { Emit } from "./events.ts";
import type { GameState } from "./state.ts";
import { payDailyCosts } from "./systems/finance.ts";
import { advanceClock, closeDay, isClosingTime } from "./systems/time.ts";

/** Un tour de simulation. L'ordre des systèmes est fixé ici, et seulement ici. */
export function runTick(state: GameState, emit: Emit): void {
  advanceClock(state);
  if (isClosingTime(state)) closeDay(state, payDailyCosts(state), emit);
}
