import { describe, expect, it } from "vitest";
import type { ModelId } from "../src/core/catalog.ts";
import type { GameEvent } from "../src/core/events.ts";
import { forecastOf } from "../src/core/forecast.ts";
import { closureOf, reportOf } from "../src/core/places.ts";
import type { GameSession } from "../src/core/session.ts";
import type { Job } from "../src/core/staff.ts";
import { TICK_MS } from "../src/core/state.ts";
import { occupancyOf } from "../src/core/stats.ts";
import { breakdownRiskOf } from "../src/core/systems/maintenance.ts";
import { startWithoutGoals } from "./helpers.ts";

const POOL = 2;

function park(models: ModelId[] = ["paddlingPool"], staff: Partial<Record<Job, number>> = {}) {
  const session = startWithoutGoals(3);
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", ...models] as ModelId[]) session.dispatch({ type: "build", model });
  for (const [job, count] of Object.entries(staff)) for (let i = 0; i < count; i++) session.dispatch({ type: "hire", job: job as Job });
  return session;
}

const item = (session: GameSession, id = POOL) => session.state.buildings.find((building) => building.id === id)!;
const going = (session: GameSession, id = POOL) =>
  session.state.visitors.filter(({ activity }) => "building" in activity && activity.building === id).length;

function openWithCrowd(session: GameSession) {
  session.dispatch({ type: "startDay" });
  session.advance(500 * TICK_MS);
  while (occupancyOf(session.state).get(POOL)!.using === 0) session.advance(TICK_MS);
  return session;
}

describe("propreté", () => {
  it("baisse avec les visites, et un agent la remonte", () => {
    const [alone, helped] = [park(["sportsPool"]), park(["sportsPool"], { cleaner: 1 })];
    for (const session of [alone, helped]) {
      for (let day = 0; day < 3; day++) {
        session.dispatch({ type: "startDay" });
        session.admin({ type: "finishDay" });
      }
    }
    expect(item(alone).cleanliness).toBeLessThan(85);
    expect(item(helped).cleanliness).toBeGreaterThan(item(alone).cleanliness);
    expect(alone.state.today.work.cleaner).toBe(0);
    expect(helped.state.today.work.cleaner).toBeGreaterThan(0);
  });

  it("trop basse, elle ferme l'endroit jusqu'à ce qu'un agent l'ait assez nettoyé", () => {
    const session = openWithCrowd(park(["paddlingPool"], { cleaner: 1 }));
    const events: GameEvent[] = [];
    session.on((event) => events.push(event));
    expect(session.admin({ type: "soil", building: POOL })).toEqual({ ok: true });
    expect(closureOf(item(session))).toBe("dirty");
    expect(going(session)).toBe(0);
    expect(session.state.visitors.some(({ complaints }) => complaints.dirt > 0)).toBe(true);
    session.advance(500 * TICK_MS);
    expect(closureOf(item(session))).toBe("dirty");
    expect(going(session)).toBe(0);
    session.advance(150 * TICK_MS);
    expect(closureOf(item(session))).toBeNull();
    expect(events.map(({ type }) => type)).toEqual(["closed", "reopened"]);
  });
});

