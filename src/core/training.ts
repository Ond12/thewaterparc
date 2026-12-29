import settings from "../catalog/training.json" with { type: "json" };
import { JOBS, type Job } from "./staff.ts";
import type { DeepReadonly, GameState } from "./state.ts";

const MS_PER_HOUR = 3_600_000;

/** Une formation dure un temps réel : elle avance aussi en pause et quand le jeu est fermé. */
export type TrainingKind = keyof typeof settings.kinds;
export const TRAINING_KINDS = Object.keys(settings.kinds) as TrainingKind[];

/** Ce qu'un chef d'équipe peut améliorer pour toute son équipe. */
export type StatId = keyof typeof settings.stats;
export const STATS = Object.keys(settings.stats) as StatId[];

export const MAX_STAT_LEVEL = settings.maxLevel;
/** Essais du geste d'adresse, au retour d'une formation. */
export const GESTURE_TRIES = settings.tries;

export const isTrainingKind = (value: unknown): value is TrainingKind => typeof value === "string" && Object.hasOwn(settings.kinds, value);
export const isStatId = (value: unknown): value is StatId => typeof value === "string" && Object.hasOwn(settings.stats, value);

export const trainingOf = (kind: TrainingKind) => {
  const { hours, points, bonus } = settings.kinds[kind];
  return { hours, durationMs: hours * MS_PER_HOUR, points, bonus };
};
export const jobOf = (stat: StatId): Job => settings.stats[stat].job as Job;
export const statsOfJob = (job: Job): StatId[] => STATS.filter((stat) => jobOf(stat) === job);

/** Points à réunir en tout pour atteindre ce niveau : 40, puis 80 de plus, puis 120 de plus… */
export const pointsForLevel = (level: number): number => (settings.pointsPerLevel * level * (level + 1)) / 2;
export const MAX_STAT_POINTS = pointsForLevel(MAX_STAT_LEVEL);

export function levelOfPoints(points: number): number {
  let level = 0;
  while (level < MAX_STAT_LEVEL && points >= pointsForLevel(level + 1)) level += 1;
  return level;
}

/** Points gagnés par le geste, selon le nombre d'essais réussis. */
export const gestureBonusOf = (kind: TrainingKind, hits: number): number => Math.round((trainingOf(kind).bonus * hits) / GESTURE_TRIES);

export type Course = { stat: StatId; kind: TrainingKind };
export type Training = {
  points: Record<StatId, number>;
  running: (Course & { leftMs: number }) | null;
  /** Formation finie : ses points sont déjà gagnés, le geste d'adresse attend. */
  returned: Course | null;
  /** Repos restant de chaque chef, en temps réel. */
  restMs: Record<Job, number>;
};

export const newTraining = (): Training => ({
  points: Object.fromEntries(STATS.map((stat) => [stat, 0])) as Record<StatId, number>,
  running: null,
  returned: null,
  restMs: Object.fromEntries(JOBS.map((job) => [job, 0])) as Record<Job, number>,
});

type ReadState = DeepReadonly<GameState>;

export const statLevelOf = ({ training }: ReadState, stat: StatId): number => levelOfPoints(training.points[stat]);

/** Force d'une stat à ce niveau : des pourcents, ou des points de satisfaction pour l'accueil. */
export const statStrengthAt = (stat: StatId, level: number): number => Math.round(settings.stats[stat].perLevel * level * 100) / 100;

/** Effet dans le parc en ce moment : aucun sans équipe, ou quand les formations sont coupées. */
export const statEffectOf = (state: ReadState, stat: StatId): number =>
  state.variables.training && state.staff[jobOf(stat)] > 0 ? statStrengthAt(stat, statLevelOf(state, stat)) : 0;

export type TrainingBlock = "variableOff" | "noChief" | "bonusWaiting" | "trainingRunning" | "chiefResting" | "maxStat";

/** Ce qui empêche de lancer une formation dans cette stat, ou null si tout est prêt. */
export function trainingBlockOf(state: ReadState, stat: StatId): TrainingBlock | null {
  const { points, returned, running, restMs } = state.training;
  if (!state.variables.training) return "variableOff";
  if (returned) return "bonusWaiting";
  if (running) return "trainingRunning";
  if (state.staff[jobOf(stat)] === 0) return "noChief";
  if (points[stat] >= MAX_STAT_POINTS) return "maxStat";
  return restMs[jobOf(stat)] > 0 ? "chiefResting" : null;
}
