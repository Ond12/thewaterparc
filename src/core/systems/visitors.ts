import balance from "../../catalog/balance.json" with { type: "json" };
import staffing from "../../catalog/staff.json" with { type: "json" };
import settings from "../../catalog/visitors.json" with { type: "json" };
import { runningAnimationOf } from "../animations.ts";
import { buffEffectOf } from "../buffs.ts";
import { isAttraction, NEEDS, prestigeOf, reliefOf, useTicksOf, type ModelId } from "../catalog.ts";
import { themedVisitorsOf } from "../season.ts";
import { arrivalJoyOf, effectsOf, parkEffectOf, seatsOf } from "../effects.ts";
import { closureOf, placeOf } from "../places.ts";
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
import { statEffectOf } from "../training.ts";
import { currentWeatherOf, weatherOf } from "../weather.ts";
import { mainComplaintOf, occupancyOf, type Occupancy } from "../stats.ts";
import { sellEntry } from "./finance.ts";

export type Attendance = {
  /** Chaque attraction, et les visiteurs qu'elle attire. */
  attracted: { model: ModelId; level: number; visitors: number; guarded: boolean }[];
  base: number;
  /** 1 au départ, plus ce qu'apporte chaque attraction au-delà du niveau 3. */
  prestige: number;
  /** Le joueur ne le choisit pas : il suit le prestige du parc. */
  entryPriceCents: number;
  /** Note moyenne récente, ou null si le parc n'en a pas encore. */
  rating: number | null;
  reputationFactor: number;
  /** Effet de l'animation en cours : 1 sans animation. */
  animationFactor: number;
  /** Effet de la météo, moyenne de toutes les attractions. */
  weatherFactor: number;
  /** Effet des buffs du parc : 1 sans buff. */
  buffFactor: number;
  /** Effet de la vigilance des maîtres-nageurs, sur la part du public venue pour une attraction surveillée. */
  trainingFactor: number;
  expected: number;
};

/**
 * Les maîtres-nageurs vont d'abord aux attractions les plus attirantes. Sans surveillance, une attraction reçoit moins de monde,
 * sauf si elle peut s'en passer.
 */
function attractedBy(state: DeepReadonly<GameState>): Attendance["attracted"] {
  const attracted = state.buildings
    .filter(({ model }) => isAttraction(model))
    .map(({ model, level }) => ({ model, level, visitors: themedVisitorsOf(state, model, level) }));
  const needsLifeguard = ({ model }: { model: ModelId }) => effectsOf(state, model).needsLifeguard;
  const guarded = new Set(
    attracted
      .filter(needsLifeguard)
      .sort((a, b) => b.visitors - a.visitors)
      .slice(0, state.variables.lifeguards ? state.staff.lifeguard : undefined)
      .map(({ model }) => model),
  );
  return attracted.map((item) =>
    guarded.has(item.model) || !needsLifeguard(item)
      ? { ...item, guarded: true }
      : { ...item, guarded: false, visitors: Math.round((item.visitors * staffing.unguardedVisitorsPercent) / 100) },
  );
}

/** Part de la fréquentation attirée par les attractions ouvertes en ce moment. */
function openShareOf(state: GameState): number {
  if (!state.buildings.some(closureOf)) return 1;
  const { attracted, base } = attendanceOf(state);
  const open = new Set(state.buildings.filter((building) => !closureOf(building)).map(({ model }) => model));
  return base === 0 ? 0 : attracted.reduce((sum, { model, visitors }) => sum + (open.has(model) ? visitors : 0), 0) / base;
}

function weatherFactorOf(state: DeepReadonly<GameState>, attracted: Attendance["attracted"], base: number): number {
  const kind = currentWeatherOf(state);
  const { visitorsPercent } = weatherOf(kind);
  if (base === 0) return visitorsPercent / 100;
  const coming = attracted.reduce((sum, { model, visitors }) => {
    const sheltered = kind === "rain" && effectsOf(state, model).rainproof;
    return sum + (visitors * (sheltered ? effectsOf(state, model).rainPercent : visitorsPercent)) / 100;
  }, 0);
  return coming / base;
}

