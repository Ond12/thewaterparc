import { describe, expect, it } from "vitest";
import { NEEDS, type ModelId } from "../src/core/catalog.ts";
import { GameSession } from "../src/core/session.ts";
import { VARIABLES, type Variable } from "../src/core/state.ts";
import { occupancyOf } from "../src/core/stats.ts";
import { expectedVisitors } from "../src/core/systems/visitors.ts";

const TOILETS = 6;

function openPark(...off: Variable[]) {
  const session = GameSession.create(3, "easy");
  session.admin({ type: "setCash", cents: 100_000_000 });
  const models: ModelId[] = ["changingRooms", "straightSlide", "wavePool", "lazyRiver", "tubeSlide", "toilets", "snackBar"];
  for (const model of models) session.dispatch({ type: "build", model });
  for (const variable of off) set(session, variable, false);
  session.dispatch({ type: "startDay" });
  return session;
}

const set = (session: GameSession, variable: Variable, on: boolean) =>
  session.admin({ type: "setVariable", variable, on });

/** Joue le reste de la journée tour par tour et compte les tours où une situation se présente. */
function countTicks(session: GameSession, check: () => boolean): number {
  let count = 0;
  while (session.state.clock.phase === "open") {
    session.advance(100);
    if (check()) count += 1;
  }
  return count;
}

describe.each(NEEDS)("besoin coupé : %s", (need) => {
  it("tombe aussitôt à zéro, y reste sans plainte, puis remonte une fois remis", () => {
    const session = openPark();
    session.advance(30_000);
    const values = () => session.state.visitors.map((visitor) => visitor.needs[need]);
    expect(Math.max(...values())).toBeGreaterThan(0);
    set(session, need, false);
    expect(Math.max(...values())).toBe(0);
    session.advance(20_000);
    expect(values().length).toBeGreaterThan(0);
    expect(Math.max(...values())).toBe(0);
    set(session, need, true);
    session.advance(5_000);
    expect(Math.max(...values())).toBeGreaterThan(0);
  });

  it("ne provoque aucune plainte de la journée, sans toucher aux autres besoins", () => {
    const session = openPark(need);
    session.advance(60_000);
    const [other] = NEEDS.filter((item) => item !== need);
    expect(session.state.visitors.some((visitor) => visitor.needs[other!] > 0)).toBe(true);
    session.admin({ type: "finishDay" });
    expect(session.state.today.complaints[need]).toBe(0);
  });
});

it("hygiène coupée : plus personne ne va aux toilettes", () => {
  const session = openPark("hygiene");
  expect(countTicks(session, () => (occupancyOf(session.state).get(TOILETS)?.using ?? 0) > 0)).toBe(0);
});

it("satisfaction coupée : elle ne bouge plus", () => {
  const session = openPark("satisfaction");
  const moved = countTicks(session, () => session.state.visitors.some(({ satisfaction }) => satisfaction !== 55));
  expect(moved).toBe(0);
  expect(session.state.today.departures).toBeGreaterThan(0);
});

it("temps de marche coupé : un trajet se termine au tour suivant", () => {
  const nearlyThere = (session: GameSession) => () =>
    session.state.visitors.some(({ activity }) => activity.kind === "walking" && activity.ticksLeft < 25);
  const slow = openPark();
  expect(countTicks(slow, nearlyThere(slow))).toBeGreaterThan(0);
  const fast = openPark("walking");
  expect(countTicks(fast, nearlyThere(fast))).toBe(0);
  expect(fast.state.today.arrivals).toBeGreaterThan(0);
});

it("files coupées : personne n'attend, et la capacité s'applique de nouveau une fois remises", () => {
  const session = openPark("queues");
  const { state } = session;
  const waiting = countTicks(session, () =>
    state.visitors.some(({ activity }) => activity.kind === "queueing" && state.clock.tick - activity.since > 0),
  );
  expect(waiting).toBe(0);

  const crowded = openPark("queues");
  const using = () => occupancyOf(crowded.state).get(TOILETS)?.using ?? 0;
  while (using() <= 8 && crowded.state.clock.phase === "open") crowded.advance(100);
  expect(using()).toBeGreaterThan(8);
  set(crowded, "queues", true);
  crowded.advance(4_100);
  expect(using()).toBeLessThanOrEqual(8);
});

it("prix coupé : ni l'entrée ni le snack ne font fuir", () => {
  const session = openPark();
  session.dispatch({ type: "setPrice", item: "entry", cents: 100_000 });
  session.dispatch({ type: "setPrice", item: "snack", cents: 100_000 });
  expect(expectedVisitors(session.state)).toBe(0);
  set(session, "price", false);
  expect(expectedVisitors(session.state)).toBe(242);
  session.admin({ type: "finishDay" });
  expect(session.state.today.snackIncomeCents).toBeGreaterThan(0);
  expect(session.state.today.complaints.snackPrice).toBe(0);
});

it("effet de la note coupé : la fréquentation ne suit plus la note", () => {
  const session = openPark();
  session.admin({ type: "finishDay" });
  set(session, "reputation", false);
  const neutral = expectedVisitors(session.state);
  set(session, "reputation", true);
  const { departures, ratingSum } = session.state.today;
  expect(Math.sign(expectedVisitors(session.state) - neutral)).toBe(Math.sign(ratingSum / departures - 3.5));
  expect(neutral).toBe(242);
});

it("tout couper laisse la journée se terminer, et le réglage est sauvegardé", () => {
  const session = openPark(...VARIABLES);
  session.admin({ type: "finishDay" });
  expect(session.state.clock.phase).toBe("report");
  expect(session.state.today.arrivals).toBeGreaterThan(0);
  expect(GameSession.load(session.save()).state.variables).toEqual(session.state.variables);
});

it("une variable inconnue est refusée", () => {
  expect(set(GameSession.create(1, "easy"), "toString" as Variable, false)).toEqual({ ok: false, reason: "unknownVariable" });
});
