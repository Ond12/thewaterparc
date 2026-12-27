import type { ModelId } from "./catalog.ts";
import type { GoalId } from "./goals.ts";
import type { Complaint } from "./state.ts";

export type DayReport = {
  day: number;
  visitors: number;
  /** De 1 à 5, ou null si personne n'est venu. */
  averageRating: number | null;
  mainComplaint: Complaint | null;
  incomeCents: number;
  /** Coûts payés. */
  dailyCostCents: number;
  /** Coûts prévus, avant leur limite. */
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
  | { type: "goalReached"; goal: GoalId; rewardCents: number }
  | { type: "cameBack"; report: AwayReport };

export type Emit = (event: GameEvent) => void;
