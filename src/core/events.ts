import type { AchievementId } from "./achievements.ts";
import type { AnimationId } from "./animations.ts";
import type { BuffId } from "./buffs.ts";
import type { ModelId } from "./catalog.ts";
import type { GoalId } from "./goals.ts";
import type { PearlKind } from "./pearls.ts";
import type { Closure } from "./places.ts";
import type { ThemeId } from "./season.ts";
import type { Job } from "./staff.ts";
import type { Complaint } from "./state.ts";
import type { StatId, TrainingKind } from "./training.ts";
import type { WeatherId } from "./weather.ts";

export type DayReport = {
  day: number;
  visitors: number;
  /** De 1 à 5, ou null si personne n'est venu. */
  averageRating: number | null;
  mainComplaint: Complaint | null;
  incomeCents: number;
  /** Salaires payés. */
  dailyCostCents: number;
  /** Salaires prévus, avant leur limite. */
  fullCostCents: number;
};

/** Ce que le parc a fait pendant que le jeu était fermé. */
export type AwayReport = {
  awayMs: number;
  /** Jours de parc, avec leur partie décimale. */
  days: number;
  visitors: number;
  incomeCents: number;
  costCents: number;
  gainCents: number;
};

export type GameEvent =
  | { type: "dayStarted"; day: number }
  | { type: "dayEnded"; report: DayReport }
  | { type: "built"; building: number; model: ModelId; costCents: number }
  | { type: "upgraded"; building: number; model: ModelId; level: number; costCents: number }
  | { type: "sold"; building: number; model: ModelId; refundCents: number; aidCents: number }
  | { type: "hired"; job: Job; count: number }
  | { type: "fired"; job: Job; count: number }
  | { type: "closed"; building: number; model: ModelId; cause: Closure }
  | { type: "reopened"; building: number; model: ModelId }
  | { type: "animationReady" }
  | { type: "animationStarted"; kind: AnimationId }
  | { type: "animationEnded"; kind: AnimationId }
  | { type: "tipOffered"; cents: number; golden: boolean }
  | { type: "tipCaught"; cents: number; golden: boolean }
  | { type: "tipLost" }
  | { type: "greeted"; cents: number; family: boolean }
  | { type: "weatherChanged"; kind: WeatherId; days: number }
  | { type: "goalReached"; goal: GoalId; rewardCents: number }
  | { type: "achievementReached"; achievement: AchievementId; tier: number }
  | { type: "buffStarted" | "buffLost"; buff: BuffId | "modelPark" }
  | { type: "trainingStarted"; stat: StatId; kind: TrainingKind }
  | { type: "trainingEnded"; stat: StatId; kind: TrainingKind; points: number }
  | { type: "gestureDone"; stat: StatId; hits: number; points: number }
  | { type: "statRaised"; stat: StatId; level: number }
  | { type: "pearlRipe"; kind: PearlKind }
  | { type: "pearlPicked"; kind: PearlKind; count: number }
  | { type: "pearlLost" }
  | { type: "starAdded"; model: ModelId; stars: number; cost: number }
  | { type: "seasonReady"; bestCents: number }
  | { type: "seasonStarted"; number: number; theme: ThemeId; bonusPercent: number }
  | { type: "cameBack"; report: AwayReport };

export type Emit = (event: GameEvent) => void;
