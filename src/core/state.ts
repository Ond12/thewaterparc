import animationSettings from "../catalog/animations.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import greetingSettings from "../catalog/greeting.json" with { type: "json" };
import { newRecords, type AchievementId, type Records } from "./achievements.ts";
import type { AnimationId } from "./animations.ts";
import { newBuffs, type BuffId, type ForcedBuff } from "./buffs.ts";
import { NEEDS, type ModelId, type Need } from "./catalog.ts";
import type { GoalId } from "./goals.ts";
import { newPearls, type Pearls } from "./pearls.ts";
import { firstSeason, type ThemeId } from "./season.ts";
import { isSeed } from "./lib/random.ts";
import { noStaff, type Staff } from "./staff.ts";
import { newTraining, type Training } from "./training.ts";
import { newWeather, type WeatherState } from "./weather.ts";

export const SAVE_VERSION = 33;
/** Durée réelle d'un tour à la vitesse normale : une journée dure 5,6 secondes. */
export const TICK_MS = 3.125;
export const TICKS_PER_DAY = balance.ticksPerDay;

export const PHASES = ["preparation", "open", "report"] as const;
export type Phase = (typeof PHASES)[number];

export const SPEEDS = [0, 0.125, 1, 2, 4, 8] as const;
export type Speed = (typeof SPEEDS)[number];

export type Building = {
  id: number;
  model: ModelId;
  /** De `MIN_LEVEL` à `maxLevelOf(model)`. */
  level: number;
  /** De 0 à 100 (impeccable). */
  cleanliness: number;
  /** Fermé pour saleté, jusqu'à ce qu'il soit assez propre. */
  tooDirty: boolean;
  /** De 0 (neuf) à 100. Une attraction usée risque la panne. */
  wear: number;
  /** Travail restant pour réparer la panne, ou null si tout marche. */
  repairTicks: number | null;
};

/** Un élément neuf. */
export const newBuilding = (id: number, model: ModelId, level: number): Building => ({
  id,
  model,
  level,
  cleanliness: 100,
  tooDirty: false,
  wear: 0,
  repairTicks: null,
});

/** Ce que fait un visiteur. Les files et les places occupées se déduisent d'ici, sans copie ailleurs. */
export type Activity =
  | { kind: "idle" }
  | { kind: "walking"; building: number; ticksLeft: number }
  | { kind: "queueing"; building: number; since: number }
  | { kind: "using"; building: number; ticksLeft: number }
  | { kind: "strolling"; ticksLeft: number }
  | { kind: "leaving"; ticksLeft: number };

export const COMPLAINTS = [...NEEDS, "queue", "dirt", "breakdown"] as const;
export type Complaint = (typeof COMPLAINTS)[number];

export type Visitor = {
  id: number;
  /** De 0 (comblé) à 100 (urgent). */
  needs: Record<Need, number>;
  /** De 0 à 100, devient une note de 1 à 5 au départ. */
  satisfaction: number;
  activity: Activity;
  /** Tour du jour où il commence à partir. */
  leaveAt: number;
  /** Dernier élément utilisé : il attire moins juste après. */
  lastBuilding: number | null;
  /** Nombre de tours passés à souffrir de chaque problème. */
  complaints: Record<Complaint, number>;
};

/** Ce que le panneau admin peut couper chez les visiteurs, pour tester chaque variable séparément. */
export const VARIABLES = ["satisfaction", ...NEEDS, "queues", "walking", "reputation", "lifeguards", "cleanliness", "breakdowns", "effects", "weather", "buffs", "training", "seasons", "pearls"] as const;
export type Variable = (typeof VARIABLES)[number];

export const allVariablesOn = (): Record<Variable, boolean> => ({
  satisfaction: true,
  fun: true,
  hunger: true,
  rest: true,
  hygiene: true,
  queues: true,
  walking: true,
  reputation: true,
  lifeguards: true,
  cleanliness: true,
  breakdowns: true,
  effects: true,
  weather: true,
  buffs: true,
  training: true,
  seasons: true,
  pearls: true,
});

