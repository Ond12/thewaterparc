import type { Emit } from "../events.ts";
import { goalOf, goalProgressOf, pendingGoalsOf } from "../goals.ts";
import type { GameState } from "../state.ts";
import { earn } from "./finance.ts";

/** Paie une seule fois chaque objectif atteint. Cet argent ne compte pas dans les recettes du jour. */
export function updateGoals(state: GameState, emit: Emit): void {
  for (const goal of pendingGoalsOf(state)) {
    const { value, target } = goalProgressOf(state, goal);
    if (value < target) continue;
    const { rewardCents } = goalOf(goal);
    state.goals.push(goal);
    earn(state, rewardCents);
    emit({ type: "goalReached", goal, rewardCents });
  }
}
