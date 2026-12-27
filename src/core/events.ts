import type { ModelId } from "./catalog.ts";

export type GameEvent =
  | { type: "dayStarted"; day: number }
  | { type: "dayEnded"; day: number; dailyCostCents: number }
  | { type: "built"; building: number; model: ModelId; costCents: number }
  | { type: "upgraded"; building: number; model: ModelId; level: number; costCents: number }
  | { type: "sold"; building: number; model: ModelId; refundCents: number };

export type Emit = (event: GameEvent) => void;
