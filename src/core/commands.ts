import type { Emit } from "./events.ts";
import { SPEEDS, type GameState, type Speed } from "./state.ts";
import { setCash, setEntryPrice } from "./systems/finance.ts";
import { startDay } from "./systems/time.ts";

/** Ce que le joueur peut faire. */
export type Command =
  | { type: "startDay" }
  | { type: "setSpeed"; speed: Speed }
  | { type: "setPrice"; item: "entry"; cents: number };

/** Réservé aux tests : le jeu final n'appelle jamais ces commandes. */
export type AdminCommand =
  | { type: "setCash"; cents: number }
  | { type: "finishDay" };

export type RefusalReason = "alreadyOpen" | "notOpen" | "invalidSpeed" | "invalidAmount";
export type Result = { ok: true } | { ok: false; reason: RefusalReason };

const OK: Result = { ok: true };
const result = (done: boolean, reason: RefusalReason): Result => (done ? OK : { ok: false, reason });

export function applyCommand(state: GameState, command: Command, emit: Emit): Result {
  switch (command.type) {
    case "startDay":
      return result(startDay(state, emit), "alreadyOpen");
    case "setSpeed":
      if (!SPEEDS.includes(command.speed)) return result(false, "invalidSpeed");
      state.clock.speed = command.speed;
      return OK;
    case "setPrice":
      return result(setEntryPrice(state, command.cents), "invalidAmount");
  }
}

export function applyAdminCommand(state: GameState, command: AdminCommand, tick: () => void): Result {
  switch (command.type) {
    case "setCash":
      return result(setCash(state, command.cents), "invalidAmount");
    case "finishDay":
      if (state.clock.phase !== "open") return result(false, "notOpen");
      // On joue les tours restants au lieu de sauter l'horloge : le résultat est celui d'une vraie journée.
      while (state.clock.phase === "open") tick();
      return OK;
  }
}
