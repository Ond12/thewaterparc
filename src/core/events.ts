export type GameEvent =
  | { type: "dayStarted"; day: number }
  | { type: "dayEnded"; day: number };

export type Emit = (event: GameEvent) => void;
