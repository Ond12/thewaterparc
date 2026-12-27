import { animationIn, CHARGE_TICKS, isAnimationReady, type AnimationId } from "../animations.ts";
import type { Emit } from "../events.ts";
import { TICKS_PER_DAY, type GameState } from "../state.ts";
import { restoreEverything } from "./maintenance.ts";
import { changeSatisfaction } from "./visitors.ts";

/** Lance une animation et vide la jauge. Faux si la jauge n'est pas pleine. */
export function launchAnimation(state: GameState, kind: AnimationId, emit: Emit): boolean {
  if (!isAnimationReady(state)) return false;
  const { days, satisfaction, cleans } = animationIn(state, kind);
  state.animations = { chargeTicks: 0, running: days > 0 ? { kind, ticksLeft: days * TICKS_PER_DAY } : null };
  if (kind === "show") state.records.shows += 1;
  emit({ type: "animationStarted", kind });
  for (const visitor of state.visitors) changeSatisfaction(state, visitor, satisfaction);
  if (cleans) restoreEverything(state, emit);
  return true;
}

/** La jauge se remplit et l'animation s'écoule seulement quand le parc est ouvert. */
export function updateAnimations(state: GameState, emit: Emit): void {
  const { animations } = state;
  if (animations.chargeTicks < CHARGE_TICKS) {
    animations.chargeTicks += 1;
    if (animations.chargeTicks === CHARGE_TICKS) emit({ type: "animationReady" });
  }
  if (!animations.running) return;
  animations.running.ticksLeft -= 1;
  if (animations.running.ticksLeft > 0) return;
  emit({ type: "animationEnded", kind: animations.running.kind });
  animations.running = null;
}
