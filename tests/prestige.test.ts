import { describe, expect, it } from "vitest";
import { ATTRACTIONS, statsOf, visitorsOf, type ModelId } from "../src/core/catalog.ts";
import { GameSession } from "../src/core/session.ts";
import { dailyCostsOf } from "../src/core/systems/finance.ts";
import { attendanceOf } from "../src/core/systems/visitors.ts";

function park(levels: Partial<Record<ModelId, number>>) {
  const session = GameSession.create(3, "easy");
  session.admin({ type: "setCash", cents: 1_000_000_000_000 });
  for (const [model, level] of Object.entries({ changingRooms: 0, ...levels })) {
    session.dispatch({ type: "build", model: model as ModelId });
    const { id } = session.state.buildings.at(-1)!;
    for (let i = 0; i < level; i++) session.dispatch({ type: "upgrade", building: id });
  }
  return session;
}

describe("prestige", () => {
  it("ne change rien jusqu'au niveau 3, puis fait monter le prix d'entrée sans attirer plus de monde", () => {
    const prices = [0, 3, 4, 10, 20].map((level) => attendanceOf(park({ wavePool: level }).state).entryPriceCents);
    expect(prices).toEqual([200, 200, 205, 260, 553]);
    expect(visitorsOf("wavePool", 9)).toBe(visitorsOf("wavePool", 3));
    expect(statsOf("wavePool", 9).capacity).toBe(statsOf("wavePool", 3).capacity);
  });

  it("monte de 15 % quand toutes les attractions passent ensemble du niveau 3 au niveau 4", () => {
    const all = Object.fromEntries(ATTRACTIONS.map((model) => [model, 4]));
    expect(attendanceOf(park(all).state).entryPriceCents).toBe(230);
  });

  it("n'est jamais réduit par un achat ou une amélioration", () => {
    const session = park({ paddlingPool: 12 });
    let before = attendanceOf(session.state).entryPriceCents;
    const check = () => {
      const { entryPriceCents } = attendanceOf(session.state);
      expect(entryPriceCents).toBeGreaterThanOrEqual(before);
      before = entryPriceCents;
    };
    for (const model of ["wavePool", "paddlingPool", "toilets"] as const) {
      session.dispatch({ type: "build", model });
      check();
      for (let i = 0; i < 3; i++) {
        session.dispatch({ type: "upgrade", building: session.state.buildings.at(-1)!.id });
        check();
      }
    }
  });

  it("fait payer le prix du moment, et une ancienne partie perd le sien", () => {
    const session = park({ paddlingPool: 12 });
    const { entryPriceCents } = attendanceOf(session.state);
    session.dispatch({ type: "startDay" });
    session.advance(60_000);
    expect(session.state.today.entryIncomeCents).toBe(session.state.today.arrivals * entryPriceCents);
    const { state } = session;
    const old = { ...state, version: 12, finance: { ...state.finance, entryPriceCents: 9_900 } };
    expect(GameSession.load(JSON.stringify(old)).state.finance).not.toHaveProperty("entryPriceCents");
  });

  it("rend toujours plus rentable un parc dont toutes les attractions montent", () => {
    let before = 0;
    for (const level of [3, 10, 20, 40, 80]) {
      const { state } = park(Object.fromEntries(ATTRACTIONS.map((model) => [model, level])));
      const { expected, entryPriceCents } = attendanceOf(state);
      const gain = expected * entryPriceCents - dailyCostsOf(state);
      expect(gain).toBeGreaterThan(before);
      before = gain;
    }
  });

  it("augmente le budget au snack", () => {
    const budgets = (level: number) => {
      const session = park({ wavePool: level });
      session.dispatch({ type: "startDay" });
      session.advance(60_000);
      return session.state.visitors.map(({ snackBudgetCents }) => snackBudgetCents);
    };
    expect(Math.max(...budgets(3))).toBeLessThanOrEqual(150);
    expect(Math.max(...budgets(20))).toBeGreaterThan(300);
  });
});
