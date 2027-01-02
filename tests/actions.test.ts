import { describe, expect, it } from "vitest";
import animationSettings from "../src/catalog/animations.json" with { type: "json" };
import maintenance from "../src/catalog/maintenance.json" with { type: "json" };
import tipSettings from "../src/catalog/tips.json" with { type: "json" };
import { ANIMATIONS, CHARGE_TICKS, type AnimationId } from "../src/core/animations.ts";
import type { ModelId } from "../src/core/catalog.ts";
import type { GameEvent } from "../src/core/events.ts";
import { forecastOf } from "../src/core/forecast.ts";
import { nextRandom } from "../src/core/lib/random.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS, TICKS_PER_DAY, type Building, type GameState } from "../src/core/state.ts";
import { updateTips } from "../src/core/systems/tips.ts";
import { attendanceOf, expectedVisitors } from "../src/core/systems/visitors.ts";
import { tipValueOf } from "../src/core/tips.ts";
import { startWithoutGoals, withoutUpkeep } from "./helpers.ts";

function park(...models: ModelId[]) {
  const session = startWithoutGoals(3);
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", ...models] as ModelId[]) session.dispatch({ type: "build", model });
  return session;
}

const launch = (session: GameSession, kind: AnimationId) => session.dispatch({ type: "launchAnimation", kind });
const play = (session: GameSession, ticks: number) => session.advance(ticks * TICK_MS);

function playDay(session: GameSession) {
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
}

function eventsOf(session: GameSession) {
  const events: GameEvent[] = [];
  session.on((event) => events.push(event));
  return events;
}

/** Le même parc, avec un élément changé. */
function changed(session: GameSession, id: number, change: Partial<Building>) {
  const buildings = session.state.buildings.map((building) => (building.id === id ? { ...building, ...change } : building));
  return GameSession.load(JSON.stringify({ ...session.state, buildings }));
}

describe("animations", () => {
  it("refuse une animation inconnue, un parc sans attraction et une jauge incomplète", () => {
    const session = park();
    expect(launch(session, "toString" as AnimationId)).toEqual({ ok: false, reason: "unknownAnimation" });
    expect(launch(session, "show")).toEqual({ ok: false, reason: "noAttraction" });
    session.dispatch({ type: "build", model: "paddlingPool" });
    expect(launch(session, "show").ok).toBe(true);
    expect(launch(session, "advertising")).toEqual({ ok: false, reason: "animationNotReady" });
  });

  it("remplit la jauge en quelques jours d'ouverture, et le dit une fois", () => {
    const session = park("paddlingPool");
    launch(session, "cleanup");
    const events = eventsOf(session);
    for (let day = 1; day < animationSettings.chargeDays; day++) playDay(session);
    expect(launch(session, "show").ok).toBe(false);
    playDay(session);
    playDay(session);
    expect(session.state.animations.chargeTicks).toBe(CHARGE_TICKS);
    expect(events.filter(({ type }) => type === "animationReady")).toHaveLength(1);
    expect(launch(session, "show").ok).toBe(true);
  });

  it("la publicité attire plus de monde pendant une journée entière, sans changer les prévisions", () => {
    const session = withoutUpkeep(park("paddlingPool", "wavePool"));
    const before = expectedVisitors(session.state);
    const forecast = forecastOf(session.state);
    const events = eventsOf(session);
    launch(session, "advertising");
    expect(expectedVisitors(session.state)).toBe(Math.round(attendanceOf(session.state).base * 1.3));
    expect(expectedVisitors(session.state)).toBeGreaterThan(before);
    expect(forecastOf(session.state)).toEqual(forecast);
    session.dispatch({ type: "startDay" });
    play(session, TICKS_PER_DAY - 1);
    expect(session.state.animations.running).toMatchObject({ kind: "advertising", ticksLeft: 1 });
    session.admin({ type: "finishDay" });
    expect(session.state.animations.running).toBeNull();
    expect(events).toContainEqual({ type: "animationEnded", kind: "advertising" });
  });

  it("le spectacle plaît à ceux qui sont là et à ceux qui arrivent", () => {
    const plain = park("paddlingPool", "sportsPool");
    const animated = park("paddlingPool", "sportsPool");
    for (const session of [plain, animated]) {
      session.dispatch({ type: "startDay" });
      play(session, 300);
    }
    launch(animated, "show");
    const mean = ({ state }: GameSession) => state.visitors.reduce((sum, { satisfaction }) => sum + satisfaction, 0) / state.visitors.length;
    expect(mean(animated) - mean(plain)).toBeCloseTo(animationSettings.kinds.show.satisfaction);
    for (const session of [plain, animated]) session.admin({ type: "finishDay" });
    expect(animated.state.today.ratingSum / animated.state.today.departures).toBeGreaterThan(plain.state.today.ratingSum / plain.state.today.departures);
  });

  it("le grand ménage répare, nettoie et rouvre tout", () => {
    const session = changed(park("paddlingPool"), 2, { repairTicks: 50, cleanliness: 10, tooDirty: true, wear: 80 });
    const events = eventsOf(session);
    launch(session, "cleanup");
    expect(session.state.buildings[1]).toMatchObject({ repairTicks: null, cleanliness: 100, tooDirty: false, wear: 0 });
    expect(events).toContainEqual({ type: "reopened", building: 2, model: "paddlingPool" });
  });
});

