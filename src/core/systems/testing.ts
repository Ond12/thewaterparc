import { achievementOf, ACHIEVEMENTS } from "../achievements.ts";
import type { ModelId } from "../catalog.ts";
import type { Emit } from "../events.ts";
import { GOALS } from "../goals.ts";
import { FAMILY_EVERY, MAX_WAITING } from "../greeting.ts";
import { newBuilding, type GameState } from "../state.ts";
import { pointsForLevel, type StatId } from "../training.ts";
import { skipTraining } from "./training.ts";
import { evacuate } from "./visitors.ts";

// Raccourcis gratuits du panneau admin : ils posent un état sans passer par le jeu, et sans rien annoncer.

/** Pose un élément à ce niveau, ou le retire avec null. */
export function setLevel(state: GameState, model: ModelId, level: number | null): void {
  const index = state.buildings.findIndex((building) => building.model === model);
  const building = state.buildings[index];
  if (level === null) {
    if (!building) return;
    state.buildings.splice(index, 1);
    evacuate(state, building.id);
  } else if (building) building.level = level;
  else state.buildings.push(newBuilding(state.nextBuildingId++, model, level));
}

export function setStat(state: GameState, stat: StatId, level: number): void {
  state.training.points[stat] = pointsForLevel(level);
}

/** Fait revenir un chef tout de suite : celui en formation, ou à défaut celui de cette stat. */
export function offerGesture(state: GameState, stat: StatId, emit: Emit): void {
  if (state.training.returned) return;
  if (state.training.running) skipTraining(state, emit);
  else state.training.returned = { stat, kind: "course" };
}

export function fillGreeting({ greeting }: GameState, family: boolean): void {
  greeting.waiting = MAX_WAITING;
  if (family) greeting.streak = FAMILY_EVERY - 1;
}

/** Tout débloquer ne paie rien. Après une remise à zéro, ce qui est déjà mérité revient aussitôt. */
export function setAchievements(state: GameState, all: boolean): void {
  state.achievements = all ? Object.fromEntries(ACHIEVEMENTS.map((id) => [id, achievementOf(id).steps.length])) : {};
}

export function setGoals(state: GameState, all: boolean): void {
  state.goals = all ? [...GOALS] : [];
}
