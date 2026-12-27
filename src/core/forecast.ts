import { TICKS_PER_DAY, type DayStats, type DeepReadonly, type GameState } from "./state.ts";
import { withoutAnimation } from "./animations.ts";
import { dailyCostsOf } from "./costs.ts";
import { cappedCostsOf } from "./systems/finance.ts";
import { attendanceOf } from "./systems/visitors.ts";

export type Forecast = { visitors: number; incomeCents: number; costCents: number; gainCents: number };

/** Part de la fréquentation gardée malgré les fermetures du dernier jour terminé. */
function openShareOf(state: DeepReadonly<GameState>, lastDay: DeepReadonly<DayStats> | null): number {
  const { attracted, base } = attendanceOf(state);
  if (!lastDay || base === 0) return 1;
  const kept = attracted.reduce((sum, { model, visitors }) => {
    const closed = state.buildings
      .filter((building) => building.model === model)
      .map(({ id }) => (lastDay.places[id]?.dirtyTicks ?? 0) + (lastDay.places[id]?.brokenTicks ?? 0));
    return sum + visitors * (1 - Math.min(...closed) / TICKS_PER_DAY);
  }, 0);
  return kept / base;
}

/** Une journée moyenne du parc tel qu'il est, sans animation. On suppose les mêmes fermetures et les mêmes dépenses au snack que le dernier jour terminé. */
export function forecastOf(state: DeepReadonly<GameState>): Forecast {
  const lastDay = state.clock.phase === "report" ? state.today : state.yesterday;
  const canOpen = state.buildings.some(({ model }) => model === "changingRooms");
  const hasSnackBar = state.buildings.some(({ model }) => model === "snackBar");
  const { expected, entryPriceCents } = attendanceOf(withoutAnimation(state));
  const visitors = canOpen ? Math.round(expected * openShareOf(state, lastDay)) : 0;
  const snackPerVisitor = hasSnackBar && lastDay && lastDay.arrivals > 0 ? lastDay.snackIncomeCents / lastDay.arrivals : 0;
  const incomeCents = Math.round(visitors * (entryPriceCents + snackPerVisitor));
  const costCents = cappedCostsOf(dailyCostsOf(state), incomeCents);
  return { visitors, incomeCents, costCents, gainCents: incomeCents - costCents };
}
