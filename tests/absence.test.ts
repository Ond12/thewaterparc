import { expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.ts";
import { forecastOf } from "../src/core/forecast.ts";
import { resultOf } from "../src/core/stats.ts";
import { startWithoutGoals } from "./helpers.ts";

const MINUTE = 60_000;

function openPark() {
  const session = startWithoutGoals(3);
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  return session;
}

it("15 minutes d'absence rapportent le gain d'un jour, sans plafond de durée", () => {
  const session = openPark();
  const { gainCents, visitors } = forecastOf(session.state);
  expect(gainCents).toBeGreaterThan(0);
  const before = session.state.finance.cashCents;
  expect(session.comeBack(15 * MINUTE)).toMatchObject({ days: 1, visitors, gainCents });
  expect(session.state.finance.cashCents - before).toBe(gainCents);
  expect(session.comeBack(30 * 24 * 60 * MINUTE)).toMatchObject({ days: 2_880, gainCents: 2_880 * gainCents });
});

it("le gain prévu reste proche d'une vraie journée", () => {
  const session = openPark();
  session.admin({ type: "setCash", cents: 300_000 });
  for (const model of ["smallPool", "largePool", "toilets", "snackBar"] as const) session.dispatch({ type: "build", model });
  let planned = 0;
  let played = 0;
  for (let day = 0; day < 30; day++) {
    planned += forecastOf(session.state).gainCents;
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
    played += resultOf(session.state.today)!;
  }
  expect(played / planned).toBeGreaterThan(0.85);
  expect(played / planned).toBeLessThan(1.15);
});

it("ne change que la caisse et les totaux des succès, et prévient l'affichage", () => {
  const session = openPark();
  const events: GameEvent[] = [];
  session.on((event) => events.push(event));
  const before = JSON.parse(session.save());
  const report = session.comeBack(60 * MINUTE)!;
  before.finance.cashCents += report.gainCents;
  before.records = { ...before.records, visitors: before.records.visitors + report.visitors, earnedCents: before.records.earnedCents + report.gainCents, awayMs: 60 * MINUTE };
  expect(JSON.parse(session.save())).toEqual(before);
  expect(events).toEqual([{ type: "cameBack", report }]);
});

it("une absence très courte, un parc fermé ou une durée absurde ne rapportent rien", () => {
  const session = openPark();
  const before = session.state.finance.cashCents;
  expect(session.comeBack(59_000)).toBeNull();
  expect(session.comeBack(1e300)).toBeNull();
  expect(session.state.finance.cashCents).toBe(before);
  expect(startWithoutGoals(1).comeBack(60 * MINUTE)).toBeNull();
  for (const wrong of [-1, NaN, Infinity]) expect(() => session.comeBack(wrong)).toThrow(RangeError);
});
