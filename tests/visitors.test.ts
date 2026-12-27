import { describe, expect, it } from "vitest";
import { ATTRACTIONS, priceOf, statsOf, visitorsOf, type ModelId } from "../src/core/catalog.ts";
import type { DayReport } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";
import type { GameState } from "../src/core/state.ts";
import { occupancyOf } from "../src/core/stats.ts";
import { expectedVisitors } from "../src/core/systems/visitors.ts";

const RICH = 100_000_000;
const COMFORT: ModelId[] = ["paddlingPool", "straightSlide", "toilets", "snackBar", "deckchairs"];

function park(models: ModelId[], seed = 3) {
  const session = GameSession.create(seed, "easy");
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
    expect(expectedVisitors(park(["paddlingPool"]).state)).toBe(39);
    expect(expectedVisitors(park(["paddlingPool", "paddlingPool"]).state)).toBe(39);
    expect(expectedVisitors(park(["paddlingPool", "wavePool"]).state)).toBe(112);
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
    expect(upgrade("toilets")).toBe(112);
    expect(["paddlingPool", "wavePool", "wavePool", "wavePool"].map((model) => upgrade(model as ModelId))).toEqual([129, 160, 192, 223]);
  });

  it("un double compte avec son meilleur niveau", () => {
    const session = park(["paddlingPool", "paddlingPool"]);
    session.dispatch({ type: "upgrade", building: session.state.buildings.at(-1)!.id });
    expect(expectedVisitors(session.state)).toBe(55);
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
    expect(before).toBe(640);
  });

  it("baissent quand le prix d'entrée monte, jusqu'à zéro", () => {
    const session = park(["paddlingPool"]);
    const at = (cents: number) => {
      session.dispatch({ type: "setPrice", item: "entry", cents });
      return expectedVisitors(session.state);
    };
    expect([0, 2_000, 4_000, 6_000, 9_000].map(at)).toEqual([58, 39, 19, 0, 0]);
  });

  it("restent proches du nombre attendu", () => {
    for (const seed of [1, 2, 3]) {
      const { visitors } = playDay(park(COMFORT, seed));
      expect(visitors).toBeGreaterThan(65);
      expect(visitors).toBeLessThan(105);
    }
  });

  it("rapportent exactement les entrées et les snacks", () => {
    const session = park(COMFORT);
    const before = session.state.finance.cashCents;
    const report = playDay(session);
    const { today, finance } = session.state;
    expect(today.entryIncomeCents).toBe(report.visitors * 2_000);
    expect(today.snackIncomeCents).toBeGreaterThan(0);
    expect(finance.cashCents - before).toBe(report.incomeCents - report.dailyCostCents);
  });
});

describe("files et places", () => {
  it("ne dépassent jamais la capacité, et servent dans l'ordre d'arrivée", () => {
    const session = park(["straightSlide", "wavePool", "lazyRiver", "tubeSlide", "toilets"]);
    session.dispatch({ type: "startDay" });
    let queued = 0;
    let previous = new Map<number, number[]>();
    while (session.state.clock.phase === "open") {
      session.advance(100);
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
          snackBudgetCents: 500,
        complaints: { fun: 0, hunger: 0, rest: 0, hygiene: 0, queue: 0, snackPrice: 0 },
      });
      state.visitors = Array.from({ length: 9 }, (_, i) => ({
        ...person(i + 1),
        activity: i < 8 ? { kind: "using", building: 2, ticksLeft: 1_000 } : { kind: "queueing", building: 2, since: 0 },
      }));
      state.nextVisitorId = 10;
    });
    const last = () => blocked.state.visitors.find(({ id }) => id === 9)!;
    blocked.advance(6_000);
    expect(last().complaints.queue).toBe(0);
    blocked.advance(10_000);
    expect(last().complaints.queue).toBe(100);
    expect(last().satisfaction).toBeLessThan(50);
    blocked.advance(14_000);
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
          snackBudgetCents: 500,
          complaints: { fun: 0, hunger: 0, rest: 0, hygiene: 0, queue: 0, snackPrice: 0 },
        },
      ];
      state.nextVisitorId = 2;
    });
    const visitor = () => tired.state.visitors[0]!;
    tired.advance(1_000);
    expect(visitor().needs.hygiene).toBeCloseTo(91);
    expect(visitor().activity).toMatchObject({ kind: "walking", building: 2 });
    expect(visitor().complaints.hygiene).toBe(10);
    tired.advance(13_000);
    expect(visitor().needs.hygiene).toBeLessThan(15);
    expect(visitor().satisfaction).toBeGreaterThan(50);
  });

  it("donnent une meilleure note quand les services existent", () => {
    const bare = playDay(park(["paddlingPool", "straightSlide"]));
    const full = playDay(park(COMFORT));
    expect(bare.mainComplaint).toBe("hunger");
    expect(full.averageRating!).toBeGreaterThan(bare.averageRating! + 0.5);
  });

  it("font renoncer au snack quand il est trop cher", () => {
    const session = park(COMFORT);
    session.dispatch({ type: "setPrice", item: "snack", cents: 5_000 });
    playDay(session);
    expect(session.state.today.snackIncomeCents).toBe(0);
    expect(session.state.today.complaints.snackPrice).toBeGreaterThan(0);
    expect(session.state.today.complaints.hunger).toBe(0);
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
    session.advance(100);
    for (const { activity } of session.state.visitors) if (activity.kind === "using") used.add(activity.building);
  }
  expect([...used].sort()).toEqual([1, 2, 3, 4, 5, 6]);
});

it("vendre un élément occupé libère ses visiteurs sans bloquer la partie", () => {
  const session = park(["wavePool", "toilets"]);
  session.dispatch({ type: "startDay" });
  session.advance(60_000);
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
  first.advance(70_000);
  const second = GameSession.load(first.save());
  second.admin({ type: "finishDay" });
  expect(second.save()).toBe(whole.save());
  expect(park(COMFORT, 4).save()).not.toBe(whole.save());
});
