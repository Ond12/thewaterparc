import { isModelId, MAX_LEVEL } from "./catalog.ts";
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
  const current = migrate(data);
  if (!isGameState(current)) throw new SaveError("invalid");
  return current;
}

/** Convertit une ancienne partie au format actuel, une version à la fois. */
function migrate(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 1) return { ...data, version: 2, buildings: [], nextBuildingId: 1 };
  return data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGameState(data: Record<string, unknown>): data is GameState {
  const { version, seed, rng, clock, finance, buildings, nextBuildingId } = data;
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
    (entryPriceCents as number) >= 0 &&
    Number.isSafeInteger(nextBuildingId) &&
    areBuildings(buildings, nextBuildingId as number)
  );
}

function areBuildings(list: unknown, nextId: number): boolean {
  if (!Array.isArray(list)) return false;
  // Les numéros sont donnés dans l'ordre d'achat : ils sont donc croissants, et tous sous le prochain.
  let previous = 0;
  for (const item of list) {
    if (!isRecord(item) || !isModelId(item.model)) return false;
    const { id, level } = item as { id: number; level: number };
    if (!Number.isSafeInteger(id) || id <= previous) return false;
    if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return false;
    previous = id;
  }
  return nextId > previous;
}

function isTickOf(phase: unknown, tick: number): boolean {
  if (!(PHASES as readonly unknown[]).includes(phase)) return false;
  if (phase === "preparation") return tick === 0;
  if (phase === "open") return tick >= 0 && tick < TICKS_PER_DAY;
  return tick === TICKS_PER_DAY;
}
