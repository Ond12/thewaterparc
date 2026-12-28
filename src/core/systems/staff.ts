import type { Emit } from "../events.ts";
import { breakStreak } from "./buffs.ts";
import { MAX_PER_JOB, type Job } from "../staff.ts";
import type { GameState } from "../state.ts";

/** Embaucher ne coûte rien sur le moment : seul le salaire du jour est payé, le soir. */
export function hire(state: GameState, job: Job, emit: Emit): boolean {
  if (state.staff[job] >= MAX_PER_JOB) return false;
  state.staff[job] += 1;
  if (state.clock.phase === "open") state.today.staff[job] = Math.max(state.today.staff[job], state.staff[job]);
  emit({ type: "hired", job, count: state.staff[job] });
  return true;
}

export function fire(state: GameState, job: Job, emit: Emit): boolean {
  if (state.staff[job] === 0) return false;
  state.staff[job] -= 1;
  emit({ type: "fired", job, count: state.staff[job] });
  breakStreak(state, "unitedTeam", emit);
  return true;
}
