import settings from "../../catalog/weather.json" with { type: "json" };
import type { Emit } from "../events.ts";
import type { GameState } from "../state.ts";
import { drawPeriod, type WeatherId } from "../weather.ts";

/** Le soir, la météo passe au lendemain. */
export function advanceWeather(state: GameState, emit: Emit): void {
  const { weather } = state;
  weather.daysLeft -= 1;
  if (weather.daysLeft > 0) return;
  const { kind, days } = weather.next;
  Object.assign(weather, { kind, daysLeft: days, next: drawPeriod(weather, kind) });
  if (state.variables.weather) emit({ type: "weatherChanged", kind, days });
}

/** Pour les tests : change le temps tout de suite, pour une nouvelle période. */
export function setWeather(state: GameState, kind: WeatherId): void {
  const { weather } = state;
  Object.assign(weather, { kind, daysLeft: settings.firstDays });
  if (weather.next.kind === kind) weather.next = drawPeriod(weather, kind);
}
