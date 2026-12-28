import { describe, expect, it } from "vitest";
import { ATTRACTIONS, maxLevelOf, priceOf, resaleValueOf, SERVICES, statsOf, upgradePriceOf, type ModelId } from "../src/core/catalog.ts";
import type { GameEvent } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";
import { newBuilding, TICK_MS } from "../src/core/state.ts";
import { startWithoutGoals } from "./helpers.ts";

const START = 30_000;

function start() {
  const session = startWithoutGoals(1);
  const events: GameEvent[] = [];
  session.on((event) => events.push(event));
  return {
    session,
    events,
    cash: () => session.state.finance.cashCents,
    build: (model: ModelId) => session.dispatch({ type: "build", model }),
    upgrade: (building: number) => session.dispatch({ type: "upgrade", building }),
    sell: (building: number) => session.dispatch({ type: "sell", building }),
  };
}

describe("achat", () => {
  it("ajoute l'élément au niveau 0 et retire son prix", () => {
    const { session, events, build, cash } = start();
    expect(build("paddlingPool")).toEqual({ ok: true });
    expect(session.state.buildings).toEqual([newBuilding(1, "paddlingPool", 0)]);
    expect(cash()).toBe(START - 21_600);
    expect(events[0]).toEqual({ type: "built", building: 1, model: "paddlingPool", costCents: 21_600 });
  });

  it("est possible avec exactement la somme, refusé avec un centime de moins", () => {
    const { session, events, build, cash } = start();
    session.admin({ type: "setCash", cents: 149_399 });
    expect(build("straightSlide")).toEqual({ ok: false, reason: "notEnoughCash" });
    expect(cash()).toBe(149_399);
    expect(session.state.buildings).toEqual([]);
    expect(events).toEqual([]);
    session.admin({ type: "setCash", cents: 149_400 });
    expect(build("straightSlide")).toEqual({ ok: true });
    expect(cash()).toBe(0);
  });

  it("n'est possible qu'une fois par modèle, sauf après une vente", () => {
    const { session, build, sell } = start();
    for (const model of ["paddlingPool", "toilets"] as const) {
      build(model);
      const before = session.save();
      expect(build(model)).toEqual({ ok: false, reason: "alreadyOwned" });
      expect(session.save()).toBe(before);
    }
    sell(1);
    expect(build("paddlingPool")).toEqual({ ok: true });
  });

  it.each(["rocket", "toString", null])("refuse le modèle inconnu %s", (model) => {
    expect(start().build(model as ModelId)).toEqual({ ok: false, reason: "unknownModel" });
  });

  it("propose 13 attractions et 4 services", () => {
    expect([ATTRACTIONS.length, SERVICES.length]).toEqual([13, 4]);
  });

  it("garde un premier prix bas pour les vestiaires et le petit bassin, mais pas pour leurs améliorations", () => {
    expect([priceOf("changingRooms"), priceOf("smallPool")]).toEqual([5_400, 20_400]);
    expect([upgradePriceOf("changingRooms", 0), upgradePriceOf("smallPool", 0)]).toEqual([10_800, 40_800]);
    expect(resaleValueOf("smallPool", 1)).toBe((20_400 + 40_800) / 2);
  });

  it("range les attractions de la moins chère à la plus chère à améliorer, chacune à un prix différent", () => {
    const prices = ATTRACTIONS.map((model) => upgradePriceOf(model, 0)!);
    expect(prices).toEqual([...new Set(prices)].sort((a, b) => a - b));
  });
});

