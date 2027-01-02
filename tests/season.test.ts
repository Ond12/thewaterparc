import { expect, it } from "vitest";
import { ATTRACTIONS, visitorsOf } from "../src/core/catalog.ts";
import { forecastOf } from "../src/core/forecast.ts";
import { GOALS } from "../src/core/goals.ts";
import { bonusForRecord, seasonBonusOf, seasonTargetOf, themedVisitorsOf, themeOf, THEMES, type ThemeId } from "../src/core/season.ts";
import { GameSession } from "../src/core/session.ts";
import { entryPriceOf } from "../src/core/systems/visitors.ts";

const OK = { ok: true };
const reload = (session: GameSession) => expect(GameSession.load(session.save()).state).toEqual(session.state);

/** Un grand parc, en pleine journée, dont l'entrée dépasse 3 €. */
function bigPark(): GameSession {
  const session = GameSession.create(3);
  for (const model of ["changingRooms", "toilets", "snackBar", ...ATTRACTIONS] as const) session.admin({ type: "setLevel", model, level: 12 });
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  session.dispatch({ type: "startDay" });
  session.advance(1_000);
  return session;
}

it("le bonus commence à 2 € : +25 % par euro", () => {
  expect([0, 100, 200, 203, 204, 250, 300, 400, 1_000].map(bonusForRecord)).toEqual([0, 0, 0, 0, 1, 12, 25, 50, 200]);
});

it("chaque attraction appartient à un seul thème", () => {
  expect(THEMES.flatMap((id) => themeOf(id).models).sort()).toEqual([...ATTRACTIONS].sort());
});

it("refuse une saison trop tôt, inconnue ou coupée", () => {
  const session = GameSession.create(1);
  expect(session.dispatch({ type: "startSeason", theme: "family" })).toEqual({ ok: false, reason: "seasonNotReady" });
  session.admin({ type: "setSeasonBest", cents: 299 });
  expect(session.dispatch({ type: "startSeason", theme: "family" })).toEqual({ ok: false, reason: "seasonNotReady" });
  session.admin({ type: "setSeasonBest", cents: 300 });
  expect(session.dispatch({ type: "startSeason", theme: "x" as ThemeId })).toEqual({ ok: false, reason: "unknownTheme" });
  session.admin({ type: "setVariable", variable: "seasons", on: false });
  expect(session.dispatch({ type: "startSeason", theme: "family" })).toEqual({ ok: false, reason: "variableOff" });
  expect(session.admin({ type: "setSeasonBest", cents: -1 })).toEqual({ ok: false, reason: "invalidAmount" });
});

it("repart d'un parc vide en pleine journée, et garde succès, objectifs, records et formations", () => {
  const session = bigPark();
  const price = entryPriceOf(session.state);
  expect(price).toBeGreaterThan(300);
  session.admin({ type: "setStat", stat: "care", level: 3 });
  session.admin({ type: "setGoals", all: true });
  session.dispatch({ type: "setSpeed", speed: 4 });
  const before = structuredClone(session.state);
  const events: string[] = [];
  session.on(({ type }) => events.push(type));
  expect(session.dispatch({ type: "startSeason", theme: "relax" })).toEqual(OK);
  expect(events).toContain("seasonStarted");
  const { state } = session;
  expect(state).toMatchObject({
    clock: { day: 1, tick: 0, phase: "preparation", speed: 4 },
    // 300 €, et les 1 135 € des objectifs déjà atteints.
    finance: { cashCents: 143_500 },
    buildings: [],
    visitors: [],
    history: [],
    yesterday: null,
    staff: { lifeguard: 0, cleaner: 0, technician: 0 },
    goals: GOALS,
    training: before.training,
    weather: before.weather,
    season: { number: 2, theme: "relax", recordCents: price, pastDays: 1 },
  });
  expect(state.achievements).toMatchObject(before.achievements);
  expect(state.records.visitors).toBe(before.records.visitors);
  expect(seasonBonusOf(state)).toBe(bonusForRecord(price));
  reload(session);
  // Il faut battre le record pour recommencer.
  expect(seasonTargetOf(state)).toBeGreaterThan(price);
  session.admin({ type: "setSeasonBest", cents: price });
  expect(session.dispatch({ type: "startSeason", theme: "relax" })).toEqual({ ok: false, reason: "seasonNotReady" });
  // Le nouveau parc se joue normalement.
  session.dispatch({ type: "build", model: "changingRooms" });
  session.dispatch({ type: "build", model: "smallPool" });
  expect(session.dispatch({ type: "startDay" })).toEqual(OK);
  session.admin({ type: "finishDay" });
  expect(state.today.arrivals).toBeGreaterThan(0);
  expect(state.today.bonusCents).toBeGreaterThan(0);
  reload(session);
});

it("garde le meilleur prix de la saison après une vente, et l'annonce une fois", () => {
  const session = bigPark();
  const price = entryPriceOf(session.state);
  let announced = 0;
  session.on(({ type }) => (announced += type === "seasonReady" ? 1 : 0));
  const { id } = session.state.buildings.find(({ model }) => model === "freeFall")!;
  session.admin({ type: "setCash", cents: 1e12 });
  session.dispatch({ type: "upgrade", building: id });
  session.dispatch({ type: "sell", building: id });
  expect(entryPriceOf(session.state)).toBeLessThan(price);
  expect(session.state.season.bestCents).toBeGreaterThan(price);
  session.admin({ type: "finishDay" });
  expect(announced).toBe(0);
  const fresh = GameSession.create(1);
  fresh.on(({ type }) => (announced += type === "seasonReady" ? 1 : 0));
  for (const model of ATTRACTIONS) fresh.admin({ type: "setLevel", model, level: 12 });
  for (const speed of [2, 4] as const) fresh.dispatch({ type: "setSpeed", speed });
  expect(announced).toBe(1);
});

it("le thème attire plus de monde et le bonus augmente les recettes, sauf quand les saisons sont coupées", () => {
  const session = GameSession.create(1);
  session.admin({ type: "setSeasonBest", cents: 400 });
  session.dispatch({ type: "startSeason", theme: "family" });
  const { state } = session;
  expect(themedVisitorsOf(state, "paddlingPool", 5)).toBe(Math.round(1.6 * visitorsOf("paddlingPool", 5)));
  expect(themedVisitorsOf(state, "freeFall", 5)).toBe(visitorsOf("freeFall", 5));
  for (const model of ["changingRooms", "freeFall"] as const) session.admin({ type: "setLevel", model, level: 5 });
  const withBonus = forecastOf(state).incomeCents;
  session.admin({ type: "setVariable", variable: "seasons", on: false });
  expect(themedVisitorsOf(state, "paddlingPool", 5)).toBe(visitorsOf("paddlingPool", 5));
  expect(withBonus / forecastOf(state).incomeCents).toBeCloseTo(1.5, 1);
  session.admin({ type: "resetSeasons" });
  expect(state.season).toMatchObject({ number: 1, theme: null, recordCents: 0 });
  expect(state.buildings).toHaveLength(2);
});

it("reprend une partie de la version 28, et refuse une saison abîmée", () => {
  const { season, ...old } = GameSession.create(1).state;
  const { seasons: _, ...variables } = old.variables;
  expect(GameSession.load(JSON.stringify({ ...old, version: 28, variables })).state).toMatchObject({ version: 30, season, variables: { seasons: true } });
  for (const change of [{ number: 0 }, { number: 2 }, { theme: "relax" }, { recordCents: -1 }, { pastDays: null }])
    expect(() => GameSession.load(JSON.stringify({ ...old, season: { ...season, ...change } }))).toThrow();
});
