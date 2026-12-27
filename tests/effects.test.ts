import { describe, expect, it } from "vitest";
import { ATTRACTIONS, effectOf, MAX_POINTS, pointsOf, reliefOf, statsOf, TRAITS, useTicksOf, visitorsOf, type ModelId } from "../src/core/catalog.ts";
import { animationIn } from "../src/core/animations.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS, type Activity, type GameState } from "../src/core/state.ts";
import { staffAdviceOf } from "../src/core/staffing.ts";
import { attendanceOf } from "../src/core/systems/visitors.ts";
import { describeEffect } from "../src/text/fr.ts";
import { startWithoutGoals, withoutUpkeep } from "./helpers.ts";

function park(...models: ModelId[]) {
  const session = startWithoutGoals(3);
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", ...models] as ModelId[]) session.dispatch({ type: "build", model });
  return session;
}

const setEffects = (session: GameSession, on: boolean) => session.admin({ type: "setVariable", variable: "effects", on });
const plain = (text: string) => text.replaceAll(" ", " ");

/** Une partie ouverte où les visiteurs sont remplacés par `count` copies du premier, dans l'état voulu. */
function withVisitors(session: GameSession, count: number, activity: Activity) {
  session.dispatch({ type: "startDay" });
  while (session.state.visitors.length === 0) session.advance(TICK_MS);
  const state = JSON.parse(session.save()) as GameState;
  const [first] = state.visitors;
  state.visitors = Array.from({ length: count }, (_, i) => ({ ...first!, id: i + 1, activity, leaveAt: 1_700, needs: { fun: 60, hunger: 10, rest: 0, hygiene: 0 } }));
  state.nextVisitorId = count + 1;
  return GameSession.load(JSON.stringify(state));
}

describe("points des attractions", () => {
  it("font toujours 9, de 1 à 5, avec un profil différent pour chacune", () => {
    const profiles = ATTRACTIONS.map((model) => TRAITS.map((trait) => pointsOf(model)![trait]));
    for (const points of profiles) {
      expect(points.reduce((sum, value) => sum + value, 0)).toBe(9);
      expect(Math.min(...points)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...points)).toBeLessThanOrEqual(MAX_POINTS);
    }
    expect(new Set(profiles.map(String)).size).toBe(ATTRACTIONS.length);
  });

  it("donnent des chiffres opposés à la chute libre et à la rivière lente", () => {
    const flow = (model: ModelId) => statsOf(model, 1).capacity / useTicksOf(model);
    expect(visitorsOf("freeFall", 1)).toBeGreaterThan(4 * visitorsOf("lazyRiver", 1));
    expect(flow("lazyRiver")).toBeGreaterThan(4 * flow("freeFall"));
    expect(reliefOf("freeFall").fun).toBeGreaterThan(reliefOf("lazyRiver").fun!);
  });

  it("gardent 10 visiteurs à l'achat de la pataugeoire", () => {
    expect(visitorsOf("paddlingPool", 0)).toBe(10);
  });
});

