import { describe, expect, it } from "vitest";
import type { ModelId } from "../src/core/catalog.ts";
import type { GameEvent } from "../src/core/events.ts";
import { forecastOf } from "../src/core/forecast.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS, type Activity, type GameState } from "../src/core/state.ts";
import { attendanceOf } from "../src/core/systems/visitors.ts";
import { currentWeatherOf, frequencyOf, newWeather, WEATHERS, type WeatherId } from "../src/core/weather.ts";
import { describeNextWeather, describeWeather } from "../src/text/fr.ts";
import { startWithoutGoals, withoutUpkeep } from "./helpers.ts";

function park(...models: ModelId[]) {
  const session = withoutUpkeep(startWithoutGoals(3));
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", ...models] as ModelId[]) session.dispatch({ type: "build", model });
  return session;
}

const setWeather = (session: GameSession, kind: WeatherId) => session.admin({ type: "setWeather", kind });
const setVariable = (session: GameSession, variable: "weather" | "effects", on: boolean) => session.admin({ type: "setVariable", variable, on });

function playDay(session: GameSession) {
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
}

/** Une partie ouverte avec un seul visiteur, dans l'état voulu. */
function withVisitor(session: GameSession, activity: Activity, needs = { fun: 60, hunger: 10, rest: 90, hygiene: 0 }) {
  session.dispatch({ type: "startDay" });
  for (let tick = 0; session.state.visitors.length === 0 && tick < 600; tick++) session.advance(TICK_MS);
  const state = JSON.parse(session.save()) as GameState;
  state.visitors = [{ ...state.visitors[0]!, activity, needs, satisfaction: 50, leaveAt: 1_700 }];
  return GameSession.load(JSON.stringify(state));
}

describe("périodes", () => {
  it("commencent par 3 jours de soleil, puis suivent toujours la prévision, sur 2 à 4 jours", () => {
    const session = park();
    const events: GameEvent[] = [];
    session.on((event) => events.push(event));
    expect(session.state.weather).toMatchObject({ kind: "sun", daysLeft: 3 });
    let { next } = session.state.weather;
    for (let period = 0; period < 25; period++) {
      const { kind, daysLeft } = session.state.weather;
      for (let day = 0; day < daysLeft; day++) {
        expect(currentWeatherOf(session.state)).toBe(kind);
        playDay(session);
      }
      expect(next.kind).not.toBe(kind);
      expect(next.days).toBeGreaterThanOrEqual(2);
      expect(next.days).toBeLessThanOrEqual(4);
      expect(session.state.weather).toMatchObject({ kind: next.kind, daysLeft: next.days });
      expect(events.at(-2)).toEqual({ type: "weatherChanged", kind: next.kind, days: next.days });
      next = session.state.weather.next;
    }
  });

  it("donnent environ 40 % de soleil, 30 % de nuages, 15 % de canicule et 15 % de pluie", () => {
    const shares = WEATHERS.map((kind) => Math.round(100 * frequencyOf(kind)));
    expect(shares).toEqual([40, 30, 15, 15]);
  });

  it("ne dépendent que de la graine, pas des actions du joueur", () => {
    const [quiet, busy] = [park(), park("paddlingPool", "toilets")];
    for (let day = 0; day < 12; day++) for (const session of [quiet, busy]) playDay(session);
    expect(busy.state.weather).toEqual(quiet.state.weather);
  });
});

