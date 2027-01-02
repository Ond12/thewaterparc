import settings from "../catalog/greeting.json" with { type: "json" };
import { forecastOf } from "./forecast.ts";
import { TICKS_PER_DAY, type DeepReadonly, type GameState } from "./state.ts";

export const MAX_WAITING = settings.maxWaiting;
/** Un accueil sur tant est une famille, qui paie plus. */
export const FAMILY_EVERY = settings.familyEvery;
/** Temps d'ouverture entre deux arrivées dans la file de l'entrée. */
export const NEXT_WAITING_TICKS = Math.round(TICKS_PER_DAY / settings.arrivalsPerDay);

export type Greeting = { cents: number; family: boolean };

/**
 * Ce que rapporte le prochain accueil : une part des recettes d'une journée ordinaire, comme un pourboire.
 * La file se remplit au rythme du jeu : cliquer plus vite, ou jouer plus lentement, ne rapporte jamais plus par jour.
 */
export function nextGreetingOf(state: DeepReadonly<GameState>): Greeting {
  const family = (state.greeting.streak + 1) % FAMILY_EVERY === 0;
  const base = Math.max(settings.minCents, (forecastOf(state).incomeCents * settings.incomePercent) / 100);
  return { cents: Math.round(base * (family ? settings.familyFactor : 1)), family };
}
