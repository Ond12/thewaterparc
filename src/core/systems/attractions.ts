import settings from "../../catalog/visitors.json" with { type: "json" };
import { NEEDS, reliefOf, statsOf, useTicksOf } from "../catalog.ts";
import { placeOf } from "../places.ts";
import type { Building, GameState, Visitor } from "../state.ts";
import { occupancyOf } from "../stats.ts";
import { sellSnack } from "./finance.ts";
import { changeSatisfaction, snackBudgetOf } from "./visitors.ts";

/** Fait sortir ceux qui ont fini, puis entrer les premiers de chaque file. */
export function updateAttractions(state: GameState): void {
  const buildings = new Map(state.buildings.map((building) => [building.id, building]));
  for (const visitor of state.visitors) {
    const { activity } = visitor;
    if (activity.kind !== "using") continue;
    activity.ticksLeft -= 1;
    const building = buildings.get(activity.building);
    if (activity.ticksLeft <= 0 && building) finishUse(state, visitor, building);
  }

  const visitors = new Map(state.visitors.map((visitor) => [visitor.id, visitor]));
  const occupancy = occupancyOf(state);
  for (const building of state.buildings) {
    const place = occupancy.get(building.id);
    if (!place) continue;
    // Quand les files sont coupées, tout le monde entre, même au-delà de la capacité.
    const { capacity } = statsOf(building.model, building.level);
    let free = state.variables.queues ? capacity - place.using : Infinity;
    let { using } = place;
    let waiting = place.queue.length;
    for (const id of place.queue) {
      if (free <= 0) break;
      const visitor = visitors.get(id);
      waiting -= 1;
      if (visitor && startUse(state, visitor, building)) {
        free -= 1;
        using += 1;
      }
    }
    const stats = placeOf(state, building.id);
    stats.openTicks += 1;
    stats.usedTicks += using;
    stats.seatTicks += capacity;
    if (waiting > 0) stats.queueTicks += 1;
    stats.longestQueue = Math.max(stats.longestQueue, waiting);
  }
}

function startUse(state: GameState, visitor: Visitor, { id, model }: Building): boolean {
  if (model === "snackBar" && !sellSnack(state, snackBudgetOf(state, visitor))) {
    // Le prix a monté pendant l'attente.
    visitor.activity = { kind: "idle" };
    return false;
  }
  const stats = placeOf(state, id);
  if (visitor.activity.kind === "queueing") {
    // Même sans attendre, un visiteur passe un tour dans la file.
    const waited = Math.max(0, state.clock.tick - visitor.activity.since - 1);
    stats.waitTicks += waited;
    stats.longestWaitTicks = Math.max(stats.longestWaitTicks, waited);
  }
  stats.visits += 1;
  if (model === "snackBar") stats.incomeCents += state.finance.snackPriceCents;
  visitor.activity = { kind: "using", building: id, ticksLeft: useTicksOf(model) };
  return true;
}

function finishUse(state: GameState, visitor: Visitor, { id, model }: Building): void {
  const relief = reliefOf(model);
  let relieved = 0;
  for (const need of NEEDS) {
    const amount = Math.min(visitor.needs[need], relief[need] ?? 0);
    visitor.needs[need] -= amount;
    relieved += amount;
  }
  changeSatisfaction(state, visitor, relieved * settings.satisfactionPerRelief);
  visitor.lastBuilding = id;
  visitor.activity = { kind: "idle" };
}
