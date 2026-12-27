import goals from "../catalog/goals.json" with { type: "json" };
import { isAttraction, type ModelId } from "./catalog.ts";
import type { Job } from "./staff.ts";
import type { DeepReadonly, GameState } from "./state.ts";

export type Goal = { rewardCents: number } & (
  | { kind: "own"; model: ModelId }
  | { kind: "hire"; job: Job }
  | { kind: "attractions"; count: number }
  | { kind: "level"; level: number }
  | { kind: "visitors"; count: number }
  | { kind: "rating"; rating: number }
);
export type GoalId = keyof typeof goals;

/** Dans l'ordre où le joueur les découvre. */
export const GOALS = Object.keys(goals) as GoalId[];

export const goalOf = (id: GoalId): Goal => (goals as Record<GoalId, Goal>)[id];

export const isGoalId = (value: unknown): value is GoalId => typeof value === "string" && Object.hasOwn(goals, value);

export type GoalProgress = { value: number; target: number };

export function goalProgressOf(state: DeepReadonly<GameState>, id: GoalId): GoalProgress {
  const { buildings, clock, history, today } = state;
  const goal = goalOf(id);
  const attractions = buildings.filter(({ model }) => isAttraction(model));
  switch (goal.kind) {
    case "own":
      return { value: buildings.some(({ model }) => model === goal.model) ? 1 : 0, target: 1 };
    case "hire":
      return { value: Math.min(1, state.staff[goal.job]), target: 1 };
    case "attractions":
      return { value: new Set(attractions.map(({ model }) => model)).size, target: goal.count };
    case "level":
      return { value: Math.max(0, ...attractions.map(({ level }) => level)), target: goal.level };
    case "visitors": {
      // Au bilan du soir, le jour est déjà dans l'historique.
      const ongoing = clock.phase === "report" ? 0 : today.arrivals;
      return { value: history.reduce((sum, day) => sum + (day.visitors ?? 0), ongoing), target: goal.count };
    }
    case "rating":
      return { value: history.reduce((best, day) => Math.max(best, day.rating ?? 0), 0), target: goal.rating };
  }
}

/** Objectifs pas encore atteints, dans l'ordre. */
export const pendingGoalsOf = (state: DeepReadonly<GameState>): GoalId[] =>
  GOALS.filter((id) => !state.goals.includes(id));
