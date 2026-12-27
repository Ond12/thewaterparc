import settings from "../catalog/weather.json" with { type: "json" };
import type { Need } from "./catalog.ts";
import { nextRandom } from "./lib/random.ts";
import type { DeepReadonly, GameState } from "./state.ts";

export type WeatherId = keyof typeof settings.kinds;
export const WEATHERS = Object.keys(settings.kinds) as WeatherId[];

/** Les pourcentages valent 100 quand la météo ne change rien. */
export type Weather = {
  /** Chances d'être tirée, sachant que le même temps ne revient jamais deux fois de suite. */
  chance: number;
  visitorsPercent: number;
  /** Vitesse à laquelle un besoin monte. */
  needPercent: Partial<Record<Need, number>>;
  /** Poids du Plaisir dans la satisfaction gagnée sur une attraction. */
  joyPercent: number;
  /** Satisfaction perdue dans les files. */
  queuePenaltyPercent: number;
};

export type WeatherState = {
  /** Position du hasard, à part : les actions du joueur ne changent pas la météo. */
  rng: number;
  kind: WeatherId;
  /** Jours restants, journée du moment ou à venir comprise. */
  daysLeft: number;
  next: { kind: WeatherId; days: number };
};

export const weatherOf = (kind: WeatherId): Weather => settings.kinds[kind];
export const isWeatherId = (value: unknown): value is WeatherId => typeof value === "string" && Object.hasOwn(settings.kinds, value);

/** Le temps de la journée en cours, ou de celle qui va s'ouvrir. Coupé, il fait toujours soleil. */
export const currentWeatherOf = ({ variables, weather }: DeepReadonly<GameState>): WeatherId => (variables.weather ? weather.kind : "sun");

/** Une partie commence sous le soleil. */
export function newWeather(seed: number): WeatherState {
  const holder = { rng: seed };
  const next = drawPeriod(holder, "sun");
  return { rng: holder.rng, kind: "sun", daysLeft: settings.firstDays, next };
}

/** Le temps d'après : jamais celui qui finit, pour que la prévision annonce toujours un changement. */
export function drawPeriod(holder: { rng: number }, after: WeatherId): WeatherState["next"] {
  const others = WEATHERS.filter((kind) => kind !== after);
  let left = nextRandom(holder) * others.reduce((sum, kind) => sum + weatherOf(kind).chance, 0);
  const kind = others.find((item) => (left -= weatherOf(item).chance) < 0) ?? others.at(-1)!;
  const [low = 1, high = 1] = settings.periodDays;
  return { kind, days: low + Math.floor(nextRandom(holder) * (high - low + 1)) };
}

/** Part des jours passés sous ce temps, à la longue. */
export function frequencyOf(kind: WeatherId): number {
  const total = WEATHERS.reduce((sum, item) => sum + weatherOf(item).chance, 0);
  const weight = (item: WeatherId) => weatherOf(item).chance * (total - weatherOf(item).chance);
  return weight(kind) / WEATHERS.reduce((sum, item) => sum + weight(item), 0);
}