describe("effets", () => {
  it("change la fréquentation sans toucher aux prévisions ordinaires", () => {
    const session = park("paddlingPool", "wavePool");
    const forecast = forecastOf(session.state);
    const { base } = attendanceOf(session.state);
    for (const [kind, percent] of [["sun", 100], ["clouds", 95], ["heatwave", 140], ["rain", 65]] as const) {
      setWeather(session, kind);
      expect(attendanceOf(session.state).expected, kind).toBe(Math.round((base * percent) / 100));
      expect(forecastOf(session.state), kind).toEqual(forecast);
    }
  });

  it("fait monter la faim et la fatigue plus vite pendant la canicule", () => {
    const grown = (kind: WeatherId) => {
      const session = park("paddlingPool");
      setWeather(session, kind);
      const { visitors } = withTick(withVisitor(session, { kind: "strolling", ticksLeft: 50 }, { fun: 0, hunger: 0, rest: 0, hygiene: 0 })).state;
      return visitors[0]!.needs;
    };
    const [sun, heat] = [grown("sun"), grown("heatwave")];
    expect(heat.hunger / sun.hunger).toBeCloseTo(1.1);
    expect(heat.rest / sun.rest).toBeCloseTo(1.1);
    expect(heat.fun).toBeCloseTo(sun.fun);
  });

  it("donne plus de poids au Plaisir sous la pluie, sans changer les services", () => {
    const gained = (model: ModelId, kind: WeatherId) => {
      const session = park(model, "paddlingPool");
      setWeather(session, kind);
      const used = withTick(withVisitor(session, { kind: "using", building: 2, ticksLeft: 1 }, { fun: 70, hunger: 70, rest: 0, hygiene: 0 }));
      return used.state.visitors[0]!.satisfaction - 50;
    };
    const bonus = (model: ModelId) => gained(model, "rain") - gained(model, "sun");
    expect(bonus("freeFall")).toBeGreaterThan(2 * bonus("playStructure"));
    expect(bonus("playStructure")).toBeGreaterThan(0);
    expect(bonus("snackBar")).toBeCloseTo(0);
  });

  it("rend l'attente deux fois moins agaçante sous les nuages", () => {
    const lost = (kind: WeatherId) => {
      const session = park("paddlingPool");
      setWeather(session, kind);
      const state = JSON.parse(withVisitor(session, { kind: "queueing", building: 2, since: 0 }, { fun: 0, hunger: 0, rest: 0, hygiene: 0 }).save()) as GameState;
      state.clock.tick = 200;
      const [first] = state.visitors;
      // Assez de monde en place pour que le dernier attende encore.
      state.visitors = Array.from({ length: 40 }, (_, i) => ({ ...first!, id: i + 1, activity: i < 39 ? { kind: "using", building: 2, ticksLeft: 90 } : { kind: "queueing", building: 2, since: 0 } }));
      state.nextVisitorId = 41;
      return 50 - withTick(GameSession.load(JSON.stringify(state))).state.visitors.at(-1)!.satisfaction;
    };
    expect(lost("sun")).toBeGreaterThan(0);
    expect(lost("clouds")).toBeCloseTo(lost("sun") / 2);
  });

  it("épargne les bains à remous sous la pluie", () => {
    const session = park("jacuzzi");
    setWeather(session, "rain");
    expect(attendanceOf(session.state).weatherFactor).toBe(0.65);
    setVariable(session, "effects", true);
    expect(attendanceOf(session.state).weatherFactor).toBe(1);
    session.dispatch({ type: "build", model: "smallPool" });
    expect(attendanceOf(session.state).weatherFactor).toBeCloseTo((1 + 0.65) / 2);
  });

  it("fait reposer deux fois plus la rivière lente pendant la canicule", () => {
    const rested = (kind: WeatherId) => {
      const session = park("lazyRiver");
      setVariable(session, "effects", true);
      setWeather(session, kind);
      return 90 - withTick(withVisitor(session, { kind: "using", building: 2, ticksLeft: 1 })).state.visitors[0]!.needs.rest;
    };
    expect(rested("sun")).toBeCloseTo(40, 0);
    expect(rested("heatwave")).toBeCloseTo(80, 0);
  });
});

describe("réglages", () => {
  it("coupée, elle laisse le soleil et refuse le changement", () => {
    const session = park("paddlingPool");
    setWeather(session, "rain");
    setVariable(session, "weather", false);
    expect(currentWeatherOf(session.state)).toBe("sun");
    expect(setWeather(session, "rain")).toEqual({ ok: false, reason: "variableOff" });
    setVariable(session, "weather", true);
    expect(setWeather(session, "neige" as WeatherId)).toEqual({ ok: false, reason: "unknownWeather" });
  });

  it("ajoute la météo à une partie de la version 23, et refuse une météo abîmée", () => {
    const { state } = park("paddlingPool");
    const { weather, ...old } = state;
    const { weather: _, ...variables } = state.variables;
    const loaded = GameSession.load(JSON.stringify({ ...old, version: 23, variables })).state;
    expect(loaded.weather).toEqual(newWeather(state.seed));
    expect(loaded.variables.weather).toBe(true);
    for (const change of [{ kind: "neige" }, { daysLeft: 0 }, { next: { kind: "sun", days: 1.5 } }, { rng: -1 }]) {
      expect(() => GameSession.load(JSON.stringify({ ...state, weather: { ...weather, ...change } }))).toThrow();
    }
  });

  it("se décrit en français", () => {
    const plain = (text: string) => text.replaceAll("\u00a0", " ");
    expect(plain(describeWeather("heatwave"))).toBe("+40 % de visiteurs, faim et repos montent plus vite");
    expect(plain(describeWeather("sun"))).toBe("journée normale");
    expect(describeNextWeather({ ...newWeather(1), daysLeft: 2, next: { kind: "rain", days: 3 } })).toBe("Pluie dans 2 jours");
    expect(describeNextWeather({ ...newWeather(1), daysLeft: 1, next: { kind: "rain", days: 3 } })).toBe("Pluie demain");
  });
});

function withTick(session: GameSession): GameSession {
  session.advance(TICK_MS);
  return session;
}
