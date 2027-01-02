import balance from "../../catalog/balance.json" with { type: "json" };
import type { Emit } from "../events.ts";
import { canStartSeason, seasonBestOf, seasonBonusOf, seasonStartCashOf, seasonTargetOf, type ThemeId } from "../season.ts";
import { createState, type GameState } from "../state.ts";

/** Retient le meilleur prix d'entrée, et annonce une seule fois que la saison peut fermer. */
export function updateSeason(state: GameState, emit: Emit): void {
  const { season } = state;
  const best = seasonBestOf(state);
  if (best <= season.bestCents) return;
  const wasReady = season.bestCents >= seasonTargetOf(state);
  season.bestCents = best;
  if (!wasReady && canStartSeason(state)) emit({ type: "seasonReady", bestCents: best });
}

/**
 * Ferme le parc et en ouvre un autre. Restent : succès, records, objectifs, formations, perles, étoiles, météo, vitesse et réglages.
 * Tout le reste repart comme au premier jour.
 */
export function startSeason(state: GameState, theme: ThemeId, emit: Emit): void {
  const { season } = state;
  const { seed, rng, clock, goals, achievements, records, weather, training, pearls, variables, history, buffs } = state;
  const next: GameState["season"] = {
    number: season.number + 1,
    theme,
    recordCents: Math.max(season.recordCents, seasonBestOf(state)),
    bestCents: balance.entryPriceCents,
    pastDays: season.pastDays + history.length,
  };
  const cashCents = seasonStartCashOf(state);
  const fresh = createState(seed);
  Object.assign(state, fresh, {
    rng,
    clock: { ...fresh.clock, speed: clock.speed },
    finance: { cashCents },
    goals,
    achievements,
    // Les séries de jours sont celles de l'ancien parc.
    records: { ...records, ratingStreak: 0, cleanStreak: 0, soundStreak: 0, aloneStreak: 0 },
    weather,
    training,
    pearls,
    buffs: { ...fresh.buffs, forced: buffs.forced ?? {} },
    variables,
    season: next,
  } satisfies Partial<GameState>);
  emit({ type: "seasonStarted", number: next.number, theme, bonusPercent: seasonBonusOf(state) });
}
