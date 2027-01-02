import { achievementBonusOf } from "./achievements.ts";
import { buffEffectOf } from "./buffs.ts";
import { pearlBonusOf } from "./pearls.ts";
import { seasonBonusOf } from "./season.ts";
import type { DeepReadonly, GameState } from "./state.ts";

/** Ce que les succès, les buffs, les perles gardées et les saisons passées ajoutent aux recettes, en pourcentage. */
export const incomeBonusOf = (state: DeepReadonly<GameState>): number => achievementBonusOf(state) + buffEffectOf(state, "income") + seasonBonusOf(state) + pearlBonusOf(state);
