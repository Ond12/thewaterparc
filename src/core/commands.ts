import { isModelId, maxLevelOf, type ModelId } from "./catalog.ts";
import { isDifficulty, type Difficulty } from "./difficulty.ts";
import type { Emit } from "./events.ts";
import { VARIABLES, SPEEDS, type GameState, type Speed, type Variable } from "./state.ts";
import { build, hasChangingRooms, sell, upgrade } from "./systems/building.ts";
import { setCash, setEntryPrice, setSnackPrice } from "./systems/finance.ts";
import { startDay } from "./systems/time.ts";
import { setVariable } from "./systems/visitors.ts";

/** Ce que le joueur peut faire. */
export type Command =
  | { type: "startDay" }
  | { type: "setSpeed"; speed: Speed }
  | { type: "setPrice"; item: "entry" | "snack"; cents: number }
  | { type: "build"; model: ModelId }
  | { type: "upgrade"; building: number }
  | { type: "sell"; building: number };

/** Réservé aux tests : le jeu final n'appelle jamais ces commandes. */
export type AdminCommand =
  | { type: "setCash"; cents: number }
  | { type: "finishDay" }
  | { type: "setVariable"; variable: Variable; on: boolean }
  | { type: "setDifficulty"; difficulty: Difficulty };

export type RefusalReason =
  | "alreadyOpen"
  | "notOpen"
  | "noChangingRooms"
  | "invalidSpeed"
  | "invalidAmount"
  | "unknownModel"
  | "unknownBuilding"
  | "maxLevel"
  | "notEnoughCash"
  | "unknownVariable"
  | "unknownDifficulty";
export type Result = { ok: true } | { ok: false; reason: RefusalReason };

const OK: Result = { ok: true };
const result = (done: boolean, reason: RefusalReason): Result => (done ? OK : { ok: false, reason });

export function applyCommand(state: GameState, command: Command, emit: Emit): Result {
  switch (command.type) {
    case "startDay":
      if (state.clock.phase !== "open" && !hasChangingRooms(state)) return result(false, "noChangingRooms");
      return result(startDay(state, emit), "alreadyOpen");
    case "setSpeed":
      if (!SPEEDS.includes(command.speed)) return result(false, "invalidSpeed");
      state.clock.speed = command.speed;
      return OK;
    case "setPrice":
      return result(
        command.item === "entry" ? setEntryPrice(state, command.cents) : setSnackPrice(state, command.cents),
        "invalidAmount",
      );
    case "build":
      if (!isModelId(command.model)) return result(false, "unknownModel");
      return result(build(state, command.model, emit), "notEnoughCash");
    case "upgrade": {
      const building = state.buildings.find(({ id }) => id === command.building);
      if (!building) return result(false, "unknownBuilding");
      if (building.level >= maxLevelOf(building.model)) return result(false, "maxLevel");
      return result(upgrade(state, building, emit), "notEnoughCash");
    }
    case "sell":
      return result(sell(state, command.building, emit), "unknownBuilding");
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
    case "setVariable":
      if (!VARIABLES.includes(command.variable)) return result(false, "unknownVariable");
      setVariable(state, command.variable, command.on);
      return OK;
    case "setDifficulty":
      if (!isDifficulty(command.difficulty)) return result(false, "unknownDifficulty");
      state.difficulty = command.difficulty;
      return OK;
  }
}
