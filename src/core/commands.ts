import { CHARGE_TICKS, isAnimationId, type AnimationId } from "./animations.ts";
import { isAttraction, isModelId, maxLevelOf, MIN_LEVEL, type ModelId } from "./catalog.ts";
import type { Emit } from "./events.ts";
import { isJob, type Job } from "./staff.ts";
import { isPearlKind, MAX_STARS, pearlStageOf, starBlockOf, type PearlKind, type StarBlock } from "./pearls.ts";
import { canStartSeason, firstSeason, isThemeId, type ThemeId } from "./season.ts";
import { closureOf } from "./places.ts";
import { VARIABLES, SPEEDS, type GameState, type Speed, type Variable } from "./state.ts";
import { updateAchievements } from "./systems/achievements.ts";
import { BUFF_KEYS, FORCED, type BuffKey, type ForcedBuff } from "./buffs.ts";
import { addBuffDays, forceBuff, resetBuffs } from "./systems/buffs.ts";
import { launchAnimation } from "./systems/animations.ts";
import { build, hasChangingRooms, sell, upgrade } from "./systems/building.ts";
import { setCash } from "./systems/finance.ts";
import { greet } from "./systems/greeting.ts";
import { updateGoals } from "./systems/goals.ts";
import { breakDown, canBreakDown, clearMaintenance, giveHelp, helpNeededBy, restoreEverything, soil } from "./systems/maintenance.ts";
import { addStar, pickPearl, setOyster } from "./systems/pearls.ts";
import { startSeason, updateSeason } from "./systems/season.ts";
import { fire, hire } from "./systems/staff.ts";
import { fillGreeting, offerGesture, setAchievements, setGoals, setLevel, setStat } from "./systems/testing.ts";
import { catchTip, offerTip } from "./systems/tips.ts";
import { startDay } from "./systems/time.ts";
import { finishGesture, skipTraining, startTraining } from "./systems/training.ts";
import { setVariable } from "./systems/visitors.ts";
import { setWeather } from "./systems/weather.ts";
import { GESTURE_TRIES, MAX_STAT_LEVEL, isStatId, isTrainingKind, trainingBlockOf, type StatId, type TrainingBlock, type TrainingKind } from "./training.ts";
import { isWeatherId, type WeatherId } from "./weather.ts";

/** Ce que le joueur peut faire. */
export type Command =
  | { type: "startDay" }
  | { type: "setSpeed"; speed: Speed }
  | { type: "build"; model: ModelId }
  | { type: "upgrade"; building: number }
  | { type: "sell"; building: number }
  | { type: "hire"; job: Job }
  | { type: "fire"; job: Job }
  | { type: "launchAnimation"; kind: AnimationId }
  | { type: "catchTip" }
  /** Fait entrer une personne de la file de l'entrée. */
  | { type: "greet" }
  | { type: "help"; building: number }
  | { type: "startTraining"; stat: StatId; kind: TrainingKind }
  /** Essais réussis du geste d'adresse, 0 pour s'en passer. */
  | { type: "finishGesture"; hits: number }
  /** Cueille la perle. Avant qu'elle soit mûre, elle peut être perdue. */
  | { type: "pickPearl" }
  /** Paie en perles une étoile de plus sur une attraction ou un service. */
  | { type: "addStar"; building: number }
  /** Ferme le parc et en ouvre un autre, avec un bonus sur les recettes. */
  | { type: "startSeason"; theme: ThemeId };

