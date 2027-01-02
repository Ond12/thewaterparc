import balance from "../catalog/balance.json" with { type: "json" };
import settings from "../catalog/seasons.json" with { type: "json" };
import { visitorsOf, type ModelId } from "./catalog.ts";
import { effectsOf } from "./effects.ts";
import { goalOf } from "./goals.ts";
import type { DeepReadonly, GameState } from "./state.ts";
import { entryPriceOf } from "./systems/visitors.ts";

export type ThemeId = keyof typeof settings.themes;
export const THEMES = Object.keys(settings.themes) as ThemeId[];
export const isThemeId = (value: unknown): value is ThemeId => typeof value === "string" && Object.hasOwn(settings.themes, value);

/** Une saison à thème attire plus de monde vers certaines attractions. */
export type Theme = { visitorsPercent: number; models: ModelId[] };
export const themeOf = (id: ThemeId): Theme => settings.themes[id] as Theme;

/** Prix d'entrée à partir duquel un record rapporte. */
export const BONUS_FROM_CENTS = settings.fromCents;
export const BONUS_PER_EURO = settings.bonusPercentPerEuro;

type ReadState = DeepReadonly<GameState>;

/** La première saison n'a ni thème ni bonus. */
export const firstSeason = (): GameState["season"] => ({ number: 1, theme: null, recordCents: 0, bestCents: balance.entryPriceCents, pastDays: 0 });

/** Recettes ajoutées par un record de prix d'entrée, en pourcentage entier. */
export const bonusForRecord = (cents: number): number => Math.max(0, Math.floor(((cents - settings.fromCents) * settings.bonusPercentPerEuro) / 100));

/** Bonus de la saison en cours : il vient des saisons finies, et ne bouge pas avant la prochaine. */
export const seasonBonusOf = ({ season, variables }: ReadState): number => (variables.seasons ? bonusForRecord(season.recordCents) : 0);

/** Meilleur prix d'entrée de cette saison, gardé même si le joueur vend ensuite. */
export const seasonBestOf = (state: ReadState): number => Math.max(state.season.bestCents, entryPriceOf(state));

/** Prix d'entrée à atteindre pour fermer la saison : assez pour gagner au moins 1 % de plus que le record. */
export function seasonTargetOf({ season }: ReadState): number {
  const nextPercent = bonusForRecord(season.recordCents) + 1;
  return Math.max(settings.unlockCents, settings.fromCents + Math.ceil((nextPercent * 100) / settings.bonusPercentPerEuro));
}

export const canStartSeason = (state: ReadState): boolean => state.variables.seasons && seasonBestOf(state) >= seasonTargetOf(state);

/** Ce que rapporterait la prochaine saison si celle-ci fermait maintenant. */
export const nextSeasonBonusOf = (state: ReadState): number => bonusForRecord(Math.max(state.season.recordCents, seasonBestOf(state)));

/** Les objectifs ne se paient qu'une fois : ceux déjà atteints sont donnés dès l'ouverture, pour ne pas repartir plus lentement que la première fois. */
export const seasonStartCashOf = ({ goals }: ReadState): number => goals.reduce((sum, id) => sum + goalOf(id).rewardCents, balance.startCashCents);

/** Visiteurs attirés par une attraction, étoiles et thème de la saison compris. */
export function themedVisitorsOf(state: ReadState, model: ModelId, level: number): number {
  const { season, variables } = state;
  const visitors = Math.round((visitorsOf(model, level) * effectsOf(state, model).crowdPercent) / 100);
  const theme = season.theme && variables.seasons ? themeOf(season.theme) : null;
  return theme?.models.includes(model) ? Math.round((visitors * theme.visitorsPercent) / 100) : visitors;
}
