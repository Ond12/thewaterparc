import { describe, expect, it } from "vitest";
import type { ModelId } from "../src/core/catalog.ts";
import { dailyCostsOf, wagesOf } from "../src/core/costs.ts";
import { MAX_PER_JOB, noStaff, wageOf, type Job } from "../src/core/staff.ts";
import { busyPercentOf, staffAdviceOf } from "../src/core/staffing.ts";
import type { GameSession } from "../src/core/session.ts";
import { TICK_MS } from "../src/core/state.ts";
import { attendanceOf, expectedVisitors } from "../src/core/systems/visitors.ts";
import { startWithoutGoals } from "./helpers.ts";

function park(...models: ModelId[]) {
  const session = startWithoutGoals(3);
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", ...models] as ModelId[]) session.dispatch({ type: "build", model });
  return session;
}

const hire = (session: GameSession, job: Job, times = 1) => {
  for (let i = 0; i < times; i++) session.dispatch({ type: "hire", job });
};

function playDays(session: GameSession, days = 1) {
  for (let i = 0; i < days; i++) {
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
  }
}

describe("embauche et renvoi", () => {
  it("changent l'équipe sans toucher à la caisse", () => {
    const session = park();
    const { cashCents } = session.state.finance;
    hire(session, "cleaner", 2);
    session.dispatch({ type: "fire", job: "cleaner" });
    expect(session.state.staff).toEqual({ ...noStaff(), cleaner: 1 });
    expect(session.state.finance.cashCents).toBe(cashCents);
  });

  it("refusent un métier inconnu, un renvoi sans employé et une équipe complète", () => {
    const session = park();
    expect(session.dispatch({ type: "hire", job: "toString" as Job })).toEqual({ ok: false, reason: "unknownJob" });
    expect(session.dispatch({ type: "fire", job: "technician" })).toEqual({ ok: false, reason: "nobodyToFire" });
    hire(session, "technician", MAX_PER_JOB);
    expect(session.dispatch({ type: "hire", job: "technician" })).toEqual({ ok: false, reason: "staffFull" });
  });
});

describe("salaires", () => {
  it("s'ajoutent aux coûts du jour et suivent le prix d'entrée", () => {
    const session = park("paddlingPool");
    const before = dailyCostsOf(session.state);
    hire(session, "lifeguard");
    hire(session, "cleaner", 2);
    expect(wagesOf(session.state)).toBe(200 + 2 * 150);
    expect(dailyCostsOf(session.state)).toBe(before + 500);
    expect(wageOf("lifeguard", 250)).toBe(500);
  });

  it("restent dus pour une journée commencée, même après un renvoi", () => {
    const session = park("paddlingPool");
    hire(session, "cleaner");
    session.dispatch({ type: "startDay" });
    hire(session, "cleaner");
    for (let i = 0; i < 2; i++) session.dispatch({ type: "fire", job: "cleaner" });
    expect(wagesOf(session.state)).toBe(300);
    session.admin({ type: "finishDay" });
    expect(wagesOf(session.state)).toBe(0);
  });

  it("ne font jamais perdre d'argent, même avec une équipe énorme", () => {
    const session = park("paddlingPool");
    hire(session, "lifeguard", MAX_PER_JOB);
    const { cashCents } = session.state.finance;
    playDays(session, 3);
    expect(session.state.finance.cashCents).toBeGreaterThan(cashCents);
  });
});

describe("maîtres-nageurs", () => {
  it("surveillent d'abord l'attraction qui attire le plus, les autres reçoivent 30 % de monde en moins", () => {
    const session = park("paddlingPool", "wavePool");
    expect(expectedVisitors(session.state)).toBe(7 + 20);
    hire(session, "lifeguard");
    expect(attendanceOf(session.state).attracted.map(({ guarded }) => guarded)).toEqual([false, true]);
    expect(expectedVisitors(session.state)).toBe(7 + 28);
    hire(session, "lifeguard");
    expect(expectedVisitors(session.state)).toBe(38);
  });

  it("ne comptent plus quand la variable est coupée", () => {
    const session = park("paddlingPool", "wavePool");
    session.admin({ type: "setVariable", variable: "lifeguards", on: false });
    expect(expectedVisitors(session.state)).toBe(38);
  });
});

describe("conseil sur l'équipe", () => {
  it("signale les attractions sans surveillance, puis les maîtres-nageurs de trop", () => {
    const session = park("paddlingPool", "smallPool");
    expect(staffAdviceOf(session.state)).toEqual([{ job: "lifeguard", change: 1, reason: "unguarded", count: 2 }]);
    hire(session, "lifeguard", 3);
    expect(staffAdviceOf(session.state)).toEqual([{ job: "lifeguard", change: -1, reason: "spare", count: 1 }]);
  });

  it("demande un agent après une fermeture pour saleté, puis attend de voir le suivant à l'œuvre", () => {
    const session = park("paddlingPool");
    hire(session, "lifeguard");
    session.dispatch({ type: "startDay" });
    session.admin({ type: "soil", building: 2 });
    expect(staffAdviceOf(session.state)).toMatchObject([{ job: "cleaner", reason: "dirty", count: 1 }]);
    session.admin({ type: "finishDay" });
    expect(staffAdviceOf(session.state)).toMatchObject([{ job: "cleaner" }]);
    session.dispatch({ type: "startDay" });
    hire(session, "cleaner");
    expect(staffAdviceOf(session.state)).toEqual([]);
  });
});

it("mesure la part du temps de travail utilisée", () => {
  const session = park("paddlingPool");
  hire(session, "cleaner");
  hire(session, "lifeguard");
  expect(busyPercentOf(session.state, "cleaner")).toBeNull();
  session.dispatch({ type: "startDay" });
  session.admin({ type: "soil", building: 2 });
  session.advance(300 * TICK_MS);
  expect(busyPercentOf(session.state, "cleaner")).toBe(100);
  expect(busyPercentOf(session.state, "lifeguard")).toBeNull();
});
