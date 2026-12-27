import { MIN_LEVEL, priceOf, resaleValueOf, upgradePriceOf, type ModelId } from "../catalog.ts";
import type { Emit } from "../events.ts";
import type { Building, GameState } from "../state.ts";
import { earn, spend } from "./finance.ts";
import { releaseVisitorsOf } from "./visitors.ts";

// Sans plan du parc pour l'instant : un achat n'a pas de position.

export function build(state: GameState, model: ModelId, emit: Emit): boolean {
  const costCents = priceOf(model);
  if (!spend(state, costCents)) return false;
  const id = state.nextBuildingId++;
  state.buildings.push({ id, model, level: MIN_LEVEL });
  emit({ type: "built", building: id, model, costCents });
  return true;
}

export function upgrade(state: GameState, building: Building, emit: Emit): boolean {
  const { id, model } = building;
  const costCents = upgradePriceOf(model, building.level);
  if (costCents === null || !spend(state, costCents)) return false;
  building.level += 1;
  emit({ type: "upgraded", building: id, model, level: building.level, costCents });
  return true;
}

export function sell(state: GameState, id: number, emit: Emit): boolean {
  const index = state.buildings.findIndex((building) => building.id === id);
  const building = state.buildings[index];
  if (!building) return false;
  const refundCents = resaleValueOf(building.model, building.level);
  state.buildings.splice(index, 1);
  releaseVisitorsOf(state, id);
  earn(state, refundCents);
  emit({ type: "sold", building: id, model: building.model, refundCents });
  return true;
}

export function hasChangingRooms(state: GameState): boolean {
  return state.buildings.some(({ model }) => model === "changingRooms");
}
