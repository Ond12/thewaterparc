import settings from "../../catalog/buffs.json" with { type: "json" };
import { activeBuffsOf, BUFFS, isModelPark, newBuffs, type BuffId, type BuffKey, type ForcedBuff } from "../buffs.ts";
import { effectsOf } from "../effects.ts";
import type { Emit } from "../events.ts";
import { reportOf } from "../places.ts";
import type { GameState } from "../state.ts";
import { ratingOf } from "../stats.ts";
import { canBreakDown } from "./maintenance.ts";
import { attendanceOf } from "./visitors.ts";

/** Change les séries, puis annonce les buffs qui commencent ou s'arrêtent. */
function change(state: GameState, emit: Emit, apply: () => void): void {
  const activeNow = () => [...activeBuffsOf(state), ...(isModelPark(state) ? (["modelPark"] as const) : [])];
  const before = activeNow();
  apply();
  const after = activeNow();
  for (const buff of before) if (!after.includes(buff)) emit({ type: "buffLost", buff });
  for (const buff of after) if (!before.includes(buff)) emit({ type: "buffStarted", buff });
}

/** Une faute : la série repart de zéro, et la journée ne compte plus. */
export function breakStreak(state: GameState, id: BuffId, emit: Emit): void {
  const { buffs, variables } = state;
  if (!variables.buffs || buffs.lostToday.includes(id)) return;
  change(state, emit, () => {
    buffs.days[id] = 0;
    buffs.lostToday.push(id);
  });
}

/** Une panne ou un lieu sale se voit tout de suite. Les autres fautes se jugent le soir. */
export function watchFaults(state: GameState, emit: Emit): void {
  if (state.buildings.some(({ repairTicks }) => repairTicks !== null)) breakStreak(state, "oiledMachines", emit);
  if (state.buildings.some(({ cleanliness, tooDirty }) => tooDirty || cleanliness < settings.minCleanliness)) breakStreak(state, "sparklingPark", emit);
}

/** Bilan de la journée pour chaque série : vrai sans faute, faux avec une faute, null si la journée ne prouve rien. */
function judge(state: GameState, id: BuffId): boolean | null {
  const { today, variables, buildings } = state;
  switch (id) {
    case "oiledMachines":
      return variables.breakdowns && buildings.some((building) => canBreakDown(state, building)) ? true : null;
    case "sparklingPark":
      return variables.cleanliness ? true : null;
    case "wordOfMouth": {
      const rating = ratingOf(today);
      // Arrondie comme à l'écran : une note affichée « 4 » compte.
      return rating === null ? null : Math.round(rating * 100) / 100 >= settings.minRating;
    }
    case "guardedSwim": {
      const { attracted } = attendanceOf(state);
      if (!variables.lifeguards || !attracted.some(({ model }) => effectsOf(state, model).needsLifeguard)) return null;
      return attracted.every(({ guarded }) => guarded);
    }
    case "expressQueue":
      return variables.queues ? buildings.every((building) => reportOf(state, today, building)?.status !== "blocked") : null;
    case "unitedTeam":
      return Object.values(today.staff).some((count) => count > 0) ? true : null;
    case "fullBellies":
      return variables.hunger ? today.hungry * 100 <= today.departures * settings.maxHungryPercent : null;
  }
}

/** Le soir, chaque série gagne un jour ou s'arrête. Une journée sans visiteur ne compte pas. */
export function countBuffDays(state: GameState, emit: Emit): void {
  const { buffs, today, variables } = state;
  if (!variables.buffs || today.arrivals === 0) return;
  for (const id of BUFFS) if (judge(state, id) === false) breakStreak(state, id, emit);
  change(state, emit, () => {
    for (const id of BUFFS) if (!buffs.lostToday.includes(id) && judge(state, id)) buffs.days[id] += 1;
  });
}

/** Pour les tests : ajoute des jours sans faute à toutes les séries. */
export function addBuffDays(state: GameState, days: number, emit: Emit): void {
  change(state, emit, () => {
    for (const id of BUFFS) state.buffs.days[id] += days;
  });
}

/** Pour les tests : toutes les séries repartent de zéro, et la journée en cours compte encore. */
export function resetBuffs(state: GameState, emit: Emit): void {
  change(state, emit, () => Object.assign(state.buffs, newBuffs()));
}

/** Pour les tests : un buff toujours actif, jamais actif, ou de nouveau gagné par ses séries avec null. Les séries continuent dessous. */
export function forceBuff(state: GameState, buff: BuffKey, mode: ForcedBuff | null, emit: Emit): void {
  change(state, emit, () => {
    const { [buff]: _, ...others } = state.buffs.forced ?? {};
    state.buffs.forced = mode ? { ...others, [buff]: mode } : others;
  });
}