/** Détail du calcul des visiteurs attendus sur une journée entière. */
export function attendanceOf(state: DeepReadonly<GameState>): Attendance {
  const attracted = attractedBy(state);
  const base = attracted.reduce((sum, { visitors }) => sum + visitors, 0);
  const prestige = attracted.reduce((sum, { model, level }) => sum + (prestigeOf(model, level) * effectsOf(state, model).prestigePercent) / 100, 1);
  const entryPriceCents = Math.round(balance.entryPriceCents * prestige);
  const rating = reputationOf(state.history);
  const reputationFactor = state.variables.reputation ? reputationFactorOf(rating) : 1;
  const animationFactor = 1 + (runningAnimationOf(state)?.visitorsPercent ?? 0) / 100;
  const weatherFactor = weatherFactorOf(state, attracted, base);
  const buffFactor = 1 + buffEffectOf(state, "visitors") / 100;
  const watched = attracted.reduce((sum, { model, visitors, guarded }) => sum + (guarded && effectsOf(state, model).needsLifeguard ? visitors : 0), 0);
  const trainingFactor = base === 0 ? 1 : 1 + ((statEffectOf(state, "vigilance") / 100) * watched) / base;
  const expected = Math.round(base * reputationFactor * animationFactor * weatherFactor * buffFactor * trainingFactor);
  return { attracted, base, prestige, entryPriceCents, rating, reputationFactor, animationFactor, weatherFactor, buffFactor, trainingFactor, expected };
}

export const entryPriceOf = (state: DeepReadonly<GameState>): number => attendanceOf(state).entryPriceCents;

/** Le snack coûte une petite part de l'entrée : il sert à la note plus qu'aux recettes. */
export const snackPriceOf = (state: DeepReadonly<GameState>): number => Math.round((entryPriceOf(state) * balance.snackPricePercent) / 100);

export const expectedVisitors = (state: DeepReadonly<GameState>): number => attendanceOf(state).expected;

export function updateArrivals(state: GameState): void {
  if (state.clock.tick > settings.arrivalsStopAtTick) return;
  const perTick = (expectedVisitors(state) * openShareOf(state)) / settings.arrivalsStopAtTick;
  if (perTick === 0) return;
  let count = Math.floor(perTick);
  if (nextRandom(state) < perTick - count) count += 1;
  for (let i = 0; i < count; i++) welcome(state);
}

function welcome(state: GameState): void {
  sellEntry(state, entryPriceOf(state));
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
    leaveAt: state.clock.tick + Math.round((between(state, settings.stayTicks) * parkEffectOf(state, "stayPercent")) / 100),
    lastBuilding: null,
    complaints: noComplaints(),
  };
  // La visite commence toujours par les vestiaires, les moins chargés s'il y en a plusieurs.
  const occupancy = occupancyOf(state);
  const rooms = state.buildings.filter(({ model }) => model === "changingRooms").filter((building) => !closureOf(building));
  const first = best(rooms, (room) => -waitAt(state, room, occupancy.get(room.id)));
  if (first) walkTo(state, visitor, first);
  changeSatisfaction(state, visitor, (runningAnimationOf(state)?.satisfaction ?? 0) + buffEffectOf(state, "satisfaction") + statEffectOf(state, "welcome") + arrivalJoyOf(state));
  state.visitors.push(visitor);
}

/** Renvoie les notes données par ceux qui viennent de partir. */
export function updateVisitors(state: GameState): number[] {
  const occupancy = occupancyOf(state);
  const gone = new Set<number>();
  const ratings: number[] = [];
  for (const visitor of state.visitors) {
    feelNeeds(state, visitor);
    act(state, visitor, occupancy);
    if (visitor.activity.kind === "leaving" && visitor.activity.ticksLeft <= 0) {
      ratings.push(rate(state, visitor));
      gone.add(visitor.id);
    }
  }
  if (gone.size > 0) state.visitors = state.visitors.filter(({ id }) => !gone.has(id));
  return ratings;
}

/** À la fermeture, ceux qui restent partent et notent le parc aussitôt. */
export function sendEveryoneHome(state: GameState): void {
  for (const visitor of state.visitors) rate(state, visitor);
  state.visitors = [];
}

/** Un élément ferme ou vient d'être vendu : ceux qui y étaient ou y allaient cherchent autre chose. */
export function evacuate(state: GameState, building: number, react: (visitor: Visitor) => void = () => {}): void {
  for (const visitor of state.visitors) {
    if ("building" in visitor.activity && visitor.activity.building === building) {
      if (visitor.activity.kind !== "walking") react(visitor);
      visitor.activity = { kind: "idle" };
    }
  }
}

