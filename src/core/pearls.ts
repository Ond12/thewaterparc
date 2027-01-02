import settings from "../catalog/pearls.json" with { type: "json" };
import { isAttraction, type ModelId } from "./catalog.ts";
import { nextRandom } from "./lib/random.ts";
import type { DeepReadonly, GameState } from "./state.ts";

const MS_PER_HOUR = 3_600_000;

/** L'huître du parc fait pousser une perle à la fois, en temps réel, même jeu fermé. Mûre, elle attend le joueur. */
export type PearlKind = keyof typeof settings.kinds;
export const PEARL_KINDS = Object.keys(settings.kinds) as PearlKind[];
export const isPearlKind = (value: unknown): value is PearlKind => typeof value === "string" && Object.hasOwn(settings.kinds, value);

/** Ce qu'une perle peut donner, au moins et au plus. */
export const pearlCountOf = (kind: PearlKind): [number, number] => settings.kinds[kind].count as [number, number];

export const RIPE_MS = settings.hours * MS_PER_HOUR;
/** Temps qui reste quand la perle devient cueillable, au risque de la perdre. */
export const EARLY_MS = settings.earlyHours * MS_PER_HOUR;
export const EARLY_CHANCE_PERCENT = settings.earlyChancePercent;
export const MAX_STARS = settings.maxStars;
export const PEARL_BONUS_PERCENT = settings.bonusPercent;
export const MAX_PEARL_BONUS = settings.maxBonusPercent;

export type Pearls = {
  /** Son propre hasard : cueillir ne change pas la suite de la journée. */
  rng: number;
  /** La perle qui pousse. Le joueur la voit dès le début. */
  kind: PearlKind;
  /** Temps réel avant qu'elle soit mûre, 0 ensuite. */
  leftMs: number;
  /** Perles cueillies et pas encore dépensées. */
  held: number;
  /** Étoiles des attractions, gardées même après une vente. */
  stars: Partial<Record<ModelId, number>>;
};

export function drawPearlKind(pearls: { rng: number }): PearlKind {
  const total = PEARL_KINDS.reduce((sum, kind) => sum + settings.kinds[kind].weight, 0);
  let left = nextRandom(pearls) * total;
  return PEARL_KINDS.find((kind) => (left -= settings.kinds[kind].weight) < 0) ?? PEARL_KINDS[0]!;
}

/** La toute première perle est simple et vient plus vite, pour découvrir l'huître. */
export const newPearls = (seed: number): Pearls => ({
  // Écarté de la graine : sinon la perle suivrait le même hasard que les visiteurs.
  rng: (seed ^ 0x9e3779b9) >>> 0,
  kind: "single",
  leftMs: settings.firstHours * MS_PER_HOUR,
  held: 0,
  stars: {},
});

type ReadState = DeepReadonly<GameState>;

/** Elle pousse, elle peut se cueillir au risque de la perdre, ou elle est mûre. */
export type PearlStage = "growing" | "early" | "ripe";
export const pearlStageOf = ({ pearls }: ReadState): PearlStage => (pearls.leftMs <= 0 ? "ripe" : pearls.leftMs <= EARLY_MS ? "early" : "growing");

/** Recettes ajoutées par ce nombre de perles gardées, en pourcentage. */
export const bonusOfPearls = (held: number): number => Math.min(MAX_PEARL_BONUS, held * PEARL_BONUS_PERCENT);
export const pearlBonusOf = ({ pearls, variables }: ReadState): number => (variables.pearls ? bonusOfPearls(pearls.held) : 0);

/** Étoiles d'une attraction, 0 quand les perles sont coupées. */
export const starsOf = ({ pearls, variables }: ReadState, model: ModelId): number => (variables.pearls ? (pearls.stars[model] ?? 0) : 0);

/** La première étoile coûte une perle, la deuxième deux, et ainsi de suite. Null au maximum. */
export const starPriceOf = ({ pearls }: ReadState, model: ModelId): number | null => {
  const stars = pearls.stars[model] ?? 0;
  return stars >= MAX_STARS ? null : stars + 1;
};

export type StarBlock = "noStars" | "maxStars" | "notEnoughPearls" | "variableOff";

/** Ce qui empêche d'ajouter une étoile, ou null si tout est prêt. */
export function starBlockOf(state: ReadState, model: ModelId): StarBlock | null {
  if (!state.variables.pearls) return "variableOff";
  if (!isAttraction(model)) return "noStars";
  const price = starPriceOf(state, model);
  if (price === null) return "maxStars";
  return state.pearls.held < price ? "notEnoughPearls" : null;
}
