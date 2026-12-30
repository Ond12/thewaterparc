import goals from "../catalog/goals.json" with { type: "json" };
import { CHARGE_TICKS } from "./animations.ts";
import { activeBuffsOf } from "./buffs.ts";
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
  /** Les premiers gestes du jeu, un par mécanique. */
  | { kind: "open" }
  | { kind: "days"; count: number }
  | { kind: "speed"; speed: number }
  /** Moins de `familyEvery` : on compte sur la série vers la prochaine famille, qui repart alors de zéro. */
  | { kind: "greet"; count: number }
  | { kind: "animation" }
  | { kind: "tips"; count: number }
  | { kind: "helps"; count: number }
  | { kind: "training" }
  | { kind: "buffs"; count: number }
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
    case "open":
      return { value: clock.phase !== "preparation" || clock.day > 1 ? 1 : 0, target: 1 };
    case "days":
      return { value: history.length, target: goal.count };
    case "speed":
      return { value: clock.speed >= goal.speed ? 1 : 0, target: 1 };
    case "greet":
      return { value: state.greeting.streak, target: goal.count };
    case "animation":
      // La jauge est pleine au début : seule une animation lancée la vide.
      return { value: state.animations.chargeTicks < CHARGE_TICKS ? 1 : 0, target: 1 };
    case "tips":
      return { value: state.records.tips, target: goal.count };
    case "helps":
      return { value: state.records.helps, target: goal.count };
    case "training": {
      const { running, returned, points } = state.training;
      return { value: running || returned || Object.values(points).some((value) => value > 0) ? 1 : 0, target: 1 };
    }
    case "buffs":
      return { value: activeBuffsOf(state).length, target: goal.count };
  }
}

/** Objectifs pas encore atteints, dans l'ordre. */
export const pendingGoalsOf = (state: DeepReadonly<GameState>): GoalId[] =>
  GOALS.filter((id) => !state.goals.includes(id));
