import settings from "../catalog/achievements.json" with { type: "json" };
import { ATTRACTIONS, isAttraction, type ModelId } from "./catalog.ts";
import { MAX_STARS } from "./pearls.ts";
import type { DayRecord, DeepReadonly, GameState } from "./state.ts";
import { entryPriceOf } from "./systems/visitors.ts";

export type AchievementId = keyof typeof settings.list;
/** Dans l'ordre d'affichage, groupe par groupe. */
export const ACHIEVEMENTS = Object.keys(settings.list) as AchievementId[];
export const isAchievementId = (value: unknown): value is AchievementId => typeof value === "string" && Object.hasOwn(settings.list, value);

export const ACHIEVEMENT_GROUPS = ["building", "visitors", "money", "rating", "team", "actions", "pearls", "secret"] as const;
export type AchievementGroup = (typeof ACHIEVEMENT_GROUPS)[number];

/** Les meilleurs chiffres et les totaux de la partie, pour les succès. Ils ne servent à aucun autre calcul. */
export type Records = {
  /** Totaux, absences comprises pour les visiteurs et l'argent. L'argent gagné : résultats des jours, pourboires et accueils. */
  visitors: number;
  earnedCents: number;
  tips: number;
  shows: number;
  helps: number;
  /** Perles cueillies, puis cueillettes de perles dorées, puis cueillettes ratées car trop tôt. */
  pearls: number;
  goldenPearls: number;
  lostPearls: number;
  /** Meilleures valeurs. */
  awayMs: number;
  dayVisitors: number;
  dayGainCents: number;
  rating: number;
  rainRating: number;
  staff: number;
  /** Visiteurs du plus grand jour sans aucun point bloquant, puis du plus grand jour de canicule sans point bloquant. */
  calmVisitors: number;
  calmHeatVisitors: number;
  /** Jours de suite, jusqu'au dernier jour terminé. */
  ratingStreak: number;
  cleanStreak: number;
  soundStreak: number;
  aloneStreak: number;
};

export const newRecords = (): Records => ({
  visitors: 0,
  earnedCents: 0,
  tips: 0,
  shows: 0,
  helps: 0,
  pearls: 0,
  goldenPearls: 0,
  lostPearls: 0,
  awayMs: 0,
  dayVisitors: 0,
  dayGainCents: 0,
  rating: 0,
  rainRating: 0,
  staff: 0,
  calmVisitors: 0,
  calmHeatVisitors: 0,
  ratingStreak: 0,
  cleanStreak: 0,
  soundStreak: 0,
  aloneStreak: 0,
});

export type Measure =
  | keyof Records
  | "attractions"
  | "owned"
  | "highestLevel"
  | "lowestLevel"
  | "cashCents"
  | "entryPriceCents"
  | "days"
  | "snackLead"
  | "heldPearls"
  | "stars"
  | "fullStars";

export type Achievement = { group: AchievementGroup; measure: Measure; steps: number[]; models?: ModelId[] };

export const achievementOf = (id: AchievementId): Achievement => (settings.list as Record<AchievementId, Achievement>)[id];

/** Un succès à plusieurs étapes donne un palier à chacune : bronze, argent, or, diamant, maître, légende. */
export const TIER_COUNT = ACHIEVEMENTS.reduce((sum, id) => sum + achievementOf(id).steps.length, 0);

/** Une note moyenne affichée « 4 » compte comme un 4. */
export const GOOD_RATING = 4;

type ReadState = DeepReadonly<GameState>;

/** Chiffre actuel d'un succès, à comparer à ses étapes. */
export function measureOf(state: ReadState, id: AchievementId): number {
  const { measure, models = [] } = achievementOf(id);
  const levels = state.buildings.filter(({ model }) => isAttraction(model)).map(({ level }) => level);
  switch (measure) {
    case "attractions":
      return levels.length;
    case "owned":
      return state.buildings.filter(({ model }) => models.includes(model)).length;
    case "highestLevel":
      return Math.max(0, ...levels);
    case "lowestLevel":
      return levels.length < ATTRACTIONS.length ? 0 : Math.min(...levels);
    case "cashCents":
      return state.finance.cashCents;
    case "entryPriceCents":
      return entryPriceOf(state);
    case "days":
      return state.season.pastDays + state.clock.day;
    case "snackLead": {
      const snackLevel = state.buildings.find(({ model }) => model === "snackBar")?.level ?? 0;
      return levels.length > 0 && snackLevel > Math.max(...levels) ? snackLevel : 0;
    }
    case "heldPearls":
      return state.pearls.held;
    case "stars":
      return Object.values(state.pearls.stars).reduce((sum, stars) => sum + stars, 0);
    case "fullStars":
      return Object.values(state.pearls.stars).filter((stars) => stars === MAX_STARS).length;
    default:
      return state.records[measure];
  }
}

export const tierOf = (state: ReadState, id: AchievementId): number => state.achievements[id] ?? 0;

/** Paliers déjà atteints, tous succès confondus. */
export const tiersReachedOf = ({ achievements }: ReadState): number => Object.values(achievements).reduce((sum, tier) => sum + tier, 0);

/** Bonus permanent sur les recettes, en pourcentage. */
export const achievementBonusOf = (state: ReadState): number => tiersReachedOf(state) * settings.bonusPercent;

/** Les records d'une partie commencée avant les succès, avec ce que son historique en dit encore. */
export function recordsFrom(history: readonly DayRecord[]): Records {
  const records = newRecords();
  for (const { resultCents, visitors, rating } of history) {
    records.visitors += visitors ?? 0;
    records.earnedCents += Math.max(0, resultCents ?? 0);
    records.dayVisitors = Math.max(records.dayVisitors, visitors ?? 0);
    records.dayGainCents = Math.max(records.dayGainCents, resultCents ?? 0);
    records.rating = Math.max(records.rating, rating ?? 0);
    records.ratingStreak = (rating ?? 0) >= GOOD_RATING ? records.ratingStreak + 1 : 0;
  }
  return records;
}