/** Ce qui s'est passé dans un élément du parc pendant une journée. Les durées sont en tours. */
export type PlaceStats = {
  visits: number;
  /** Visiteurs lassés d'attendre, partis de la file. */
  gaveUp: number;
  /** Somme des attentes, abandons compris. */
  waitTicks: number;
  longestWaitTicks: number;
  longestQueue: number;
  /** Tours où au moins une personne attend. */
  queueTicks: number;
  /** Tours d'ouverture, places occupées et places disponibles, cumulés. */
  openTicks: number;
  usedTicks: number;
  seatTicks: number;
  incomeCents: number;
  /** Tours de fermeture, selon la cause. */
  dirtyTicks: number;
  brokenTicks: number;
};

export const emptyPlace = (): PlaceStats => ({
  visits: 0,
  gaveUp: 0,
  waitTicks: 0,
  longestWaitTicks: 0,
  longestQueue: 0,
  queueTicks: 0,
  openTicks: 0,
  usedTicks: 0,
  seatTicks: 0,
  incomeCents: 0,
  dirtyTicks: 0,
  brokenTicks: 0,
});

/** Bilan d'un jour terminé. Null : chiffre inconnu, car le jour a été joué avant qu'on le garde, ou sans aucune note. */
export type DayRecord = {
  resultCents: number | null;
  visitors: number | null;
  rating: number | null;
};

export type DayStats = {
  arrivals: number;
  departures: number;
  ratingSum: number;
  entryIncomeCents: number;
  snackIncomeCents: number;
  /** Ajouté aux recettes par les succès et les buffs, déjà versé. */
  bonusCents: number;
  /** Fraction de centime de bonus pas encore versée, en dix-millièmes. */
  bonusRest: number;
  /** Salaires payés à la fermeture, ou null tant qu'ils ne le sont pas. */
  dailyCostCents: number | null;
  /** Plainte principale de chaque visiteur parti mécontent de quelque chose. */
  complaints: Record<Complaint, number>;
  /** Visiteurs partis affamés. */
  hungry: number;
  /** Par numéro d'élément. */
  places: Record<number, PlaceStats>;
  /** Employés présents ce jour-là, au plus fort de la journée : tous sont payés. */
  staff: Staff;
  /** Tours de travail cumulés par métier. La surveillance ne se mesure pas ainsi. */
  work: Staff;
};

export const noComplaints = (): Record<Complaint, number> => ({
  fun: 0,
  hunger: 0,
  rest: 0,
  hygiene: 0,
  queue: 0,
  dirt: 0,
  breakdown: 0,
});

export const emptyDay = (): DayStats => ({
  arrivals: 0,
  departures: 0,
  ratingSum: 0,
  entryIncomeCents: 0,
  snackIncomeCents: 0,
  bonusCents: 0,
  bonusRest: 0,
  dailyCostCents: null,
  complaints: noComplaints(),
  hungry: 0,
  places: {},
  staff: noStaff(),
  work: noStaff(),
});

/** Une partie commence avec la jauge pleine : le joueur découvre tout de suite les animations. */
export const newAnimations = (): GameState["animations"] => ({
  chargeTicks: animationSettings.chargeDays * TICKS_PER_DAY,
  running: null,
});

/** Pourboires et coup de main, disponibles tout de suite. */
export const newActions = (): Pick<GameState, "tips" | "help"> => ({ tips: { waitTicks: 0, offered: null }, help: { waitTicks: 0 } });

/** La file de l'entrée est déjà là au début. */
export const newGreeting = (): GameState["greeting"] => ({
  waiting: greetingSettings.startWaiting,
  nextTicks: Math.round(TICKS_PER_DAY / greetingSettings.arrivalsPerDay),
  streak: 0,
});

