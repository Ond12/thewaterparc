import settings from "../catalog/maintenance.json" with { type: "json" };
import staffing from "../catalog/staff.json" with { type: "json" };
import { isAttraction } from "./catalog.ts";
import type { DeepReadonly, GameState } from "./state.ts";
import { attendanceOf } from "./systems/visitors.ts";

/** Ce qui pénalise un élément en ce moment, avec la perte qu'il cause. */
export type Debuff =
  /** Fermé. `losesVisitors` : c'est une attraction, elle n'attire plus personne. */
  | { kind: "broken" | "tooDirty"; losesVisitors: boolean }
  | { kind: "dirty"; satisfactionLoss: number }
  | { kind: "unguarded"; visitorsLostPercent: number };

/** Malus de chaque élément, le plus grave d'abord. Un élément sans malus a une liste vide. */
export function debuffsOf(state: DeepReadonly<GameState>): Map<number, Debuff[]> {
  const unguarded = attendanceOf(state).attracted.filter(({ guarded }) => !guarded).map(({ model }) => model);
  return new Map(
    state.buildings.map(({ id, model, repairTicks, tooDirty, cleanliness }) => {
      const debuffs: Debuff[] = [];
      const losesVisitors = isAttraction(model);
      if (repairTicks !== null) debuffs.push({ kind: "broken", losesVisitors });
      if (tooDirty) debuffs.push({ kind: "tooDirty", losesVisitors });
      else if (cleanliness < settings.unpleasantBelow) debuffs.push({ kind: "dirty", satisfactionLoss: settings.unpleasantPenalty });
      if (unguarded.includes(model)) debuffs.push({ kind: "unguarded", visitorsLostPercent: 100 - staffing.unguardedVisitorsPercent });
      return [id, debuffs];
    }),
  );
}
