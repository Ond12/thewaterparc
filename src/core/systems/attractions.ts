import settings from "../../catalog/visitors.json" with { type: "json" };
import { NEEDS, reliefOf, statsOf, useTicksOf } from "../catalog.ts";
import type { Building, GameState, Visitor } from "../state.ts";
import { occupancyOf } from "../stats.ts";
import { sellSnack } from "./finance.ts";

/** Fait sortir ceux qui ont fini, puis entrer les premiers de chaque file. */
export function updateAttractions(state: GameState): void {
  const buildings = new Map(state.buildings.map((building) => [building.id, building]));
  for (const visitor of state.visitors) {
    const { activity } = visitor;
    if (activity.kind !== "using") continue;
    activity.ticksLeft -= 1;
    const building = buildings.get(activity.building);
    if (activity.ticksLeft <= 0 && building) finishUse(visitor, building);
  }

  const visitors = new Map(state.visitors.map((visitor) => [visitor.id, visitor]));
  const occupancy = occupancyOf(state);
  for (const building of state.buildings) {
    const place = occupancy.get(building.id);
    if (!place) continue;
    let free = statsOf(building.model, building.level).capacity - place.using;
    for (const id of place.queue) {
      if (free <= 0) break;
      const visitor = visitors.get(id);
      if (visitor && startUse(state, visitor, building)) free -= 1;
    }
  }
}

function startUse(state: GameState, visitor: Visitor, { id, model }: Building): boolean {
  if (model === "snackBar" && !sellSnack(state, visitor.snackBudgetCents)) {
    // Le prix a monté pendant l'attente.
    visitor.activity = { kind: "idle" };
    return false;
  }
  visitor.activity = { kind: "using", building: id, ticksLeft: useTicksOf(model) };
  return true;
}

function finishUse(visitor: Visitor, { id, model }: Building): void {
  const relief = reliefOf(model);
  let relieved = 0;
  for (const need of NEEDS) {
    const amount = Math.min(visitor.needs[need], relief[need] ?? 0);
    visitor.needs[need] -= amount;
    relieved += amount;
  }
  visitor.satisfaction = Math.min(100, visitor.satisfaction + relieved * settings.satisfactionPerRelief);
  visitor.lastBuilding = id;
  visitor.activity = { kind: "idle" };
}
