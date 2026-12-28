import { buffEffectOf } from "./buffs.ts";
import { statsOf } from "./catalog.ts";
import { JOBS, wageOf, type Job, type Staff } from "./staff.ts";
import type { DeepReadonly, GameState } from "./state.ts";
import { entryPriceOf } from "./systems/visitors.ts";

type ReadState = DeepReadonly<GameState>;

/** Personnel payé ce jour : une journée commencée est due, même après un renvoi. */
const paidStaffOf = ({ clock, staff, today }: ReadState): Staff =>
  Object.fromEntries(JOBS.map((job) => [job, clock.phase === "open" ? Math.max(staff[job], today.staff[job]) : staff[job]])) as Staff;

/** Salaire d'une personne ce jour-là, réduction des buffs comprise. */
export const currentWageOf = (state: ReadState, job: Job): number =>
  Math.round((wageOf(job, entryPriceOf(state)) * (100 - buffEffectOf(state, "wages"))) / 100);

export function wagesOf(state: ReadState): number {
  const paid = paidStaffOf(state);
  return JOBS.reduce((sum, job) => sum + paid[job] * currentWageOf(state, job), 0);
}

export const buildingCostsOf = ({ buildings }: ReadState): number =>
  buildings.reduce((sum, { model, level }) => sum + statsOf(model, level).dailyCostCents, 0);

/** Installations et salaires d'une journée, avant la limite des coûts. */
export const dailyCostsOf = (state: ReadState): number => buildingCostsOf(state) + wagesOf(state);
