import { ATTRACTIONS, isAttraction, MIN_LEVEL, priceOf, resaleValueOf, upgradePriceOf, type ModelId } from "../catalog.ts";
import type { Emit } from "../events.ts";
import { newBuilding, type Building, type GameState } from "../state.ts";
import { earn, spend } from "./finance.ts";
import { evacuate } from "./visitors.ts";

// Sans plan du parc pour l'instant : un achat n'a pas de position.

export function build(state: GameState, model: ModelId, emit: Emit): boolean {
  const costCents = priceOf(model);
  if (!spend(state, costCents)) return false;
  const id = state.nextBuildingId++;
  state.buildings.push(newBuilding(id, model, MIN_LEVEL));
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
  evacuate(state, id);
  earn(state, refundCents);
  const aidCents = missingToReopen(state);
  earn(state, aidCents);
  emit({ type: "sold", building: id, model: building.model, refundCents, aidCents });
  return true;
}

/**
 * Ce qui manque pour racheter des vestiaires et la première attraction, ou 0 si le joueur peut s'en sortir seul.
 * Sans cette aide, vendre à perte pourrait laisser un parc incapable de rouvrir.
 */
function missingToReopen(state: GameState): number {
  const { buildings, finance } = state;
  const cheapestAttraction = Math.min(...ATTRACTIONS.map(priceOf));
  const needed =
    (hasChangingRooms(state) ? 0 : priceOf("changingRooms")) +
    (buildings.some(({ model }) => isAttraction(model)) ? 0 : cheapestAttraction);
  const resale = buildings.reduce((sum, { model, level }) => sum + resaleValueOf(model, level), 0);
  return finance.cashCents + resale >= needed ? 0 : needed - finance.cashCents;
}

export function hasChangingRooms(state: GameState): boolean {
  return state.buildings.some(({ model }) => model === "changingRooms");
}
