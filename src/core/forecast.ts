import type { DeepReadonly, GameState } from "./state.ts";
import { cappedCostsOf, dailyCostsOf } from "./systems/finance.ts";
import { attendanceOf } from "./systems/visitors.ts";

export type Forecast = { visitors: number; incomeCents: number; costCents: number; gainCents: number };

/** Une journée moyenne du parc tel qu'il est. Au snack, on suppose que chacun dépense comme le dernier jour terminé. */
export function forecastOf(state: DeepReadonly<GameState>): Forecast {
  const lastDay = state.clock.phase === "report" ? state.today : state.yesterday;
  const canOpen = state.buildings.some(({ model }) => model === "changingRooms");
  const hasSnackBar = state.buildings.some(({ model }) => model === "snackBar");
  const { expected, entryPriceCents } = attendanceOf(state);
  const visitors = canOpen ? expected : 0;
  const snackPerVisitor = hasSnackBar && lastDay && lastDay.arrivals > 0 ? lastDay.snackIncomeCents / lastDay.arrivals : 0;
  const incomeCents = Math.round(visitors * (entryPriceCents + snackPerVisitor));
  const costCents = cappedCostsOf(dailyCostsOf(state), incomeCents);
  return { visitors, incomeCents, costCents, gainCents: incomeCents - costCents };
}
