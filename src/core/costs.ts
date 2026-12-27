import { statsOf } from "./catalog.ts";
import { JOBS, wageOf, type Staff } from "./staff.ts";
import type { DeepReadonly, GameState } from "./state.ts";
import { entryPriceOf } from "./systems/visitors.ts";

type ReadState = DeepReadonly<GameState>;

/** Personnel payé ce jour : une journée commencée est due, même après un renvoi. */
const paidStaffOf = ({ clock, staff, today }: ReadState): Staff =>
  Object.fromEntries(JOBS.map((job) => [job, clock.phase === "open" ? Math.max(staff[job], today.staff[job]) : staff[job]])) as Staff;

export function wagesOf(state: ReadState): number {
  const paid = paidStaffOf(state);
  const entryPriceCents = entryPriceOf(state);
  return JOBS.reduce((sum, job) => sum + paid[job] * wageOf(job, entryPriceCents), 0);
}

export const buildingCostsOf = ({ buildings }: ReadState): number =>
  buildings.reduce((sum, { model, level }) => sum + statsOf(model, level).dailyCostCents, 0);

/** Installations et salaires d'une journée, avant la limite des coûts. */
export const dailyCostsOf = (state: ReadState): number => buildingCostsOf(state) + wagesOf(state);