describe("pourboires", () => {
  it("un visiteur content en laisse un, payé une seule fois et hors recettes", () => {
    const session = park("paddlingPool", "wavePool", "straightSlide");
    launch(session, "show");
    const events = eventsOf(session);
    session.dispatch({ type: "startDay" });
    while (!session.state.tips.offered && session.state.clock.phase === "open") play(session, 10);
    const { offered } = session.state.tips;
    expect(events).toContainEqual({ type: "tipOffered", cents: offered!.cents, golden: offered!.golden });
    const { cashCents } = session.state.finance;
    const { entryIncomeCents } = session.state.today;
    expect(session.dispatch({ type: "catchTip" }).ok).toBe(true);
    expect(session.state.finance.cashCents).toBe(cashCents + offered!.cents);
    expect(session.state.today.entryIncomeCents).toBe(entryIncomeCents);
    expect(session.dispatch({ type: "catchTip" })).toEqual({ ok: false, reason: "noTip" });
    play(session, 100);
    expect(session.state.tips).toEqual({ waitTicks: tipSettings.waitDays * TICKS_PER_DAY - 100, offered: null });
  });

  it("disparaît si personne ne l'attrape, puis l'attente recommence", () => {
    const session = park("paddlingPool");
    session.admin({ type: "offerTip" });
    expect(session.admin({ type: "offerTip" })).toEqual({ ok: false, reason: "tipAlreadyThere" });
    const events = eventsOf(session);
    for (let day = 1; day < tipSettings.staysDays; day++) playDay(session);
    expect(events).not.toContainEqual({ type: "tipLost" });
    playDay(session);
    expect(events).toContainEqual({ type: "tipLost" });
    expect(session.state.tips).toEqual({ waitTicks: tipSettings.waitDays * TICKS_PER_DAY, offered: null });
  });

  it("un doré vaut cent fois plus et attend le joueur", () => {
    const session = park("paddlingPool");
    const ordinary = tipValueOf(session.state);
    session.admin({ type: "offerTip", golden: true });
    for (let day = 0; day < tipSettings.staysDays + 2; day++) playDay(session);
    const { cashCents } = session.state.finance;
    expect(session.dispatch({ type: "catchTip" }).ok).toBe(true);
    expect(session.state.finance.cashCents).toBe(cashCents + ordinary * 100);
  });

  it("un pourboire sur cent environ est doré", () => {
    const state = structuredClone(park("paddlingPool").state) as GameState;
    const count = 5_000;
    let golden = 0;
    for (let i = 0; i < count; i++) {
      state.tips = { waitTicks: 0, offered: null };
      nextRandom(state);
      updateTips(state, [5], () => {});
      if (state.tips.offered!.golden) golden += 1;
    }
    expect((100 * golden) / count).toBeCloseTo(tipSettings.goldenPercent, 0);
  });

  it("une partie de la version 31 garde son pourboire", () => {
    const { state } = park("paddlingPool");
    const old = { ...state, version: 31, tips: { waitTicks: 0, offered: { cents: 500, ticksLeft: 9 } } };
    expect(GameSession.load(JSON.stringify(old)).state).toMatchObject({ version: 33, tips: { offered: { cents: 500, golden: false, ticksLeft: 9 } } });
  });
});