describe("pannes", () => {
  it("vident l'attraction, et un technicien la répare en 40 minutes du parc", () => {
    const session = openWithCrowd(park(["paddlingPool"], { technician: 1 }));
    session.admin({ type: "breakDown", building: POOL });
    expect(closureOf(item(session))).toBe("broken");
    expect(going(session)).toBe(0);
    expect(session.state.visitors.some(({ complaints }) => complaints.breakdown > 0)).toBe(true);
    session.advance(119 * TICK_MS);
    expect(closureOf(item(session))).toBe("broken");
    session.advance(TICK_MS);
    expect(item(session)).toMatchObject({ repairTicks: null, wear: 0 });
  });

  it("arrivent d'elles-mêmes sans entretien, et bien plus rarement avec un technicien", () => {
    const closedTicks = (technician: number) => {
      const session = park(["paddlingPool", "smallPool"], { lifeguard: 2, cleaner: 2, technician });
      let closed = 0;
      for (let day = 0; day < 20; day++) {
        session.dispatch({ type: "startDay" });
        session.admin({ type: "finishDay" });
        closed += Object.values(session.state.today.places).reduce((sum, { brokenTicks }) => sum + brokenTicks, 0);
      }
      return closed;
    };
    const alone = closedTicks(0);
    expect(alone).toBeGreaterThan(500);
    expect(closedTicks(1)).toBeLessThan(alone / 3);
  });

  it("deviennent plus probables avec l'usure, sans jamais être sûres", () => {
    const risks = [0, 10, 50, 100].map(breakdownRiskOf);
    expect(risks[0]).toBe(0);
    expect(risks).toEqual([...risks].sort((a, b) => a - b));
    expect(risks.at(-1)).toBeLessThan(0.01);
  });
});

it("une attraction fermée n'attire plus personne, et le bilan garde le temps de fermeture", () => {
  const session = park();
  session.dispatch({ type: "startDay" });
  session.admin({ type: "breakDown", building: POOL });
  session.advance(900 * TICK_MS);
  expect(session.state.today.arrivals).toBe(0);
  session.admin({ type: "finishDay" });
  expect(session.state.today.places[POOL]).toMatchObject({ openTicks: 0, brokenTicks: 1_800 });
  expect(reportOf(session.state, session.state.today, item(session))).toBeNull();
  expect(forecastOf(session.state).visitors).toBe(0);
});

it("la nuit, tout est réparé et rouvert, même sans personnel", () => {
  const session = park(["paddlingPool", "sportsPool", "toilets"]);
  session.dispatch({ type: "startDay" });
  session.admin({ type: "breakDown", building: 3 });
  session.admin({ type: "soil", building: 4 });
  session.admin({ type: "finishDay" });
  expect(session.state.buildings.filter(closureOf)).toHaveLength(2);
  session.dispatch({ type: "startDay" });
  expect(session.state.buildings.filter(closureOf)).toHaveLength(0);
  expect(item(session, 4).cleanliness).toBe(50);
});

it("un parc sans aucun employé gagne quand même de l'argent, longtemps", () => {
  const session = park(["paddlingPool", "smallPool", "toilets", "snackBar"]);
  const cash = () => session.state.finance.cashCents;
  for (let day = 0; day < 40; day++) {
    const before = cash();
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
    expect(cash()).toBeGreaterThan(before);
  }
});

describe("commandes et variables de test", () => {
  it("refusent ce qui n'a pas de sens", () => {
    const session = park();
    const run = (type: "soil" | "breakDown", building: number) => session.admin({ type, building });
    expect(run("breakDown", 1)).toEqual({ ok: false, reason: "neverBreaks" });
    expect(run("soil", 9)).toEqual({ ok: false, reason: "unknownBuilding" });
    run("soil", POOL);
    expect(run("breakDown", POOL)).toEqual({ ok: false, reason: "alreadyClosed" });
  });

  it.each(["cleanliness", "breakdowns"] as const)("%s coupée : tout redevient neuf et le reste", (variable) => {
    const session = park(["paddlingPool", "smallPool"]);
    session.dispatch({ type: "startDay" });
    session.advance(900 * TICK_MS);
    session.admin(variable === "cleanliness" ? { type: "soil", building: POOL } : { type: "breakDown", building: POOL });
    session.admin({ type: "setVariable", variable, on: false });
    session.admin({ type: "finishDay" });
    const values = session.state.buildings.map((building) => (variable === "cleanliness" ? building.cleanliness : building.wear));
    expect(new Set(values)).toEqual(new Set([variable === "cleanliness" ? 100 : 0]));
    expect(session.admin(variable === "cleanliness" ? { type: "soil", building: POOL } : { type: "breakDown", building: POOL })).toEqual({ ok: false, reason: "variableOff" });
  });
});
