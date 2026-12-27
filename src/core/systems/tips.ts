import settings from "../../catalog/tips.json" with { type: "json" };
import type { Emit } from "../events.ts";
import { TICKS_PER_DAY, type GameState } from "../state.ts";
import { tipValueOf } from "../tips.ts";
import { earn } from "./finance.ts";

/**
 * Un visiteur content laisse un pourboire en partant, si l'attente est finie. Un seul à la fois.
 * L'attente et le pourboire s'écoulent seulement quand le parc est ouvert. `ratings` : les notes des départs de ce tour.
 */
export function updateTips(state: GameState, ratings: readonly number[], emit: Emit): void {
  const { tips } = state;
  if (tips.waitTicks > 0) tips.waitTicks -= 1;
  if (!tips.offered) {
    if (tips.waitTicks === 0 && ratings.some((rating) => rating >= settings.minRating)) offerTip(state, emit);
    return;
  }
  tips.offered.ticksLeft -= 1;
  if (tips.offered.ticksLeft > 0) return;
  state.tips = nextWait();
  emit({ type: "tipLost" });
}

export function offerTip(state: GameState, emit: Emit): void {
  const cents = tipValueOf(state);
  state.tips = { waitTicks: 0, offered: { cents, ticksLeft: settings.staysDays * TICKS_PER_DAY } };
  emit({ type: "tipOffered", cents });
}

/** Cet argent ne compte pas dans les recettes du jour. */
export function catchTip(state: GameState, emit: Emit): boolean {
  const { offered } = state.tips;
  if (!offered) return false;
  earn(state, offered.cents);
  state.records.tips += 1;
  state.records.earnedCents += offered.cents;
  state.tips = nextWait();
  emit({ type: "tipCaught", cents: offered.cents });
  return true;
}

const nextWait = (): GameState["tips"] => ({ waitTicks: Math.round(settings.waitDays * TICKS_PER_DAY), offered: null });