/** Toutes les données d'une partie. Uniquement des données simples : ce bloc est sauvegardé tel quel. */
export type GameState = {
  version: number;
  seed: number;
  /** Position du hasard. */
  rng: number;
  clock: {
    day: number;
    /** Tours écoulés depuis l'ouverture du jour. */
    tick: number;
    phase: Phase;
    speed: Speed;
  };
  finance: {
    /** Jamais négatif. */
    cashCents: number;
  };
  /** Attractions et services achetés, un seul de chaque, du plus ancien au plus récent. */
  buildings: Building[];
  nextBuildingId: number;
  staff: Staff;
  /** Visiteurs présents, du plus ancien au plus récent. */
  visitors: Visitor[];
  nextVisitorId: number;
  /** Chiffres du jour, remis à zéro à l'ouverture. */
  today: DayStats;
  /** Chiffres du jour précédent, ou null s'il n'y en a pas. */
  yesterday: DayStats | null;
  /** Un relevé par jour terminé depuis le jour 1. */
  history: DayRecord[];
  /** Objectifs atteints et payés. */
  goals: GoalId[];
  /** Paliers atteints pour chaque succès. */
  achievements: Partial<Record<AchievementId, number>>;
  records: Records;
  buffs: {
    /** Jours de suite sans faute. */
    days: Record<BuffId, number>;
    /** Séries arrêtées depuis l'ouverture : la journée ne compte pas pour elles. */
    lostToday: BuffId[];
    /** Réglages de test : toujours actif au maximum, ou jamais. Absent : les séries décident. */
    forced?: Partial<Record<BuffId | "modelPark", ForcedBuff>>;
  };
  animations: {
    /** Remplissage de la jauge, en tours d'ouverture. */
    chargeTicks: number;
    running: { kind: AnimationId; ticksLeft: number } | null;
  };
  tips: {
    /** Temps d'ouverture avant qu'un visiteur puisse laisser un pourboire. */
    waitTicks: number;
    /** Pourboire à attraper avant qu'il disparaisse. Un doré ne disparaît pas. */
    offered: { cents: number; golden: boolean; ticksLeft: number } | null;
  };
  /** Temps d'ouverture avant le prochain coup de main du joueur. */
  help: { waitTicks: number };
  /** L'accueil à l'entrée : chaque clic du joueur fait entrer une personne de la file. */
  greeting: {
    waiting: number;
    /** Temps d'ouverture avant la prochaine arrivée dans la file. */
    nextTicks: number;
    /** Accueils depuis la dernière famille. */
    streak: number;
  };
  weather: WeatherState;
  training: Training;
  pearls: Pearls;
  season: {
    /** 1 pour le premier parc. */
    number: number;
    /** Choisi à l'ouverture, null à la première saison. */
    theme: ThemeId | null;
    /** Meilleur prix d'entrée des saisons finies, qui donne le bonus. */
    recordCents: number;
    /** Meilleur prix d'entrée de la saison en cours. */
    bestCents: number;
    /** Jours terminés dans les saisons précédentes. */
    pastDays: number;
  };
  variables: Record<Variable, boolean>;
};

export type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

export function createState(seed: number): GameState {
  if (!isSeed(seed)) throw new RangeError("La graine doit être un entier entre 0 et 4294967295.");
  return {
    version: SAVE_VERSION,
    seed,
    rng: seed,
    clock: { day: 1, tick: 0, phase: "preparation", speed: 1 },
    finance: {
      cashCents: balance.startCashCents,
    },
    buildings: [],
    nextBuildingId: 1,
    staff: noStaff(),
    visitors: [],
    nextVisitorId: 1,
    today: emptyDay(),
    yesterday: null,
    history: [],
    goals: [],
    achievements: {},
    records: newRecords(),
    buffs: newBuffs(),
    animations: newAnimations(),
    ...newActions(),
    greeting: newGreeting(),
    weather: newWeather(seed),
    training: newTraining(),
    pearls: newPearls(seed),
    season: firstSeason(),
    variables: allVariablesOn(),
  };
}
