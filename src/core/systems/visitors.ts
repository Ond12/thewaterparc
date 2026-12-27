import settings from "../../catalog/visitors.json" with { type: "json" };
import { isAttraction, NEEDS, prestigeOf, reliefOf, statsOf, useTicksOf, visitorsOf, type ModelId, type Need } from "../catalog.ts";
import { factorsOf } from "../difficulty.ts";
import { placeOf } from "../places.ts";
import { nextRandom } from "../lib/random.ts";
import { reputationFactorOf, reputationOf } from "../reputation.ts";
import {
  noComplaints,
  type Building,
  type Complaint,
  type DeepReadonly,
  type GameState,
  type Variable,
  type Visitor,
} from "../state.ts";
import { mainComplaintOf, occupancyOf, type Occupancy } from "../stats.ts";
import { sellEntry } from "./finance.ts";

export type Attendance = {
  /** Le meilleur exemplaire de chaque attraction différente, et les visiteurs qu'il attire. */
  attracted: { model: ModelId; level: number; visitors: number }[];
  base: number;
  /** Moyenne des attractions, selon les visiteurs que chacune attire. 1 sans attraction. */
  prestige: number;
  /** À partir de ce prix d'entrée, plus personne ne vient. */
  entryPriceLimitCents: number;
  priceFactor: number;
  /** Note moyenne récente, ou null si le parc n'en a pas encore. */
  rating: number | null;
  reputationFactor: number;
  difficultyFactor: number;
  expected: number;
};

/** Un double n'attire personne de plus : seul le meilleur niveau de chaque attraction compte. */
function attractedBy(state: DeepReadonly<GameState>): Attendance["attracted"] {
  const levels = new Map<ModelId, number>();
  for (const { model, level } of state.buildings) {
    if (isAttraction(model)) levels.set(model, Math.max(level, levels.get(model) ?? level));
  }
  return [...levels].map(([model, level]) => ({ model, level, visitors: visitorsOf(model, level) }));
}

/** Détail du calcul des visiteurs attendus sur une journée entière. */
export function attendanceOf(state: DeepReadonly<GameState>): Attendance {
  const attracted = attractedBy(state);
  const base = attracted.reduce((sum, { visitors }) => sum + visitors, 0);
  const prestige =
    base === 0 ? 1 : attracted.reduce((sum, { level, visitors }) => sum + visitors * prestigeOf(level), 0) / base;
  const entryPriceLimitCents = settings.entryPriceLimitCents * prestige;
  const priceFactor = state.variables.price
    ? Math.max(0, settings.freeEntryFactor * (1 - state.finance.entryPriceCents / entryPriceLimitCents))
    : 1;
  const rating = reputationOf(state.history);
  const reputationFactor = state.variables.reputation ? reputationFactorOf(rating) : 1;
  const difficultyFactor = factorsOf(state.difficulty).visitors;
  const expected = Math.round(base * priceFactor * reputationFactor * difficultyFactor);
  return { attracted, base, prestige, entryPriceLimitCents, priceFactor, rating, reputationFactor, difficultyFactor, expected };
}

/** Le prix d'entrée où plus personne ne vient, avec le prestige du parc. */
export const entryPriceLimitOf = (state: DeepReadonly<GameState>): number => attendanceOf(state).entryPriceLimitCents;

export const expectedVisitors = (state: DeepReadonly<GameState>): number => attendanceOf(state).expected;

export function updateArrivals(state: GameState): void {
  if (state.clock.tick > settings.arrivalsStopAtTick) return;
  const perTick = expectedVisitors(state) / settings.arrivalsStopAtTick;
  if (perTick === 0) return;
  let count = Math.floor(perTick);
  if (nextRandom(state) < perTick - count) count += 1;
  for (let i = 0; i < count; i++) welcome(state);
}

