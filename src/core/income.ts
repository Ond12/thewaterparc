import { achievementBonusOf } from "./achievements.ts";
import { buffEffectOf } from "./buffs.ts";
import type { DeepReadonly, GameState } from "./state.ts";

/** Ce que les succès et les buffs ajoutent aux recettes, en pourcentage. */
export const incomeBonusOf = (state: DeepReadonly<GameState>): number => achievementBonusOf(state) + buffEffectOf(state, "income");
