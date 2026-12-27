import { describe, expect, it } from "vitest";
import { ATTRACTIONS, isAttraction, priceOf, statsOf, visitorsOf, type ModelId } from "../src/core/catalog.ts";
import type { DayReport } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS, type GameState } from "../src/core/state.ts";
import { occupancyOf } from "../src/core/stats.ts";
import { expectedVisitors } from "../src/core/systems/visitors.ts";
import { startWithoutGoals, withoutUpkeep } from "./helpers.ts";

const RICH = 100_000_000;
const COMFORT: ModelId[] = ["paddlingPool", "straightSlide", "toilets", "snackBar", "deckchairs"];

function park(models: ModelId[], seed = 3) {
  const session = withoutUpkeep(startWithoutGoals(seed));
  session.admin({ type: "setCash", cents: RICH });
  for (const model of ["changingRooms", ...models] as ModelId[]) session.dispatch({ type: "build", model });
  return session;
}

function playDay(session: GameSession): DayReport {
  let report: DayReport | undefined;
  const stop = session.on((event) => {
    if (event.type === "dayEnded") report = event.report;
  });
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  stop();
  if (!report) throw new Error("La journée ne s'est pas terminée.");
  return report;
}

/** Recharge une partie après avoir modifié ses données, pour préparer une situation précise. */
function edit(session: GameSession, change: (state: GameState) => void): GameSession {
  const state = JSON.parse(session.save()) as GameState;
  change(state);
  return GameSession.load(JSON.stringify(state));
}

describe("arrivées", () => {
  it("dépendent des attractions, et un double n'attire personne de plus", () => {
    expect(expectedVisitors(park([]).state)).toBe(0);
    expect(expectedVisitors(park(["toilets"]).state)).toBe(0);
    expect(expectedVisitors(park(["paddlingPool"]).state)).toBe(10);
    expect(expectedVisitors(park(["paddlingPool", "paddlingPool"]).state)).toBe(10);
    expect(expectedVisitors(park(["paddlingPool", "wavePool"]).state)).toBe(38);
  });

  it("partent de 10 à l'achat pour la pataugeoire, avec au moins 2 de plus à chaque attraction", () => {
    expect(ATTRACTIONS.map((model) => visitorsOf(model, 0))).toEqual([10, 13, 15, 17, 19, 22, 25, 28]);
  });

  it("sont plus nombreuses pour une attraction plus chère, à niveau égal", () => {
    const byPrice = [...ATTRACTIONS].sort((a, b) => priceOf(a) - priceOf(b)).map((model) => visitorsOf(model, 1));
    expect(byPrice).toEqual([...new Set(byPrice)].sort((a, b) => a - b));
  });

  it("montent avec le niveau des attractions, pas avec celui des services", () => {
    const session = park(["paddlingPool", "wavePool", "toilets"]);
    const upgrade = (model: ModelId) => {
      const { id } = session.state.buildings.find((building) => building.model === model)!;
      session.dispatch({ type: "upgrade", building: id });
      return expectedVisitors(session.state);
    };
    expect(upgrade("toilets")).toBe(38);
    expect(["paddlingPool", "wavePool", "wavePool", "wavePool"].map((model) => upgrade(model as ModelId))).toEqual([42, 54, 66, 78]);
  });

  it("un double compte avec son meilleur niveau", () => {
    const session = park(["paddlingPool", "paddlingPool"]);
    session.dispatch({ type: "upgrade", building: session.state.buildings.at(-1)!.id });
    expect(expectedVisitors(session.state)).toBe(14);
  });

  it("montent toujours à l'achat d'une attraction différente, même à côté d'attractions au maximum", () => {
    const session = park([]);
    let before = 0;
    for (const model of ATTRACTIONS) {
      session.dispatch({ type: "build", model });
      const expected = expectedVisitors(session.state);
      expect(expected, model).toBeGreaterThan(before);
      const { id } = session.state.buildings.at(-1)!;
      for (let i = 0; i < 3; i++) session.dispatch({ type: "upgrade", building: id });
      before = expectedVisitors(session.state);
    }
    expect(before).toBe(339);
  });

  it("restent proches du nombre attendu", () => {
    for (const seed of [1, 2, 3]) {
      const { visitors } = playDay(park(COMFORT, seed));
      expect(visitors).toBeGreaterThan(18);
      expect(visitors).toBeLessThan(34);
    }
  });

  it("rapportent exactement les entrées et les snacks", () => {
    const session = park(COMFORT);
    const before = session.state.finance.cashCents;
    const report = playDay(session);
    const { today, finance } = session.state;
    expect(today.entryIncomeCents).toBe(report.visitors * 100);
    expect(today.snackIncomeCents).toBeGreaterThan(0);
    expect(finance.cashCents - before).toBe(report.incomeCents - report.dailyCostCents);
  });
});

