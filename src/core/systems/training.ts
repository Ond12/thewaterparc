import type { Emit } from "../events.ts";
import { JOBS } from "../staff.ts";
import type { GameState } from "../state.ts";
import { gestureBonusOf, jobOf, MAX_STAT_POINTS, statLevelOf, trainingOf, type StatId, type TrainingKind } from "../training.ts";

export function startTraining(state: GameState, stat: StatId, kind: TrainingKind, emit: Emit): void {
  state.training.running = { stat, kind, leftMs: trainingOf(kind).durationMs };
  emit({ type: "trainingStarted", stat, kind });
}

/** Laisse passer un temps réel. Le repos du chef commence à l'heure exacte de son retour, même pendant une absence. */
export function passTraining(state: GameState, realMs: number, emit: Emit): void {
  if (!state.variables.training) return;
  const { training } = state;
  for (const job of JOBS) training.restMs[job] = Math.max(0, training.restMs[job] - realMs);
  const { running } = training;
  if (!running) return;
  running.leftMs -= realMs;
  if (running.leftMs > 0) return;
  const { stat, kind, leftMs } = running;
  const { durationMs, points } = trainingOf(kind);
  training.running = null;
  training.returned = { stat, kind };
  training.restMs[jobOf(stat)] = Math.max(0, durationMs + leftMs);
  emit({ type: "trainingEnded", stat, kind, points });
  addPoints(state, stat, points, emit);
}

/** Le geste d'adresse : `hits` essais réussis. Aucun essai réussi ne coûte rien. */
export function finishGesture(state: GameState, hits: number, emit: Emit): void {
  const { stat, kind } = state.training.returned!;
  state.training.returned = null;
  const points = gestureBonusOf(kind, hits);
  emit({ type: "gestureDone", stat, hits, points });
  addPoints(state, stat, points, emit);
}

function addPoints(state: GameState, stat: StatId, points: number, emit: Emit): void {
  const before = statLevelOf(state, stat);
  state.training.points[stat] = Math.min(MAX_STAT_POINTS, state.training.points[stat] + points);
  const level = statLevelOf(state, stat);
  if (level > before) emit({ type: "statRaised", stat, level });
}

/** Pour les tests : la formation en cours se termine et tous les chefs sont reposés. */
export function skipTraining(state: GameState, emit: Emit): void {
  if (state.training.running) passTraining(state, state.training.running.leftMs, emit);
  for (const job of JOBS) state.training.restMs[job] = 0;
}
