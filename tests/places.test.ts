import { describe, expect, it } from "vitest";
import { TestConsole } from "../src/cli/console.ts";
import { isAttraction, statsOf, type ModelId } from "../src/core/catalog.ts";
import { latestReportOf, reportOf, worstPlaceOf } from "../src/core/places.ts";
import { withoutUpkeep } from "./helpers.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS } from "../src/core/state.ts";
import { occupancyOf } from "../src/core/stats.ts";
import { snackPriceOf } from "../src/core/systems/visitors.ts";

const BIG: ModelId[] = ["changingRooms", "paddlingPool", "straightSlide", "lazyRiver", "tubeSlide", "wavePool", "toilets", "snackBar"];

function open(models: ModelId[]) {
  const session = withoutUpkeep(GameSession.create(3));
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of models) session.dispatch({ type: "build", model });
  session.dispatch({ type: "startDay" });
  return session;
}
const building = (session: GameSession, model: ModelId) => session.state.buildings.find((item) => item.model === model)!;
const today = (session: GameSession, model: ModelId) => reportOf(session.state, session.state.today, building(session, model))!;

describe("mesures d'un élément", () => {
  it("suivent ce qui se passe vraiment, tour par tour", () => {
    const session = open(BIG);
    const { id } = building(session, "snackBar");
    let used = 0;
    let ticks = 0;
    while (session.state.clock.tick < 1_700) {
      session.advance(TICK_MS);
      used += occupancyOf(session.state).get(id)!.using;
      ticks += 1;
    }
    const place = session.state.today.places[id]!;
    expect(place.openTicks).toBe(ticks);
    expect(place.usedTicks).toBe(used);
    expect(place.seatTicks).toBe(statsOf("snackBar", 0).capacity * ticks);
    expect(place.incomeCents).toBe(session.state.today.snackIncomeCents);
    expect(place.visits).toBe(place.incomeCents / snackPriceOf(session.state));
  });

  it("compte chaque visiteur une fois aux vestiaires", () => {
    const session = open(["changingRooms", "paddlingPool"]);
    session.admin({ type: "finishDay" });
    expect(today(session, "changingRooms").visits).toBe(session.state.today.arrivals);
  });

  it("partage la popularité entre attractions d'un côté, services de l'autre", () => {
    const session = open(BIG);
    session.admin({ type: "finishDay" });
    const share = (models: ModelId[]) => models.reduce((sum, model) => sum + today(session, model).sharePercent!, 0);
    expect(share(["paddlingPool", "straightSlide", "lazyRiver", "tubeSlide", "wavePool"])).toBeCloseTo(100);
    expect(share(["changingRooms", "toilets", "snackBar"])).toBeCloseTo(100);
  });

  it("ne voient aucune attente quand les files sont coupées, et jamais plus de 100 % de remplissage", () => {
    const session = open(BIG);
    session.admin({ type: "setVariable", variable: "queues", on: false });
    session.admin({ type: "finishDay" });
    for (const { model } of session.state.buildings) {
      const report = today(session, model);
      expect(report).toMatchObject({ averageWaitTicks: 0, longestQueue: 0, queuePercent: 0, gaveUp: 0 });
      expect(report.fillPercent).toBeLessThanOrEqual(100);
    }
  });
});

describe("points bloquants", () => {
  it("désignent l'élément où l'on attend le plus, et disparaissent une fois la place ajoutée", () => {
    const session = open(BIG);
    // Des attractions au niveau 3 remplissent le parc sans agrandir les services.
    for (const { id, model } of session.state.buildings.filter(({ model }) => isAttraction(model))) {
      for (let i = 0; i < 3; i++) expect(session.dispatch({ type: "upgrade", building: id }), model).toEqual({ ok: true });
    }
    session.admin({ type: "finishDay" });
    const worst = worstPlaceOf(session.state)!;
    expect(worst.building.model).toBe("snackBar");
    expect(worst.report.averageWaitTicks).toBeGreaterThanOrEqual(30);
    for (const { id, model } of session.state.buildings.filter(({ model }) => !isAttraction(model))) {
      for (let i = 0; i < 8; i++) expect(session.dispatch({ type: "upgrade", building: id }), model).toEqual({ ok: true });
    }
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
    expect(worstPlaceOf(session.state)).toBeNull();
  });

  it("comptent les abandons quand une file ne bouge plus", () => {
    const session = open(["changingRooms", "paddlingPool"]);
    const { id } = building(session, "changingRooms");
    session.advance(200 * TICK_MS);
    const state = JSON.parse(session.save());
    const [first] = state.visitors;
    // Une file pleine de visiteurs arrivés il y a longtemps, devant des vestiaires tous occupés.
    state.clock.tick = 600;
    state.nextVisitorId = 100;
    state.visitors = Array.from({ length: 40 }, (_, i) => ({
      ...first,
      id: i + 1,
      leaveAt: 1_700,
      activity: i < 21 ? { kind: "using", building: id, ticksLeft: 400 } : { kind: "queueing", building: id, since: 299 },
    }));
    const stuck = GameSession.load(JSON.stringify(state));
    stuck.advance(10 * TICK_MS);
    const report = today(stuck, "changingRooms");
    expect(report.gaveUp).toBeGreaterThanOrEqual(19);
    expect(report.longestWaitTicks).toBeGreaterThanOrEqual(300);
    expect(report.status).toBe("blocked");
  });
});

describe("journée analysée", () => {
  it("est la veille en début de journée, puis la journée en cours", () => {
    const session = open(BIG);
    const snack = building(session, "snackBar");
    expect(latestReportOf(session.state, snack)).toBeNull();
    session.admin({ type: "finishDay" });
    const first = today(session, "snackBar");
    session.dispatch({ type: "startDay" });
    session.advance(100 * TICK_MS);
    expect(latestReportOf(session.state, snack)).toEqual(first);
    session.advance(300 * TICK_MS);
    expect(latestReportOf(session.state, snack)).toEqual(today(session, "snackBar"));
  });

  it("est sauvegardée, vérifiée, et vide pour une partie de la version 8", () => {
    const session = open(BIG);
    session.advance(600 * TICK_MS);
    expect(GameSession.load(session.save()).state.today.places).toEqual(session.state.today.places);
    const { places, ...old } = session.state.today;
    expect(GameSession.load(JSON.stringify({ ...session.state, version: 8, today: old })).state.today.places).toEqual({});
    const broken = { ...places, 1: { ...places[1], visits: -1 } };
    expect(() => GameSession.load(JSON.stringify({ ...session.state, today: { ...old, places: broken } }))).toThrow();
  });
});

it("la console montre le détail d'un élément", () => {
  const game = new TestConsole({ read: () => "", write: () => {} });
  for (const line of ["acheter vestiaires", "acheter pataugeoire"]) game.run(line);
  expect(game.run("details 2")).toContain("Pas encore de chiffres");
  for (const line of ["jour", "fin"]) game.run(line);
  expect(game.run("details 2")).toMatch(/Visites : \d+[\s\S]*Popularité : 100/);
  expect(game.run("details 9")).toContain("n'est pas dans le parc");
});
