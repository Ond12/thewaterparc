import { describe, expect, it } from "vitest";
import settings from "../src/catalog/greeting.json" with { type: "json" };
import type { GameEvent } from "../src/core/events.ts";
import { forecastOf } from "../src/core/forecast.ts";
import { nextGreetingOf } from "../src/core/greeting.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS } from "../src/core/state.ts";
import { Crowd } from "../src/game/crowd.ts";
import { startWithoutGoals } from "./helpers.ts";

function park() {
  const session = startWithoutGoals(3);
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", "paddlingPool", "wavePool"] as const) session.dispatch({ type: "build", model });
  return session;
}
const greet = (session: GameSession) => session.dispatch({ type: "greet" });
function empty(session: GameSession): number {
  let count = 0;
  while (greet(session).ok) count += 1;
  return count;
}

describe("accueil à l'entrée", () => {
  it("refuse un parc sans vestiaires ou sans attraction, puis une file vide", () => {
    const session = startWithoutGoals(1);
    expect(greet(session)).toEqual({ ok: false, reason: "noChangingRooms" });
    session.dispatch({ type: "build", model: "changingRooms" });
    expect(greet(session)).toEqual({ ok: false, reason: "noAttraction" });
    const open = park();
    expect(empty(open)).toBe(settings.startWaiting);
    expect(greet(open)).toEqual({ ok: false, reason: "nobodyWaiting" });
  });

  it("paie une part de la journée, et bien plus pour une famille, hors recettes du jour", () => {
    const session = park();
    const events: GameEvent[] = [];
    session.on((event) => events.push(event));
    const { cashCents } = session.state.finance;
    const { earnedCents } = session.state.records;
    const one = (forecastOf(session.state).incomeCents * settings.incomePercent) / 100;
    expect(nextGreetingOf(session.state)).toEqual({ cents: Math.round(one), family: false });
    for (let i = 0; i < settings.familyEvery; i++) greet(session);
    const paid = events.flatMap((event) => (event.type === "greeted" ? [event] : []));
    expect(paid.map(({ family }) => family)).toEqual([...Array(settings.familyEvery - 1).fill(false), true]);
    expect(paid.at(-1)!.cents).toBe(Math.round(one * settings.familyFactor));
    const sum = paid.reduce((total, { cents }) => total + cents, 0);
    expect(session.state.finance.cashCents - cashCents).toBe(sum);
    expect(session.state.records.earnedCents - earnedCents).toBe(sum);
    expect(session.state.today.entryIncomeCents).toBe(0);
  });

  it("la file se reforme au rythme du jeu, sans dépasser son maximum", () => {
    const session = park();
    empty(session);
    session.advance(60_000);
    expect(session.state.greeting.waiting).toBe(0);
    session.dispatch({ type: "startDay" });
    session.dispatch({ type: "setSpeed", speed: 0 });
    session.advance(60_000);
    expect(session.state.greeting.waiting).toBe(0);
    session.dispatch({ type: "setSpeed", speed: 1 });
    session.admin({ type: "finishDay" });
    expect(session.state.greeting.waiting).toBe(settings.arrivalsPerDay);
    for (let day = 0; day < 5; day++) {
      session.dispatch({ type: "startDay" });
      session.admin({ type: "finishDay" });
    }
    expect(session.state.greeting.waiting).toBe(settings.maxWaiting);
  });

  it("vider la file sans arrêt rapporte moins d'un cinquième des recettes", () => {
    const { arrivalsPerDay, incomePercent, familyEvery, familyFactor } = settings;
    expect((arrivalsPerDay * incomePercent * (familyEvery - 1 + familyFactor)) / familyEvery).toBeLessThan(20);
  });

  it("garde la file dans la sauvegarde, et la donne à une partie de la version 27", () => {
    const session = park();
    session.dispatch({ type: "startDay" });
    for (let i = 0; i < 25; i++) greet(session);
    session.advance(100 * TICK_MS);
    expect(GameSession.load(session.save()).state).toEqual(session.state);
    const { greeting: _, ...old } = session.state;
    expect(GameSession.load(JSON.stringify({ ...old, version: 27 })).state.greeting).toEqual(GameSession.create(1).state.greeting);
    for (const change of [{ waiting: settings.maxWaiting + 1 }, { streak: settings.familyEvery }, { nextTicks: -1 }, { waiting: 1.5 }]) {
      const greeting = { ...session.state.greeting, ...change };
      expect(() => GameSession.load(JSON.stringify({ ...session.state, greeting }))).toThrow();
    }
  });
});

it("les visiteurs accueillis courent aux vestiaires, en plus de la foule, puis disparaissent", () => {
  const crowd = new Crowd();
  const nobody = { present: 0, places: new Map() };
  for (let i = 0; i < 100; i++) crowd.hurry(1);
  crowd.step(0.03, nobody);
  expect(crowd.people).toHaveLength(40);
  for (let i = 0; i < 600; i++) crowd.step(0.03, nobody);
  expect(crowd.people).toHaveLength(0);
});