function welcome(state: GameState): void {
  sellEntry(state);
  state.today.arrivals += 1;
  const visitor: Visitor = {
    id: state.nextVisitorId++,
    needs: {
      fun: between(state, settings.startNeeds.fun),
      hunger: between(state, settings.startNeeds.hunger),
      rest: between(state, settings.startNeeds.rest),
      hygiene: between(state, settings.startNeeds.hygiene),
    },
    satisfaction: settings.startSatisfaction,
    activity: { kind: "idle" },
    leaveAt: state.clock.tick + between(state, settings.stayTicks),
    lastBuilding: null,
    snackBudgetCents: Math.round(between(state, settings.snackBudgetCents) * attendanceOf(state).prestige),
    complaints: noComplaints(),
  };
  // La visite commence toujours par les vestiaires, les moins chargés s'il y en a plusieurs.
  const occupancy = occupancyOf(state);
  const rooms = state.buildings.filter(({ model }) => model === "changingRooms");
  const first = best(rooms, (room) => -waitAt(state, room, occupancy.get(room.id)));
  if (first) walkTo(state, visitor, first);
  state.visitors.push(visitor);
}

export function updateVisitors(state: GameState): void {
  const occupancy = occupancyOf(state);
  const gone = new Set<number>();
  for (const visitor of state.visitors) {
    feelNeeds(state, visitor);
    act(state, visitor, occupancy);
    if (visitor.activity.kind === "leaving" && visitor.activity.ticksLeft <= 0) {
      rate(state, visitor);
      gone.add(visitor.id);
    }
  }
  if (gone.size > 0) state.visitors = state.visitors.filter(({ id }) => !gone.has(id));
}

/** À la fermeture, ceux qui restent partent et notent le parc aussitôt. */
export function sendEveryoneHome(state: GameState): void {
  for (const visitor of state.visitors) rate(state, visitor);
  state.visitors = [];
}

/** Un élément vient d'être vendu : ceux qui y étaient ou y allaient cherchent autre chose. */
export function releaseVisitorsOf(state: GameState, building: number): void {
  for (const visitor of state.visitors) {
    if ("building" in visitor.activity && visitor.activity.building === building) {
      visitor.activity = { kind: "idle" };
    }
  }
}

function feelNeeds(state: GameState, visitor: Visitor): void {
  const speed = factorsOf(state.difficulty).needs;
  for (const need of NEEDS) {
    if (!state.variables[need]) {
      visitor.needs[need] = 0;
      continue;
    }
    visitor.needs[need] = Math.min(100, visitor.needs[need] + settings.needPerTick[need] * speed);
    if (visitor.needs[need] >= settings.urgentNeed) {
      suffer(state, visitor, complaintFor(state, visitor, need), settings.urgentPenaltyPerTick);
    }
  }
}

function complaintFor(state: GameState, visitor: Visitor, need: Need): Complaint {
  const tooExpensive =
    need === "hunger" &&
    snackBudgetOf(state, visitor) < state.finance.snackPriceCents &&
    state.buildings.some(({ model }) => model === "snackBar");
  return tooExpensive ? "snackPrice" : need;
}

export function changeSatisfaction(state: GameState, visitor: Visitor, change: number): void {
  if (!state.variables.satisfaction) return;
  visitor.satisfaction = Math.min(100, Math.max(0, visitor.satisfaction + change));
}

/** Ce que le visiteur accepte de payer au snack : sans limite quand le prix est coupé. */
export const snackBudgetOf = (state: GameState, visitor: Visitor): number =>
  state.variables.price ? visitor.snackBudgetCents : Infinity;

/** Coupe ou remet une variable. Un besoin coupé tombe aussitôt à zéro, même pendant la pause. */
export function setVariable(state: GameState, variable: Variable, on: boolean): void {
  state.variables[variable] = on;
  const need = NEEDS.find((item) => item === variable);
  if (need && !on) for (const visitor of state.visitors) visitor.needs[need] = 0;
}

function suffer(state: GameState, visitor: Visitor, complaint: Complaint, penalty: number): void {
  changeSatisfaction(state, visitor, -penalty);
  visitor.complaints[complaint] += 1;
}