/** Réservé aux tests : le jeu final n'appelle jamais ces commandes. */
export type AdminCommand =
  | { type: "setCash"; cents: number }
  | { type: "finishDay" }
  | { type: "chargeAnimations" }
  | { type: "offerTip"; golden?: boolean }
  | { type: "skipTraining" }
  | { type: "addBuffDays"; days: number }
  | { type: "setWeather"; kind: WeatherId }
  | { type: "breakDown"; building: number }
  | { type: "soil"; building: number }
  /** Pose, change de niveau ou retire (null) un élément, sans payer. */
  | { type: "setLevel"; model: ModelId; level: number | null }
  /** Répare et nettoie tout. */
  | { type: "restore" }
  | { type: "readyHelp" }
  | { type: "setStat"; stat: StatId; level: number }
  /** Un chef revient de formation : son geste d'adresse attend. */
  | { type: "offerGesture"; stat: StatId }
  | { type: "resetBuffs" }
  /** Un buff toujours actif (on), jamais actif (off), ou normal (null). */
  | { type: "forceBuff"; buff: BuffKey; mode: ForcedBuff | null }
  /** Remplit la file de l'entrée. Avec `family`, le prochain accueil est une famille. */
  | { type: "fillGreeting"; family: boolean }
  /** L'huître porte cette perle, mûre ou seulement cueillable. */
  | { type: "setOyster"; kind: PearlKind; ripe: boolean }
  | { type: "setPearls"; count: number }
  | { type: "setStars"; model: ModelId; stars: number }
  | { type: "setAchievements"; all: boolean }
  | { type: "setGoals"; all: boolean }
  /** Meilleur prix d'entrée de la saison, comme s'il avait été atteint. */
  | { type: "setSeasonBest"; cents: number }
  /** Garde le parc, mais oublie les saisons passées, leur bonus et leur thème. */
  | { type: "resetSeasons" }
  | { type: "setVariable"; variable: Variable; on: boolean };

export type RefusalReason =
  | "alreadyOpen"
  | "unknownBuff"
  | "notOpen"
  | "noChangingRooms"
  | "invalidSpeed"
  | "invalidAmount"
  | "invalidDays"
  | "unknownModel"
  | "alreadyOwned"
  | "unknownBuilding"
  | "maxLevel"
  | "invalidLevel"
  | "notEnoughCash"
  | "unknownVariable"
  | "unknownJob"
  | "staffFull"
  | "nobodyToFire"
  | "alreadyClosed"
  | "neverBreaks"
  | "variableOff"
  | "unknownAnimation"
  | "animationNotReady"
  | "noAttraction"
  | "noTip"
  | "tipAlreadyThere"
  | "nobodyWaiting"
  | "nothingToFix"
  | "helpNotReady"
  | "unknownWeather"
  | "unknownTraining"
  | "noGesture"
  | "invalidHits"
  | "unknownTheme"
  | "seasonNotReady"
  | "pearlNotReady"
  | "unknownPearl"
  | StarBlock
  | TrainingBlock;
export type Result = { ok: true } | { ok: false; reason: RefusalReason };

const OK: Result = { ok: true };
const result = (done: boolean, reason: RefusalReason): Result => (done ? OK : { ok: false, reason });

export function applyCommand(state: GameState, command: Command, emit: Emit): Result {
  const answer = execute(state, command, emit);
  if (!answer.ok) return answer;
  updateGoals(state, emit);
  updateAchievements(state, emit);
  updateSeason(state, emit);
  return answer;
}

