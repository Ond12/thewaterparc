import settings from "../../catalog/maintenance.json" with { type: "json" };
import { isAttraction, capacityOf } from "../catalog.ts";
import { effectsOf } from "../effects.ts";
import type { Emit } from "../events.ts";
import { nextRandom } from "../lib/random.ts";
import { closureOf, placeOf } from "../places.ts";
import { statEffectOf } from "../training.ts";
import type { Building, DeepReadonly, GameState, Visitor } from "../state.ts";
import { evacuate, suffer } from "./visitors.ts";

/** Un service n'a pas de machine, et certaines attractions sont faites pour durer. */
export const canBreakDown = (state: DeepReadonly<GameState>, { model }: DeepReadonly<Building>): boolean =>
  isAttraction(model) && effectsOf(state, model).wearPercent > 0;

/** Un tour d'entretien : pannes, réparations, puis nettoyage. */
export function updateMaintenance(state: GameState, emit: Emit): void {
  const closedBefore = new Set(state.buildings.filter(closureOf).map(({ id }) => id));
  if (state.help.waitTicks > 0) state.help.waitTicks -= 1;
  if (state.variables.breakdowns) drawBreakdowns(state, emit);
  sendTechnicians(state);
  sendCleaners(state);
  for (const building of state.buildings) {
    const closure = closureOf(building);
    if (closure === "broken") placeOf(state, building.id).brokenTicks += 1;
    if (closure === "dirty") placeOf(state, building.id).dirtyTicks += 1;
    if (!closure && closedBefore.has(building.id)) emit({ type: "reopened", building: building.id, model: building.model });
  }
}

function drawBreakdowns(state: GameState, emit: Emit): void {
  for (const building of state.buildings) {
    if (building.repairTicks !== null || building.wear <= settings.safeWear || !canBreakDown(state, building)) continue;
    if (nextRandom(state) < breakdownRiskOf(building.wear)) breakDown(state, building, emit);
  }
}

/** Risque de panne à chaque tour : aucun tant que l'attraction est bien entretenue, puis il monte de plus en plus vite avec l'usure. */
export const breakdownRiskOf = (wear: number): number => (wear <= settings.safeWear ? 0 : (wear / 100) ** 2 * settings.maxBreakdownPerTick);

export function breakDown(state: GameState, building: Building, emit: Emit): void {
  building.repairTicks = settings.repairTicks;
  evacuate(state, building.id, (visitor) => suffer(state, visitor, "breakdown", settings.breakdownPenalty, settings.breakdownWeightTicks));
  emit({ type: "closed", building: building.id, model: building.model, cause: "broken" });
}

/** Un technicien par panne, la plus avancée d'abord. Les autres entretiennent les attractions les plus usées. */
function sendTechnicians(state: GameState): void {
  let free = state.staff.technician;
  const speed = 1 + statEffectOf(state, "repair") / 100;
  const broken = state.buildings.filter((building) => building.repairTicks !== null);
  broken.sort((a, b) => a.repairTicks! - b.repairTicks! || a.id - b.id);
  for (const building of broken.slice(0, free)) {
    advanceRepair(building, speed);
  }
  free -= Math.min(free, broken.length);
  const worn = state.buildings.filter(({ repairTicks, wear }) => repairTicks === null && wear > settings.upkeepAboveWear);
  worn.sort((a, b) => b.wear - a.wear || a.id - b.id);
  for (const building of worn.slice(0, free)) building.wear = Math.max(0, building.wear - settings.upkeepPerTick * speed);
  state.today.work.technician += Math.min(state.staff.technician, broken.length + worn.length);
}

function advanceRepair(building: Building, ticks: number): void {
  building.repairTicks = Math.max(0, building.repairTicks! - ticks);
  if (building.repairTicks === 0) repair(building);
}

function repair(building: Building): void {
  building.repairTicks = null;
  building.wear = 0;
}

/** Chaque agent va au plus sale. */
function sendCleaners(state: GameState): void {
  const dirty = state.buildings.filter(({ cleanliness }) => cleanliness < settings.cleanBelow);
  dirty.sort((a, b) => a.cleanliness - b.cleanliness || a.id - b.id);
  const speed = 1 + statEffectOf(state, "speed") / 100;
  for (const building of dirty.slice(0, state.staff.cleaner)) {
    clean(building, settings.cleaningPerTick * speed);
  }
  state.today.work.cleaner += Math.min(state.staff.cleaner, dirty.length);
}

