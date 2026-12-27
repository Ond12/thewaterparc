import settings from "../catalog/staff.json" with { type: "json" };
import { effectsOf } from "./effects.ts";
import { closureOf } from "./places.ts";
import { MAX_PER_JOB, type Job } from "./staff.ts";
import { TICKS_PER_DAY, type DeepReadonly, type GameState } from "./state.ts";
import { canBreakDown } from "./systems/maintenance.ts";
import { attendanceOf } from "./systems/visitors.ts";

/** Part du temps de travail utilisée le dernier jour connu, sur 100. Null sans chiffres, ou pour la surveillance. */
export function busyPercentOf({ clock, today, yesterday }: DeepReadonly<GameState>, job: Job): number | null {
  const ongoing = clock.phase === "report" || clock.tick > 0;
  const day = ongoing ? today : yesterday;
  const ticks = ongoing ? clock.tick : TICKS_PER_DAY;
  if (job === "lifeguard" || !day || day.staff[job] === 0) return null;
  return Math.min(100, (100 * day.work[job]) / (day.staff[job] * ticks));
}

export type StaffAdvice = { job: Job; change: 1 | -1; reason: "unguarded" | "dirty" | "broken" | "spare"; count: number };

/** Ce qu'il manque ou ce qui est de trop dans l'équipe. Les fermetures sont celles du moment et du dernier jour terminé. */
export function staffAdviceOf(state: DeepReadonly<GameState>): StaffAdvice[] {
  const { buildings, clock, staff, today, variables, yesterday } = state;
  const { attracted } = attendanceOf(state);
  const lastDay = clock.phase === "report" ? today : yesterday;
  const advice: StaffAdvice[] = [];
  const unguarded = attracted.filter(({ guarded }) => !guarded).length;
  const spare = staff.lifeguard - attracted.filter(({ model }) => effectsOf(state, model).needsLifeguard).length;
  if (unguarded > 0) advice.push({ job: "lifeguard", change: 1, reason: "unguarded", count: unguarded });
  if (spare > 0) advice.push({ job: "lifeguard", change: -1, reason: "spare", count: spare });
  const closedBy = (cause: "dirty" | "broken", job: Job) => {
    // Une embauche depuis le dernier bilan n'a pas encore fait ses preuves.
    const isNew = !lastDay || staff[job] > lastDay.staff[job];
    return buildings.filter(({ id, ...building }) => {
      const ticks = lastDay?.places[id]?.[cause === "dirty" ? "dirtyTicks" : "brokenTicks"] ?? 0;
      return (!isNew && ticks > 0) || closureOf({ id, ...building }) === cause;
    }).length;
  };
  const dirty = closedBy("dirty", "cleaner");
  if (variables.cleanliness && dirty > 0) advice.push({ job: "cleaner", change: 1, reason: "dirty", count: dirty });
  const broken = closedBy("broken", "technician");
  const enough = staff.technician * settings.attractionsPerTechnician >= buildings.filter((building) => canBreakDown(state, building)).length;
  if (variables.breakdowns && broken > 0 && !enough) advice.push({ job: "technician", change: 1, reason: "broken", count: broken });
  return advice.filter(({ job, change }) => change < 0 || staff[job] < MAX_PER_JOB);
}
