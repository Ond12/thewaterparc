import settings from "../catalog/staff.json" with { type: "json" };

export type Job = keyof typeof settings.jobs;
export const JOBS = Object.keys(settings.jobs) as Job[];
export const MAX_PER_JOB = settings.maxPerJob;

export const isJob = (value: unknown): value is Job => typeof value === "string" && Object.hasOwn(settings.jobs, value);

/** Le salaire d'une journée suit le prix d'entrée : il pèse autant au début que dans un grand parc. */
export const wageOf = (job: Job, entryPriceCents: number): number =>
  Math.round((entryPriceCents * settings.jobs[job].wagePercent) / 100);

export type Staff = Record<Job, number>;

export const noStaff = (): Staff => ({ lifeguard: 0, cleaner: 0, technician: 0 });
