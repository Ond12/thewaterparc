import { describe, expect, it } from "vitest";
import { statsOf, visitorsOf, type ModelId } from "../src/core/catalog.ts";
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
  it("vaut 1 jusqu'au niveau 3, puis monte de 15 % par niveau sans attirer plus de monde", () => {
    const prestige = (level: number) => attendanceOf(park({ paddlingPool: level }).state).prestige;
    expect([0, 3, 4, 5].map(prestige).map((value) => Number(value.toFixed(4)))).toEqual([1, 1, 1.15, 1.3225]);
    expect(visitorsOf("paddlingPool", 9)).toBe(visitorsOf("paddlingPool", 3));
    expect(statsOf("paddlingPool", 9).capacity).toBe(statsOf("paddlingPool", 3).capacity);
  });

  it("est la moyenne des attractions selon les visiteurs attirés", () => {
    const { prestige } = attendanceOf(park({ paddlingPool: 4, wavePool: 3 }).state);
    expect(prestige).toBeCloseTo((55 * 1.15 + 105) / 160);
  });

  it("garde le même nombre de visiteurs quand le prix d'entrée suit", () => {
    const session = park({ wavePool: 13 });
    const { prestige, expected } = attendanceOf(session.state);
    session.dispatch({ type: "setPrice", item: "entry", cents: Math.round(2_000 * prestige) });
    expect(attendanceOf(session.state).expected).toBe(attendanceOf(park({ wavePool: 3 }).state).expected);
    expect(expected).toBeGreaterThan(attendanceOf(session.state).expected);
  });

  it("rend le parc toujours plus rentable quand on améliore et qu'on suit le prix", () => {
    let before = 0;
    for (const level of [3, 10, 20, 40, 80]) {
      const session = park({ paddlingPool: level, wavePool: level });
      const { prestige } = attendanceOf(session.state);
      const price = Math.round(2_700 * prestige);
      session.dispatch({ type: "setPrice", item: "entry", cents: price });
      const gain = attendanceOf(session.state).expected * price - dailyCostsOf(session.state);
      expect(gain).toBeGreaterThan(before);
      before = gain;
    }
  });

  it("augmente le budget au snack", () => {
    const budgets = (level: number) => {
      const session = park({ paddlingPool: level });
      session.dispatch({ type: "startDay" });
      session.advance(60_000);
      return session.state.visitors.map(({ snackBudgetCents }) => snackBudgetCents);
    };
    expect(Math.max(...budgets(3))).toBeLessThanOrEqual(1_500);
    expect(Math.max(...budgets(12))).toBeGreaterThan(3_000);
  });
});