function feelNeeds(state: GameState, visitor: Visitor): void {
  const { needPercent } = weatherOf(currentWeatherOf(state));
  for (const need of NEEDS) {
    if (!state.variables[need]) {
      visitor.needs[need] = 0;
      continue;
    }
    visitor.needs[need] = Math.min(100, visitor.needs[need] + (settings.needPerTick[need] * (needPercent[need] ?? 100)) / 100);
    if (visitor.needs[need] >= settings.urgentNeed) {
      suffer(state, visitor, need, settings.urgentPenaltyPerTick);
    }
  }
}

export function changeSatisfaction(state: GameState, visitor: Visitor, change: number): void {
  if (!state.variables.satisfaction) return;
  visitor.satisfaction = Math.min(100, Math.max(0, visitor.satisfaction + change));
}

/** Coupe ou remet une variable. Un besoin coupé tombe aussitôt à zéro, même pendant la pause. */
export function setVariable(state: GameState, variable: Variable, on: boolean): void {
  state.variables[variable] = on;
  const need = NEEDS.find((item) => item === variable);
  if (need && !on) for (const visitor of state.visitors) visitor.needs[need] = 0;
}

/** `ticks` : poids de la gêne face aux autres plaintes, en tours. Un incident pèse plus qu'un tour d'attente. */
export function suffer(state: GameState, visitor: Visitor, complaint: Complaint, penalty: number, ticks = 1): void {
  changeSatisfaction(state, visitor, -penalty);
  visitor.complaints[complaint] += ticks;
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
      const patience = 1 + buffEffectOf(state, "patience") / 100;
      if (waited > settings.patienceTicks * patience) {
        const { model } = state.buildings.find(({ id }) => id === activity.building)!;
        const weatherPercent = weatherOf(currentWeatherOf(state)).queuePenaltyPercent;
        suffer(state, visitor, "queue", (settings.queuePenaltyPerTick * effectsOf(state, model).queuePenaltyPercent * weatherPercent) / 10_000);
      }
      if (waited >= settings.giveUpTicks * patience) {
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
    const useful = state.buildings.filter(({ model }) => reliefOf(model)[need] !== undefined).filter((building) => !closureOf(building));
    const crowded = useful.filter(({ id }) => (occupancy.get(id)?.queue.length ?? 0) > 0).map(({ id }) => id);
    const target = pick(state, useful, (building) => {
      const relief = Math.min(visitor.needs[need], reliefOf(building.model)[need] ?? 0);
      const wait = waitAt(state, building, occupancy.get(building.id));
      const novelty = building.id === visitor.lastBuilding ? settings.repeatFactor : 1;
      const crowdedElsewhere = crowded.some((id) => id !== building.id);
      const refuge = crowdedElsewhere ? effectsOf(state, building.model).crowdedChoicePercent / 100 : 1;
      return (novelty * refuge * relief) / (settings.walkTicks[0]! + wait + useTicksOf(building.model));
    });
    if (target) return target;
  }
  return null;
}

/** Attente estimée, en tours. */
function waitAt(state: GameState, building: Building, place: Occupancy | undefined): number {
  if (!state.variables.queues) return 0;
  const capacity = seatsOf(state, building);
  const ahead = (place?.using ?? 0) + (place?.queue.length ?? 0) + 1 - capacity;
  return ahead <= 0 ? 0 : (ahead * useTicksOf(building.model)) / capacity;
}

/** Sans plan du parc, la durée d'un trajet est tirée au hasard. */
function walkTo(state: GameState, visitor: Visitor, { id }: Building): void {
  visitor.activity = { kind: "walking", building: id, ticksLeft: between(state, settings.walkTicks) };
}

function rate(state: GameState, visitor: Visitor): number {
  const rating = 1 + Math.round(visitor.satisfaction / 25);
  state.today.departures += 1;
  state.today.ratingSum += rating;
  if (visitor.needs.hunger >= settings.urgentNeed) state.today.hungry += 1;
  const complaint = mainComplaintOf(visitor.complaints);
  if (complaint && visitor.complaints[complaint] >= settings.minComplaintTicks) state.today.complaints[complaint] += 1;
  return rating;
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