describe("files et places", () => {
  it("ne dépassent jamais la capacité, et servent dans l'ordre d'arrivée", () => {
    const session = park(["straightSlide", "wavePool", "lazyRiver", "tubeSlide", "toilets"]);
    // Les attractions au niveau 3 attirent assez de monde pour créer des files.
    for (const { id, model } of session.state.buildings.filter(({ model }) => isAttraction(model))) {
      for (let i = 0; i < 3; i++) expect(session.dispatch({ type: "upgrade", building: id }), model).toEqual({ ok: true });
    }
    session.dispatch({ type: "startDay" });
    let queued = 0;
    let previous = new Map<number, number[]>();
    while (session.state.clock.phase === "open") {
      session.advance(TICK_MS);
      const now = occupancyOf(session.state);
      const using = new Set(session.state.visitors.filter((v) => v.activity.kind === "using").map((v) => v.id));
      for (const { id, model, level } of session.state.buildings) {
        const place = now.get(id)!;
        expect(place.using).toBeLessThanOrEqual(statsOf(model, level).capacity);
        queued = Math.max(queued, place.queue.length);
        // Parmi ceux qui attendaient, personne n'entre avant quelqu'un arrivé plus tôt et qui attend encore.
        const before = previous.get(id) ?? [];
        const firstWaiting = before.findIndex((visitor) => place.queue.includes(visitor));
        if (firstWaiting >= 0) {
          expect(before.slice(firstWaiting).some((visitor) => using.has(visitor))).toBe(false);
        }
      }
      previous = new Map([...now].map(([id, { queue }]) => [id, queue]));
    }
    expect(queued).toBeGreaterThan(5);
  });

  it("font râler puis renoncer ceux qui attendent trop", () => {
    const busy = park(["toilets"]);
    busy.dispatch({ type: "startDay" });
    const blocked = edit(busy, (state) => {
      const person = (id: number) => ({
        id,
        needs: { fun: 0, hunger: 0, rest: 0, hygiene: 50 },
        satisfaction: 50,
        leaveAt: 1_700,
        lastBuilding: null,
        complaints: { fun: 0, hunger: 0, rest: 0, hygiene: 0, queue: 0, dirt: 0, breakdown: 0 },
      });
      state.visitors = Array.from({ length: 9 }, (_, i) => ({
        ...person(i + 1),
        activity: i < 8 ? { kind: "using", building: 2, ticksLeft: 1_000 } : { kind: "queueing", building: 2, since: 0 },
      }));
      state.nextVisitorId = 10;
    });
    const last = () => blocked.state.visitors.find(({ id }) => id === 9)!;
    blocked.advance(60 * TICK_MS);
    expect(last().complaints.queue).toBe(0);
    blocked.advance(100 * TICK_MS);
    expect(last().complaints.queue).toBe(100);
    expect(last().satisfaction).toBeLessThan(50);
    blocked.advance(140 * TICK_MS);
    expect(last().activity.kind).not.toBe("queueing");
  });
});