function act(state: GameState, visitor: Visitor, occupancy: Map<number, Occupancy>): void {
  const { activity } = visitor;
  const { tick } = state.clock;
  switch (activity.kind) {
    case "using":
      return;
    case "leaving":
      activity.ticksLeft -= 1;
      return;
  }
  if (tick >= visitor.leaveAt || visitor.satisfaction <= 0) {
    visitor.activity = { kind: "leaving", ticksLeft: settings.leaveTicks };
    return;
  }
  switch (activity.kind) {
    case "walking":
      activity.ticksLeft -= 1;
      if (activity.ticksLeft <= 0 || !state.variables.walking) {
        visitor.activity = { kind: "queueing", building: activity.building, since: tick };
      }
      return;
    case "queueing": {
      const waited = tick - activity.since;
      if (waited > settings.patienceTicks) suffer(state, visitor, "queue", settings.queuePenaltyPerTick);
      if (waited >= settings.giveUpTicks) {
        const place = placeOf(state, activity.building);
        place.gaveUp += 1;
        place.waitTicks += waited;
        place.longestWaitTicks = Math.max(place.longestWaitTicks, waited);
        visitor.activity = { kind: "idle" };
      }
      return;
    }
    case "strolling":
      activity.ticksLeft -= 1;
      if (activity.ticksLeft <= 0) visitor.activity = { kind: "idle" };
      return;
    case "idle": {
      const target = choose(state, visitor, occupancy);
      if (target) walkTo(state, visitor, target);
      else visitor.activity = { kind: "strolling", ticksLeft: settings.strollTicks };
    }
  }
}

/** Un élément qui répond au besoin le plus urgent : plus il est efficace et rapide, plus il attire. À défaut d'élément, on passe au besoin suivant. */
function choose(state: GameState, visitor: Visitor, occupancy: Map<number, Occupancy>): Building | null {
  const urgentFirst = NEEDS.filter((need) => visitor.needs[need] >= settings.calmNeed).sort(
    (a, b) => visitor.needs[b] - visitor.needs[a],
  );
  for (const need of urgentFirst) {
    const useful = state.buildings.filter(
      ({ model }) =>
        reliefOf(model)[need] !== undefined &&
        (model !== "snackBar" || snackBudgetOf(state, visitor) >= state.finance.snackPriceCents),
    );
    const target = pick(state, useful, (building) => {
      const relief = Math.min(visitor.needs[need], reliefOf(building.model)[need] ?? 0);
      const wait = waitAt(state, building, occupancy.get(building.id));
      const novelty = building.id === visitor.lastBuilding ? settings.repeatFactor : 1;
      return (novelty * relief) / (settings.walkTicks[0]! + wait + useTicksOf(building.model));
    });
    if (target) return target;
  }
  return null;
}

/** Attente estimée, en tours. */
function waitAt(state: GameState, { model, level }: Building, place: Occupancy | undefined): number {
  if (!state.variables.queues) return 0;
  const { capacity } = statsOf(model, level);
  const ahead = (place?.using ?? 0) + (place?.queue.length ?? 0) + 1 - capacity;
  return ahead <= 0 ? 0 : (ahead * useTicksOf(model)) / capacity;
}

/** Sans plan du parc, la durée d'un trajet est tirée au hasard. */
function walkTo(state: GameState, visitor: Visitor, { id }: Building): void {
  visitor.activity = { kind: "walking", building: id, ticksLeft: between(state, settings.walkTicks) };
}

function rate(state: GameState, visitor: Visitor): void {
  state.today.departures += 1;
  state.today.ratingSum += 1 + Math.round(visitor.satisfaction / 25);
  const complaint = mainComplaintOf(visitor.complaints);
  if (complaint && visitor.complaints[complaint] >= settings.minComplaintTicks) state.today.complaints[complaint] += 1;
}

/** Entier au hasard entre deux bornes comprises. */
function between(state: GameState, [low = 0, high = 0]: number[]): number {
  return low + Math.floor(nextRandom(state) * (high - low + 1));
}

/** Tirage au sort où chaque élément a autant de chances que son score. */
function pick<T>(state: GameState, items: readonly T[], score: (item: T) => number): T | null {
  const scores = items.map(score);
  let left = nextRandom(state) * scores.reduce((sum, value) => sum + value, 0);
  for (const [i, item] of items.entries()) {
    left -= scores[i] ?? 0;
    if (left < 0) return item;
  }
  return items.at(-1) ?? null;
}

function best<T>(items: readonly T[], score: (item: T) => number): T | null {
  let found: T | null = null;
  let top = -Infinity;
  for (const item of items) {
    const value = score(item);
    if (value > top) [found, top] = [item, value];
  }
  return found;
}