function clean(building: Building, amount: number): void {
  building.cleanliness = Math.min(100, building.cleanliness + amount);
  if (building.cleanliness >= settings.reopenAt) building.tooDirty = false;
}

/**
 * Ce que le joueur peut faire de ses mains sur un élément : réparer d'abord, nettoyer ensuite, ou rien.
 * `helpBelow` reste au-dessus de `cleanBelow` : les agents tiennent un lieu tout près de `cleanBelow`, et le bouton clignoterait à ce niveau.
 */
export function helpNeededBy({ repairTicks, cleanliness }: DeepReadonly<Building>): "repair" | "clean" | null {
  return repairTicks !== null ? "repair" : cleanliness < settings.helpBelow ? "clean" : null;
}

/** Un coup de main du joueur, puis une attente avant le suivant. */
export function giveHelp(state: GameState, building: Building, emit: Emit): void {
  const wasClosed = closureOf(building) !== null;
  if (helpNeededBy(building) === "repair") advanceRepair(building, settings.helpRepairTicks);
  else clean(building, settings.helpCleaning);
  state.help.waitTicks = settings.helpWaitTicks;
  state.records.helps += 1;
  if (wasClosed && !closureOf(building)) emit({ type: "reopened", building: building.id, model: building.model });
}

/** Une utilisation salit et use l'élément. Avec plus de places, chaque visite se voit moins. */
export function wearOut(state: GameState, building: Building, emit: Emit): void {
  const capacity = capacityOf(building.model, building.level);
  const { wearPercent, dirtPercent } = effectsOf(state, building.model);
  if (state.variables.breakdowns && isAttraction(building.model)) {
    building.wear = Math.min(100, building.wear + (settings.wearPerUse * wearPercent * (100 - statEffectOf(state, "prevention"))) / 10_000 / capacity);
  }
  if (state.variables.cleanliness) soil(state, building, (settings.dirtPerUse * dirtPercent * (100 - statEffectOf(state, "care"))) / 10_000 / capacity, emit);
}

export function soil(state: GameState, building: Building, dirt: number, emit: Emit): void {
  building.cleanliness = Math.max(0, building.cleanliness - dirt);
  if (building.tooDirty || building.cleanliness >= settings.closeBelow) return;
  building.tooDirty = true;
  evacuate(state, building.id, (visitor) => suffer(state, visitor, "dirt", settings.unpleasantPenalty, settings.unpleasantWeightTicks));
  emit({ type: "closed", building: building.id, model: building.model, cause: "dirty" });
}

/** Un lieu mal tenu déplaît à ceux qui l'utilisent. */
export function dislikeDirt(state: GameState, visitor: Visitor, { cleanliness }: Building): void {
  if (cleanliness < settings.unpleasantBelow) suffer(state, visitor, "dirt", settings.unpleasantPenalty, settings.unpleasantWeightTicks);
}

/** Chaque nuit, une équipe extérieure répare tout et nettoie en partie : même sans personnel, tout rouvre le matin. */
export function restoreOvernight(state: GameState): void {
  for (const building of state.buildings) {
    if (building.repairTicks !== null) repair(building);
    building.cleanliness += ((100 - building.cleanliness) * settings.nightCleaningPercent) / 100;
    building.tooDirty = false;
  }
}

/** Grand ménage : tout est réparé, propre, et rouvre aussitôt. */
export function restoreEverything(state: GameState, emit: Emit): void {
  const closed = state.buildings.filter(closureOf);
  clearMaintenance(state, "cleanliness");
  clearMaintenance(state, "breakdowns");
  for (const { id, model } of closed) emit({ type: "reopened", building: id, model });
}

/** Variable coupée : tout redevient neuf aussitôt. */
export function clearMaintenance(state: GameState, variable: "cleanliness" | "breakdowns"): void {
  for (const building of state.buildings) {
    if (variable === "breakdowns") repair(building);
    else Object.assign(building, { cleanliness: 100, tooDirty: false });
  }
}