function execute(state: GameState, command: Command, emit: Emit): Result {
  switch (command.type) {
    case "startDay":
      if (state.clock.phase !== "open" && !hasChangingRooms(state)) return result(false, "noChangingRooms");
      return result(startDay(state, emit), "alreadyOpen");
    case "setSpeed":
      if (!SPEEDS.includes(command.speed)) return result(false, "invalidSpeed");
      state.clock.speed = command.speed;
      return OK;
    case "build":
      if (!isModelId(command.model)) return result(false, "unknownModel");
      if (state.buildings.some(({ model }) => model === command.model)) return result(false, "alreadyOwned");
      return result(build(state, command.model, emit), "notEnoughCash");
    case "upgrade": {
      const building = state.buildings.find(({ id }) => id === command.building);
      if (!building) return result(false, "unknownBuilding");
      if (building.level >= maxLevelOf(building.model)) return result(false, "maxLevel");
      return result(upgrade(state, building, emit), "notEnoughCash");
    }
    case "sell":
      return result(sell(state, command.building, emit), "unknownBuilding");
    case "hire":
      if (!isJob(command.job)) return result(false, "unknownJob");
      return result(hire(state, command.job, emit), "staffFull");
    case "fire":
      if (!isJob(command.job)) return result(false, "unknownJob");
      return result(fire(state, command.job, emit), "nobodyToFire");
    case "launchAnimation":
      if (!isAnimationId(command.kind)) return result(false, "unknownAnimation");
      if (!state.buildings.some(({ model }) => isAttraction(model))) return result(false, "noAttraction");
      return result(launchAnimation(state, command.kind, emit), "animationNotReady");
    case "catchTip":
      return result(catchTip(state, emit), "noTip");
    case "greet":
      if (!hasChangingRooms(state)) return result(false, "noChangingRooms");
      if (!state.buildings.some(({ model }) => isAttraction(model))) return result(false, "noAttraction");
      return result(greet(state, emit), "nobodyWaiting");
    case "help": {
      const building = state.buildings.find(({ id }) => id === command.building);
      if (!building) return result(false, "unknownBuilding");
      if (state.clock.phase !== "open") return result(false, "notOpen");
      if (!helpNeededBy(building)) return result(false, "nothingToFix");
      if (state.help.waitTicks > 0) return result(false, "helpNotReady");
      giveHelp(state, building, emit);
      return OK;
    }
    case "startTraining": {
      if (!isStatId(command.stat) || !isTrainingKind(command.kind)) return result(false, "unknownTraining");
      const block = trainingBlockOf(state, command.stat);
      if (block) return result(false, block);
      startTraining(state, command.stat, command.kind, emit);
      return OK;
    }
    case "finishGesture":
      if (!Number.isInteger(command.hits) || command.hits < 0 || command.hits > GESTURE_TRIES) return result(false, "invalidHits");
      if (!state.training.returned) return result(false, "noGesture");
      finishGesture(state, command.hits, emit);
      return OK;
    case "pickPearl":
      if (!state.variables.pearls) return result(false, "variableOff");
      if (pearlStageOf(state) === "growing") return result(false, "pearlNotReady");
      pickPearl(state, emit);
      return OK;
    case "addStar": {
      const building = state.buildings.find(({ id }) => id === command.building);
      if (!building) return result(false, "unknownBuilding");
      const block = starBlockOf(state, building.model);
      if (block) return result(false, block);
      addStar(state, building.model, emit);
      return OK;
    }
    case "startSeason":
      if (!isThemeId(command.theme)) return result(false, "unknownTheme");
      if (!state.variables.seasons) return result(false, "variableOff");
      if (!canStartSeason(state)) return result(false, "seasonNotReady");
      startSeason(state, command.theme, emit);
      return OK;
  }
}

