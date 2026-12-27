import settings from "../catalog/maintenance.json" with { type: "json" };
import staffing from "../catalog/staff.json" with { type: "json" };
import { isAttraction, type ModelId } from "./catalog.ts";
import { closureOf } from "./places.ts";
import type { DeepReadonly, GameState } from "./state.ts";
import { attendanceOf } from "./systems/visitors.ts";

/** Ce qui pénalise un élément en ce moment, avec la perte qu'il cause. */
export type Debuff =
  /** Fermé. `losesVisitors` : plus aucune attraction de ce modèle n'est ouverte, donc elle n'attire plus personne. */
  | { kind: "broken" | "tooDirty"; losesVisitors: boolean }
  | { kind: "dirty"; satisfactionLoss: number }
  | { kind: "unguarded"; visitorsLostPercent: number };

/** Malus de chaque élément, le plus grave d'abord. Un élément sans malus a une liste vide. */
export function debuffsOf(state: DeepReadonly<GameState>): Map<number, Debuff[]> {
  const unguarded = unguardedPlacesOf(state);
  const open = new Set(state.buildings.filter((building) => !closureOf(building)).map(({ model }) => model));
  return new Map(
    state.buildings.map(({ id, model, repairTicks, tooDirty, cleanliness }) => {
      const debuffs: Debuff[] = [];
      const losesVisitors = isAttraction(model) && !open.has(model);
      if (repairTicks !== null) debuffs.push({ kind: "broken", losesVisitors });
      if (tooDirty) debuffs.push({ kind: "tooDirty", losesVisitors });
      else if (cleanliness < settings.unpleasantBelow) debuffs.push({ kind: "dirty", satisfactionLoss: settings.unpleasantPenalty });
      if (unguarded.has(id)) debuffs.push({ kind: "unguarded", visitorsLostPercent: 100 - staffing.unguardedVisitorsPercent });
      return [id, debuffs];
    }),
  );
}

/** Parmi des attractions identiques, seule la meilleure attire du monde : c'est elle qui perd des visiteurs. */
function unguardedPlacesOf(state: DeepReadonly<GameState>): Set<number> {
  const levels = new Map<ModelId, number>();
  for (const { model, level, guarded } of attendanceOf(state).attracted) if (!guarded) levels.set(model, level);
  const places = new Set<number>();
  for (const { id, model, level } of state.buildings) {
    if (levels.get(model) !== level) continue;
    places.add(id);
    levels.delete(model);
  }
  return places;
}