describe("effets uniques", () => {
  it("sont tous différents et décrits", () => {
    const texts = ATTRACTIONS.map(describeEffect);
    expect(texts.every(Boolean)).toBe(true);
    expect(new Set(texts).size).toBe(ATTRACTIONS.length);
    expect(plain(describeEffect("waterCoaster"))).toBe("S'use 2 fois plus vite");
    expect(describeEffect("toilets")).toBe("");
  });

  it("pataugeoire : se passe de maître-nageur, qui va ailleurs", () => {
    const session = park("paddlingPool", "smallPool");
    expect(attendanceOf(session.state).attracted.map(({ guarded }) => guarded)).toEqual([true, false]);
    session.dispatch({ type: "hire", job: "lifeguard" });
    expect(attendanceOf(session.state).attracted.every(({ guarded }) => guarded)).toBe(true);
    expect(staffAdviceOf(session.state)).toEqual([]);
    setEffects(session, false);
    expect(attendanceOf(session.state).attracted.every(({ guarded }) => guarded)).toBe(false);
  });

  it("petit bassin : ne s'use jamais et ne tombe pas en panne", () => {
    const session = park("smallPool");
    session.dispatch({ type: "startDay" });
    expect(session.admin({ type: "breakDown", building: 2 })).toEqual({ ok: false, reason: "neverBreaks" });
    session.admin({ type: "finishDay" });
    expect(session.state.today.places[2]!.visits).toBeGreaterThan(0);
    expect(session.state.buildings[1]!.wear).toBe(0);
  });

  it("montagnes russes : s'usent deux fois plus vite, et grand bassin : se salit deux fois moins vite", () => {
    const after = (model: ModelId, effects: boolean) => {
      const session = park(model);
      setEffects(session, effects);
      const used = withVisitors(session, 1, { kind: "using", building: 2, ticksLeft: 1 });
      used.advance(TICK_MS);
      return used.state.buildings[1]!;
    };
    expect(after("waterCoaster", true).wear).toBeCloseTo(2 * after("waterCoaster", false).wear);
    expect(100 - after("largePool", true).cleanliness).toBeCloseTo((100 - after("largePool", false).cleanliness) / 2);
  });

  it("structure de jeux : les visiteurs restent 25 % plus longtemps", () => {
    const stays = [true, false].map((on) => {
      const session = park("playStructure");
      setEffects(session, on);
      session.dispatch({ type: "startDay" });
      while (session.state.visitors.length === 0) session.advance(TICK_MS);
      return session.state.visitors[0]!.leaveAt - session.state.clock.tick;
    });
    expect(stays[0]! / stays[1]!).toBeCloseTo(1.25, 1);
  });

  it("bassin sportif : donne faim, sauf si la faim est coupée", () => {
    const hungerAfter = (hunger: boolean) => {
      const session = park("sportsPool");
      session.admin({ type: "setVariable", variable: "hunger", on: hunger });
      const used = withVisitors(session, 1, { kind: "using", building: 2, ticksLeft: 1 });
      used.advance(TICK_MS);
      return used.state.visitors[0]!.needs.hunger;
    };
    expect(hungerAfter(true)).toBeCloseTo(30, 0);
    expect(hungerAfter(false)).toBe(0);
  });

  it("toboggan droit : son coût par jour est réduit de moitié", () => {
    expect(effectOf("straightSlide").dailyCostPercent).toBe(50);
    expect(statsOf("straightSlide", 1).dailyCostCents).toBe(360);
  });

  it("toboggan multipiste : passe plus vite quand il y a du monde, jusqu'à la moitié du temps", () => {
    const firstUse = (count: number) => {
      const session = withVisitors(park("racingSlide"), count, { kind: "queueing", building: 2, since: 0 });
      session.advance(TICK_MS);
      const { activity } = session.state.visitors[0]!;
      return activity.kind === "using" ? activity.ticksLeft : null;
    };
    expect(firstUse(1)).toBe(50);
    expect(firstUse(5)).toBe(40);
    expect(firstUse(40)).toBe(25);
  });

  it("rivière lente : attire ceux qui attendraient ailleurs", () => {
    const chosen = (effects: boolean) => {
      const session = park("freeFall", "lazyRiver", "largePool");
      setEffects(session, effects);
      const state = JSON.parse(withVisitors(session, 200, { kind: "idle" }).save()) as GameState;
      for (const visitor of state.visitors.slice(0, 20)) visitor.activity = { kind: "queueing", building: 2, since: state.clock.tick };
      const crowd = GameSession.load(JSON.stringify(state));
      crowd.advance(TICK_MS);
      return crowd.state.visitors.filter(({ activity }) => activity.kind === "walking" && activity.building === 3).length;
    };
    expect(chosen(true)).toBeGreaterThan(1.3 * chosen(false));
  });

  it("toboggan à bouées : l'attente y agace deux fois moins", () => {
    const lost = (model: ModelId) => {
      const session = park(model);
      session.admin({ type: "setVariable", variable: "fun", on: false });
      // Une longue file qui attend depuis assez longtemps pour s'agacer.
      const queue = withVisitors(session, 60, { kind: "queueing", building: 2, since: 0 });
      queue.advance(100 * TICK_MS);
      const last = () => queue.state.visitors.at(-1)!.satisfaction;
      const before = last();
      queue.advance(10 * TICK_MS);
      return before - last();
    };
    expect(lost("tubeSlide")).toBeCloseTo(lost("straightSlide") / 2);
  });

  it("chute libre : compte double dans le prix d'entrée", () => {
    const session = park("freeFall");
    for (let i = 0; i < 10; i++) session.dispatch({ type: "upgrade", building: 2 });
    const withEffect = attendanceOf(session.state).prestige - 1;
    setEffects(session, false);
    expect(withEffect).toBeCloseTo(2 * (attendanceOf(session.state).prestige - 1));
  });

  it("piscine à vagues : renforce les animations de moitié, sauf quand elle est fermée", () => {
    const session = park("wavePool");
    expect(animationIn(session.state, "advertising").visitorsPercent).toBe(45);
    expect(animationIn(session.state, "show").satisfaction).toBe(30);
    session.dispatch({ type: "startDay" });
    session.admin({ type: "breakDown", building: 2 });
    expect(animationIn(session.state, "advertising").visitorsPercent).toBe(30);
  });

  it("se coupent ensemble, et une partie de la version 22 les reçoit activés", () => {
    const session = withoutUpkeep(park("wavePool"));
    expect(animationIn(session.state, "show").satisfaction).toBe(20);
    const { effects: _, ...variables } = session.state.variables;
    const old = GameSession.load(JSON.stringify({ ...session.state, version: 22, variables }));
    expect(old.state.variables.effects).toBe(true);
    expect(old.state.version).toBe(23);
  });
});
