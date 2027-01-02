import settings from "../../catalog/visitors.json" with { type: "json" };
import { NEEDS, reliefOf, satisfactionFactorOf, useTicksOf } from "../catalog.ts";
import { effectsOf, seatsOf } from "../effects.ts";
import type { Emit } from "../events.ts";
import { closureOf, placeOf } from "../places.ts";
import type { Building, GameState, Visitor } from "../state.ts";
import { occupancyOf } from "../stats.ts";
import { currentWeatherOf, weatherOf } from "../weather.ts";
import { sellSnack } from "./finance.ts";
import { dislikeDirt, wearOut } from "./maintenance.ts";
import { changeSatisfaction, snackPriceOf } from "./visitors.ts";

/** Fait sortir ceux qui ont fini, puis entrer les premiers de chaque file. */
export function updateAttractions(state: GameState, emit: Emit): void {
  const buildings = new Map(state.buildings.map((building) => [building.id, building]));
  for (const visitor of state.visitors) {
    const { activity } = visitor;
    if (activity.kind !== "using") continue;
    activity.ticksLeft -= 1;
    const building = buildings.get(activity.building);
    if (activity.ticksLeft <= 0 && building) finishUse(state, visitor, building, emit);
  }

  const visitors = new Map(state.visitors.map((visitor) => [visitor.id, visitor]));
  const occupancy = occupancyOf(state);
  for (const building of state.buildings) {
    const place = occupancy.get(building.id);
    if (!place || closureOf(building)) continue;
    // Quand les files sont coupées, tout le monde entre, même au-delà de la capacité.
    const capacity = seatsOf(state, building);
    let free = state.variables.queues ? capacity - place.using : Infinity;
    let { using } = place;
    let waiting = place.queue.length;
    for (const id of place.queue) {
      if (free <= 0) break;
      const visitor = visitors.get(id);
      waiting -= 1;
      if (!visitor) continue;
      startUse(state, visitor, building, waiting);
      free -= 1;
      using += 1;
    }
    const stats = placeOf(state, building.id);
    stats.openTicks += 1;
    stats.usedTicks += using;
    stats.seatTicks += capacity;
    if (waiting > 0) stats.queueTicks += 1;
    stats.longestQueue = Math.max(stats.longestQueue, waiting);
  }
}

/** Plus il reste de monde derrière lui, plus son passage peut être court, jusqu'à la moitié du temps. */
function startUse(state: GameState, visitor: Visitor, { id, model }: Building, waiting: number): void {
  const stats = placeOf(state, id);
  if (visitor.activity.kind === "queueing") {
    // Même sans attendre, un visiteur passe un tour dans la file.
    const waited = Math.max(0, state.clock.tick - visitor.activity.since - 1);
    stats.waitTicks += waited;
    stats.longestWaitTicks = Math.max(stats.longestWaitTicks, waited);
  }
  stats.visits += 1;
  if (model === "snackBar") {
    const priceCents = Math.round((snackPriceOf(state) * effectsOf(state, model).salesPercent) / 100);
    sellSnack(state, priceCents);
    stats.incomeCents += priceCents;
  }
  const savedPercent = Math.min(50, waiting * effectsOf(state, model).racePercent);
  visitor.activity = { kind: "using", building: id, ticksLeft: Math.round((useTicksOf(model) * (100 - savedPercent)) / 100) };
}

function finishUse(state: GameState, visitor: Visitor, building: Building, emit: Emit): void {
  const { id, model } = building;
  const relief = { ...reliefOf(model) };
  const weather = currentWeatherOf(state);
  if (relief.rest && weather === "heatwave") relief.rest = (relief.rest * effectsOf(state, model).heatRestPercent) / 100;
  let relieved = 0;
  for (const need of NEEDS) {
    const amount = Math.min(visitor.needs[need], relief[need] ?? 0);
    visitor.needs[need] -= amount;
    relieved += amount;
  }
  changeSatisfaction(state, visitor, (relieved * settings.satisfactionPerRelief * satisfactionFactorOf(model, weatherOf(weather).joyPercent) * effectsOf(state, model).joyPercent) / 100);
  if (state.variables.hunger) visitor.needs.hunger = Math.min(100, visitor.needs.hunger + effectsOf(state, model).hunger);
  dislikeDirt(state, visitor, building);
  visitor.lastBuilding = id;
  visitor.activity = { kind: "idle" };
  wearOut(state, building, emit);
}
