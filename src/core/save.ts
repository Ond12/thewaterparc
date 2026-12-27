import { isSeed } from "./lib/random.ts";
import { PHASES, SAVE_VERSION, SPEEDS, TICKS_PER_DAY, type GameState } from "./state.ts";

export type SaveProblem = "unreadable" | "newerVersion" | "invalid";

export class SaveError extends Error {
  readonly problem: SaveProblem;
  constructor(problem: SaveProblem) {
    super(`Sauvegarde refusée : ${problem}`);
    this.name = "SaveError";
    this.problem = problem;
  }
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function deserialize(text: string): GameState {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveError("unreadable");
  }
  if (!isRecord(data) || !Number.isInteger(data.version)) throw new SaveError("invalid");
  if ((data.version as number) > SAVE_VERSION) throw new SaveError("newerVersion");
  // Quand le format changera, les anciennes versions seront converties ici.
  if (!isGameState(data)) throw new SaveError("invalid");
  return data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGameState(data: Record<string, unknown>): data is GameState {
  const { version, seed, rng, clock, finance } = data;
  if (version !== SAVE_VERSION || !isSeed(seed) || !isSeed(rng)) return false;
  if (!isRecord(clock) || !isRecord(finance)) return false;
  const { day, tick, phase, speed } = clock;
  if (!Number.isSafeInteger(day) || (day as number) < 1) return false;
  if (!Number.isSafeInteger(tick) || !isTickOf(phase, tick as number)) return false;
  if (!(SPEEDS as readonly unknown[]).includes(speed)) return false;
  const { cashCents, entryPriceCents } = finance;
  return (
    Number.isSafeInteger(cashCents) &&
    Number.isSafeInteger(entryPriceCents) &&
    (entryPriceCents as number) >= 0
  );
}

function isTickOf(phase: unknown, tick: number): boolean {
  if (!(PHASES as readonly unknown[]).includes(phase)) return false;
  if (phase === "preparation") return tick === 0;
  if (phase === "open") return tick >= 0 && tick < TICKS_PER_DAY;
  return tick === TICKS_PER_DAY;
}