describe("amélioration", () => {
  it("coûte 60 %, 90 % puis 120 % du prix de référence, puis 35 % de plus au niveau 4 et 50 % de plus à partir du niveau 5", () => {
    const { session, build, upgrade } = start();
    session.admin({ type: "setCash", cents: 100_000_000 });
    build("straightSlide");
    const costs = Array.from({ length: 6 }, () => {
      const before = session.state.finance.cashCents;
      upgrade(1);
      return before - session.state.finance.cashCents;
    });
    expect(costs).toEqual([149_400, 224_100, 298_800, 403_400, 605_100, 907_600]);
    expect(session.state.buildings[0]?.level).toBe(6);
    expect(GameSession.load(session.save()).state.buildings[0]?.level).toBe(6);
  });

  it("coûte 15 % de plus à chaque niveau pour le snack, les toilettes et les vestiaires, sans toucher à leur premier prix", () => {
    const prices = (model: ModelId) => [0, 1, 2, 3, 4, 9].map((level) => upgradePriceOf(model, level));
    expect(prices("snackBar")).toEqual([10_800, 12_400, 14_300, 16_400, 18_900, 38_000]);
    expect(prices("changingRooms")).toEqual(prices("snackBar"));
    expect(prices("toilets")).toEqual([5_400, 6_210, 7_140, 8_210, 9_440, 19_000]);
    expect([priceOf("snackBar"), priceOf("toilets"), priceOf("changingRooms")]).toEqual([10_800, 5_400, 5_400]);
    expect(prices("deckchairs")).toEqual([1_800, 2_700, 3_600, 4_860, 7_290, 55_400]);
  });

  it("continue après le niveau 3 : chaque élément gagne des places du même pas", () => {
    const { session, build, upgrade } = start();
    session.admin({ type: "setCash", cents: 100_000_000 });
    build("toilets");
    for (let i = 0; i < 6; i++) expect(upgrade(1)).toEqual({ ok: true });
    expect([3, 4, 5, 6].map((level) => statsOf("toilets", level).capacity)).toEqual([6, 8, 9, 10]);
    expect([2, 3, 4, 5].map((level) => statsOf("lazyRiver", level).capacity)).toEqual([35, 43, 51, 59]);
  });

  it("garde des montants exacts jusqu'à la limite technique", () => {
    for (const model of [...ATTRACTIONS, ...SERVICES]) {
      expect(upgradePriceOf(model, maxLevelOf(model))).toBeNull();
      for (let level = 0; level <= maxLevelOf(model); level++) {
        const amounts = [resaleValueOf(model, level), statsOf(model, level).dailyCostCents, upgradePriceOf(model, level) ?? 0];
        expect(amounts.every(Number.isSafeInteger), `${model} ${level}`).toBe(true);
      }
    }
  });

  it("augmente la capacité et le coût par jour", () => {
    expect([0, 1, 2, 3].map((level) => statsOf("lazyRiver", level))).toEqual([
      { capacity: 19, dailyCostCents: 560 },
      { capacity: 27, dailyCostCents: 700 },
      { capacity: 35, dailyCostCents: 840 },
      { capacity: 43, dailyCostCents: 980 },
    ]);
  });

  it("augmente la capacité de chaque élément à chaque niveau", () => {
    for (const model of [...ATTRACTIONS, ...SERVICES]) {
      const capacities = [0, 1, 2, 3].map((level) => statsOf(model, level).capacity);
      expect(capacities, model).toEqual([...new Set(capacities)].sort((a, b) => a - b));
    }
  });

  it("est refusée sans assez d'argent, ou pour un élément absent", () => {
    const { session, build, upgrade } = start();
    build("paddlingPool");
    session.admin({ type: "setCash", cents: 7_199 });
    expect(upgrade(1)).toEqual({ ok: false, reason: "notEnoughCash" });
    expect(upgrade(9)).toEqual({ ok: false, reason: "unknownBuilding" });
    expect(session.state.buildings[0]?.level).toBe(0);
  });
});

describe("vente", () => {
  it("rend la moitié de l'achat et des améliorations", () => {
    const { session, build, upgrade, sell, cash } = start();
    session.admin({ type: "setCash", cents: 300_000 });
    build("straightSlide");
    upgrade(1);
    const before = cash();
    expect(sell(1)).toEqual({ ok: true });
    expect(cash() - before).toBe(149_400);
    expect(session.state.buildings).toEqual([]);
    expect(sell(1)).toEqual({ ok: false, reason: "unknownBuilding" });
  });

  it("ne réutilise jamais un numéro", () => {
    const { session, build, sell } = start();
    build("toilets");
    sell(1);
    build("toilets");
    expect(session.state.buildings[0]?.id).toBe(2);
  });
});

describe("aide pour rouvrir", () => {
  it("rend toujours de quoi racheter des vestiaires et une attraction, même après des ventes à perte", () => {
    const { session, build, sell, cash } = start();
    // Acheter et revendre sans fin, le pire que le joueur puisse faire.
    for (let id = 1; id <= 300; id++) {
      const model = [...ATTRACTIONS, ...SERVICES].filter((m) => priceOf(m) <= cash()).sort((a, b) => priceOf(b) - priceOf(a))[0]!;
      expect(build(model)).toEqual({ ok: true });
      expect(sell(id)).toEqual({ ok: true });
    }
    expect(build("changingRooms")).toEqual({ ok: true });
    expect(build("smallPool")).toEqual({ ok: true });
    expect(session.dispatch({ type: "startDay" })).toEqual({ ok: true });
  });

  it("n'est pas versée quand le joueur peut s'en sortir seul", () => {
    const { events, build, sell } = start();
    build("toilets");
    sell(1);
    expect(events.at(-1)).toMatchObject({ type: "sold", aidCents: 0 });
  });
});

describe("journée", () => {
  it("peut commencer avec l'argent de départ : vestiaires, une attraction, et il reste de l'argent", () => {
    const { session, build, cash } = start();
    expect(build("changingRooms")).toEqual({ ok: true });
    expect(build("paddlingPool")).toEqual({ ok: true });
    expect(cash()).toBeGreaterThan(0);
    expect(session.dispatch({ type: "startDay" })).toEqual({ ok: true });
  });

  it("ne s'ouvre pas sans vestiaires", () => {
    const { session, build } = start();
    expect(session.dispatch({ type: "startDay" })).toEqual({ ok: false, reason: "noChangingRooms" });
    build("changingRooms");
    expect(session.dispatch({ type: "startDay" })).toEqual({ ok: true });
  });

  it("ne descend jamais sous zéro, même sans argent ni recettes", () => {
    const { session, events, build, cash } = start();
    build("changingRooms");
    build("toilets");
    session.dispatch({ type: "startDay" });
    session.admin({ type: "setCash", cents: 0 });
    session.advance(1000 * TICK_MS);
    expect(cash()).toBe(0);
    session.advance(5000 * TICK_MS);
    expect(cash()).toBe(0);
    expect(events.at(-1)).toMatchObject({ type: "dayEnded", report: { day: 1, dailyCostCents: 0, fullCostCents: 232 } });
  });

  it("permet d'acheter pendant la pause", () => {
    const { session, build } = start();
    build("changingRooms");
    session.dispatch({ type: "startDay" });
    session.dispatch({ type: "setSpeed", speed: 0 });
    expect(build("deckchairs")).toEqual({ ok: true });
  });
});
