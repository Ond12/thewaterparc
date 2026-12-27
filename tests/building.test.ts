import { describe, expect, it } from "vitest";
import { ATTRACTIONS, SERVICES, statsOf, type ModelId } from "../src/core/catalog.ts";
import type { GameEvent } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";

const START = 2_000_000;

function start() {
  const session = GameSession.create(1, "easy");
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
    expect(build("straightSlide")).toEqual({ ok: true });
    expect(session.state.buildings).toEqual([{ id: 1, model: "straightSlide", level: 0 }]);
    expect(cash()).toBe(START - 480_000);
    expect(events).toEqual([{ type: "built", building: 1, model: "straightSlide", costCents: 480_000 }]);
  });

  it("est possible avec exactement la somme, refusé avec un centime de moins", () => {
    const { session, events, build, cash } = start();
    session.admin({ type: "setCash", cents: 479_999 });
    expect(build("straightSlide")).toEqual({ ok: false, reason: "notEnoughCash" });
    expect(cash()).toBe(479_999);
    expect(session.state.buildings).toEqual([]);
    expect(events).toEqual([]);
    session.admin({ type: "setCash", cents: 480_000 });
    expect(build("straightSlide")).toEqual({ ok: true });
    expect(cash()).toBe(0);
  });

  it.each(["rocket", "toString", null])("refuse le modèle inconnu %s", (model) => {
    expect(start().build(model as ModelId)).toEqual({ ok: false, reason: "unknownModel" });
  });

  it("propose 5 attractions et 4 services", () => {
    expect([ATTRACTIONS.length, SERVICES.length]).toEqual([5, 4]);
  });
});

describe("amélioration", () => {
  it("coûte 40 %, 60 % puis 80 % du prix de référence, et s'arrête au niveau 3", () => {
    const { session, build, upgrade, cash } = start();
    build("straightSlide");
    upgrade(1);
    expect(cash()).toBe(START - 800_000);
    upgrade(1);
    expect(cash()).toBe(START - 800_000 - 480_000);
    upgrade(1);
    expect(cash()).toBe(START - 800_000 - 480_000 - 640_000);
    expect(session.state.buildings[0]?.level).toBe(3);
    const before = session.save();
    expect(upgrade(1)).toEqual({ ok: false, reason: "maxLevel" });
    expect(session.save()).toBe(before);
  });

  it("augmente la capacité et le coût par jour", () => {
    expect([0, 1, 2, 3].map((level) => statsOf("lazyRiver", level))).toEqual([
      { capacity: 22, dailyCostCents: 24_000 },
      { capacity: 32, dailyCostCents: 30_000 },
      { capacity: 42, dailyCostCents: 36_000 },
      { capacity: 51, dailyCostCents: 42_000 },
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
    build("straightSlide");
    session.admin({ type: "setCash", cents: 319_999 });
    expect(upgrade(1)).toEqual({ ok: false, reason: "notEnoughCash" });
    expect(upgrade(9)).toEqual({ ok: false, reason: "unknownBuilding" });
    expect(session.state.buildings[0]?.level).toBe(0);
  });
});

describe("vente", () => {
  it("rend la moitié de l'achat et des améliorations", () => {
    const { session, build, upgrade, sell, cash } = start();
    build("straightSlide");
    upgrade(1);
    const before = cash();
    expect(sell(1)).toEqual({ ok: true });
    expect(cash() - before).toBe(400_000);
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

describe("journée", () => {
  it("ne s'ouvre pas sans vestiaires", () => {
    const { session, build } = start();
    expect(session.dispatch({ type: "startDay" })).toEqual({ ok: false, reason: "noChangingRooms" });
    build("changingRooms");
    expect(session.dispatch({ type: "startDay" })).toEqual({ ok: true });
  });

  it("paie les coûts le soir, même sans argent, et une seule fois", () => {
    const { session, events, build, cash } = start();
    build("changingRooms");
    build("toilets");
    session.dispatch({ type: "startDay" });
    session.admin({ type: "setCash", cents: 0 });
    session.advance(100_000);
    expect(cash()).toBe(0);
    session.advance(500_000);
    expect(cash()).toBe(-6_400);
    expect(events.at(-1)).toMatchObject({ type: "dayEnded", report: { day: 1, dailyCostCents: 6_400 } });
  });

  it("permet d'acheter pendant la pause", () => {
    const { session, build } = start();
    build("changingRooms");
    session.dispatch({ type: "startDay" });
    session.dispatch({ type: "setSpeed", speed: 0 });
    expect(build("deckchairs")).toEqual({ ok: true });
  });
});