describe("besoins", () => {
  it("montent avec le temps et baissent après une utilisation", () => {
    const session = park(["toilets"]);
    session.dispatch({ type: "startDay" });
    const tired = edit(session, (state) => {
      state.visitors = [
        {
          id: 1,
          needs: { fun: 0, hunger: 0, rest: 0, hygiene: 90 },
          satisfaction: 50,
          activity: { kind: "idle" },
          leaveAt: 1_700,
          lastBuilding: null,
          complaints: { fun: 0, hunger: 0, rest: 0, hygiene: 0, queue: 0, dirt: 0, breakdown: 0 },
        },
      ];
      state.nextVisitorId = 2;
    });
    const visitor = () => tired.state.visitors[0]!;
    tired.advance(10 * TICK_MS);
    expect(visitor().needs.hygiene).toBeCloseTo(91.2);
    expect(visitor().activity).toMatchObject({ kind: "walking", building: 2 });
    expect(visitor().complaints.hygiene).toBe(10);
    tired.advance(130 * TICK_MS);
    expect(visitor().needs.hygiene).toBeLessThan(15);
    expect(visitor().satisfaction).toBeGreaterThan(50);
  });

  it("donnent une meilleure note quand les services existent", () => {
    const bare = playDay(park(["paddlingPool", "straightSlide"]));
    const full = playDay(park(COMFORT));
    expect(bare.mainComplaint).toBe("hunger");
    expect(full.averageRating!).toBeGreaterThan(bare.averageRating! + 0.5);
  });

  it("le snack améliore surtout la note, et pèse peu dans les recettes", () => {
    let gained = 0;
    for (const seed of [1, 2, 3]) {
      const session = park(COMFORT, seed);
      const without = playDay(park(COMFORT.filter((model) => model !== "snackBar"), seed));
      gained += (playDay(session).averageRating! - without.averageRating!) / 3;
      const { entryIncomeCents, snackIncomeCents } = session.state.today;
      expect(snackIncomeCents).toBeGreaterThan(0);
      expect(snackIncomeCents).toBeLessThan(0.15 * entryIncomeCents);
    }
    expect(gained).toBeGreaterThan(0.5);
  });
});

describe("départs", () => {
  it("tout le monde est reparti et a noté le parc à la fermeture", () => {
    const session = park(COMFORT);
    const report = playDay(session);
    expect(session.state.visitors).toEqual([]);
    expect(session.state.today.departures).toBe(report.visitors);
    expect(report.averageRating).toBeGreaterThanOrEqual(1);
    expect(report.averageRating).toBeLessThanOrEqual(5);
  });

  it("les chiffres du jour repartent de zéro le lendemain", () => {
    const session = park(COMFORT);
    playDay(session);
    session.dispatch({ type: "startDay" });
    expect(session.state.today).toMatchObject({ arrivals: 0, departures: 0, entryIncomeCents: 0 });
  });
});

it("les visiteurs se répartissent entre toutes les attractions", () => {
  const session = park(["paddlingPool", "straightSlide", "lazyRiver", "tubeSlide", "wavePool"]);
  const used = new Set<number>();
  session.dispatch({ type: "startDay" });
  while (session.state.clock.phase === "open") {
    session.advance(TICK_MS);
    for (const { activity } of session.state.visitors) if (activity.kind === "using") used.add(activity.building);
  }
  expect([...used].sort()).toEqual([1, 2, 3, 4, 5, 6]);
});

it("vendre un élément occupé libère ses visiteurs sans bloquer la partie", () => {
  const session = park(["wavePool", "toilets"]);
  session.dispatch({ type: "startDay" });
  session.advance(600 * TICK_MS);
  const inPool = () =>
    session.state.visitors.filter(({ activity }) => "building" in activity && activity.building === 2).length;
  expect(inPool()).toBeGreaterThan(0);
  session.dispatch({ type: "sell", building: 2 });
  expect(inPool()).toBe(0);
  expect(() => GameSession.load(session.save())).not.toThrow();
  session.dispatch({ type: "sell", building: 1 });
  session.admin({ type: "finishDay" });
  expect(session.state.clock.phase).toBe("report");
});

it("la même graine donne exactement la même journée, même coupée par une sauvegarde", () => {
  const whole = park(COMFORT);
  playDay(whole);
  const first = park(COMFORT);
  first.dispatch({ type: "startDay" });
  first.advance(700 * TICK_MS);
  const second = GameSession.load(first.save());
  second.admin({ type: "finishDay" });
  expect(second.save()).toBe(whole.save());
  expect(park(COMFORT, 4).save()).not.toBe(whole.save());
});