describe("coup de main", () => {
  const help = (session: GameSession, building = 2) => session.dispatch({ type: "help", building });

  it("refuse un élément absent, un parc fermé et un élément en bon état", () => {
    const session = park("paddlingPool");
    expect(help(session, 9)).toEqual({ ok: false, reason: "unknownBuilding" });
    expect(help(session)).toEqual({ ok: false, reason: "notOpen" });
    session.dispatch({ type: "startDay" });
    expect(help(session)).toEqual({ ok: false, reason: "nothingToFix" });
  });

  it("nettoie et rouvre, puis demande une pause", () => {
    const session = park("paddlingPool");
    session.dispatch({ type: "startDay" });
    const dirty = changed(session, 2, { cleanliness: 40, tooDirty: true });
    const events = eventsOf(dirty);
    expect(help(dirty).ok).toBe(true);
    expect(dirty.state.buildings[1]).toMatchObject({ cleanliness: 40 + maintenance.helpCleaning, tooDirty: false });
    expect(events).toContainEqual({ type: "reopened", building: 2, model: "paddlingPool" });
    expect(help(dirty)).toEqual({ ok: false, reason: "helpNotReady" });
    play(dirty, maintenance.helpWaitTicks);
    expect(help(dirty).ok).toBe(true);
  });

  it("répare une panne en deux fois, sans technicien", () => {
    const session = park("paddlingPool");
    session.dispatch({ type: "startDay" });
    session.admin({ type: "breakDown", building: 2 });
    expect(help(session).ok).toBe(true);
    expect(session.state.buildings[1]!.repairTicks).toBe(maintenance.repairTicks - maintenance.helpRepairTicks);
    play(session, maintenance.helpWaitTicks);
    expect(help(session).ok).toBe(true);
    expect(session.state.buildings[1]).toMatchObject({ repairTicks: null, wear: 0 });
  });
});

describe("sauvegarde des actions", () => {
  it("donne une jauge pleine à une partie de la version 20", () => {
    const { animations: _, tips: __, help: ___, ...old } = park("paddlingPool").state;
    const session = GameSession.load(JSON.stringify({ ...old, version: 20 }));
    expect(session.state).toMatchObject({ version: 33, tips: { waitTicks: 0, offered: null }, help: { waitTicks: 0 } });
    for (const kind of ANIMATIONS) {
      session.admin({ type: "chargeAnimations" });
      expect(launch(session, kind).ok).toBe(true);
      expect(GameSession.load(session.save()).state).toEqual(session.state);
    }
  });

  it.each([
    ["animations", { chargeTicks: -1, running: null }],
    ["animations", { chargeTicks: 0, running: { kind: "toString", ticksLeft: 5 } }],
    ["tips", { waitTicks: 0, offered: { cents: 5, ticksLeft: 5 } }],
    ["tips", { waitTicks: 0, offered: { cents: -5, golden: false, ticksLeft: 5 } }],
    ["tips", { waitTicks: 0, offered: { cents: 5, golden: false, ticksLeft: 0 } }],
    ["help", {}],
  ])("refuse des actions abîmées : %s %o", (part, value) => {
    expect(() => GameSession.load(JSON.stringify({ ...GameSession.create(1).state, [part]: value }))).toThrow();
  });
});
