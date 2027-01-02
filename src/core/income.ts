import { achievementBonusOf } from "./achievements.ts";
import { buffEffectOf } from "./buffs.ts";
import { seasonBonusOf } from "./season.ts";
import type { DeepReadonly, GameState } from "./state.ts";

/** Ce que les succès, les buffs et les saisons passées ajoutent aux recettes, en pourcentage. */
export const incomeBonusOf = (state: DeepReadonly<GameState>): number => achievementBonusOf(state) + buffEffectOf(state, "income") + seasonBonusOf(state);