export function applyAdminCommand(state: GameState, command: AdminCommand, tick: () => void, emit: Emit): Result {
  switch (command.type) {
    case "setCash":
      return result(setCash(state, command.cents), "invalidAmount");
    case "finishDay":
      if (state.clock.phase !== "open") return result(false, "notOpen");
      // On joue les tours restants au lieu de sauter l'horloge : le résultat est celui d'une vraie journée.
      while (state.clock.phase === "open") tick();
      return OK;
    case "chargeAnimations":
      state.animations.chargeTicks = CHARGE_TICKS;
      return OK;
    case "offerTip":
      if (state.tips.offered) return result(false, "tipAlreadyThere");
      offerTip(state, command.golden === true, emit);
      return OK;
    case "skipTraining":
      if (!state.variables.training) return result(false, "variableOff");
      skipTraining(state, emit);
      return OK;
    case "addBuffDays":
      if (!Number.isSafeInteger(command.days) || command.days < 1 || command.days > 1_000) return result(false, "invalidDays");
      if (!state.variables.buffs) return result(false, "variableOff");
      addBuffDays(state, command.days, emit);
      return OK;
    case "setWeather":
      if (!isWeatherId(command.kind)) return result(false, "unknownWeather");
      if (!state.variables.weather) return result(false, "variableOff");
      setWeather(state, command.kind);
      return OK;
    case "breakDown":
    case "soil": {
      const building = state.buildings.find(({ id }) => id === command.building);
      if (!building) return result(false, "unknownBuilding");
      if (command.type === "breakDown" && !canBreakDown(state, building)) return result(false, "neverBreaks");
      if (!state.variables[command.type === "soil" ? "cleanliness" : "breakdowns"]) return result(false, "variableOff");
      if (closureOf(building)) return result(false, "alreadyClosed");
      if (command.type === "breakDown") breakDown(state, building, emit);
      else soil(state, building, 100, emit);
      return OK;
    }
    case "setLevel": {
      const { model, level } = command;
      if (!isModelId(model)) return result(false, "unknownModel");
      if (level !== null && !(Number.isInteger(level) && level >= MIN_LEVEL && level <= maxLevelOf(model))) return result(false, "invalidLevel");
      setLevel(state, model, level);
      return OK;
    }
    case "restore":
      restoreEverything(state, emit);
      return OK;
    case "readyHelp":
      state.help.waitTicks = 0;
      return OK;
    case "setStat":
      if (!isStatId(command.stat)) return result(false, "unknownTraining");
      if (!Number.isInteger(command.level) || command.level < 0 || command.level > MAX_STAT_LEVEL) return result(false, "invalidLevel");
      setStat(state, command.stat, command.level);
      return OK;
    case "offerGesture":
      if (!isStatId(command.stat)) return result(false, "unknownTraining");
      if (!state.variables.training) return result(false, "variableOff");
      offerGesture(state, command.stat, emit);
      return OK;
    case "resetBuffs":
      resetBuffs(state, emit);
      return OK;
    case "forceBuff":
      if (!BUFF_KEYS.includes(command.buff) || !(command.mode === null || FORCED.includes(command.mode))) return result(false, "unknownBuff");
      if (!state.variables.buffs) return result(false, "variableOff");
      forceBuff(state, command.buff, command.mode, emit);
      return OK;
    case "fillGreeting":
      fillGreeting(state, command.family);
      return OK;
    case "setOyster":
      if (!isPearlKind(command.kind)) return result(false, "unknownPearl");
      if (!state.variables.pearls) return result(false, "variableOff");
      setOyster(state, command.kind, command.ripe, emit);
      return OK;
    case "setPearls":
      if (!Number.isSafeInteger(command.count) || command.count < 0) return result(false, "invalidAmount");
      state.pearls.held = command.count;
      return OK;
    case "setStars":
      if (!isModelId(command.model)) return result(false, "unknownModel");
      if (!Number.isInteger(command.stars) || command.stars < 0 || command.stars > MAX_STARS) return result(false, "invalidLevel");
      state.pearls.stars[command.model] = command.stars;
      return OK;
    case "setAchievements":
      setAchievements(state, command.all);
      return OK;
    case "setGoals":
      setGoals(state, command.all);
      return OK;
    case "setSeasonBest":
      if (!Number.isSafeInteger(command.cents) || command.cents < 0) return result(false, "invalidAmount");
      state.season.bestCents = command.cents;
      return OK;
    case "resetSeasons":
      state.season = { ...firstSeason(), pastDays: state.season.pastDays };
      return OK;
    case "setVariable":
      if (!VARIABLES.includes(command.variable)) return result(false, "unknownVariable");
      setVariable(state, command.variable, command.on);
      if (!command.on && (command.variable === "cleanliness" || command.variable === "breakdowns")) clearMaintenance(state, command.variable);
      return OK;
  }
}
