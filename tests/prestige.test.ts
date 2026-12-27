import { describe, expect, it } from "vitest";
import { ATTRACTIONS, statsOf, visitorsOf, type ModelId } from "../src/core/catalog.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS } from "../src/core/state.ts";
import { dailyCostsOf } from "../src/core/costs.ts";
import { attendanceOf, entryPriceOf, snackPriceOf } from "../src/core/systems/visitors.ts";

function park(levels: Partial<Record<ModelId, number>>) {
  const session = GameSession.create(3);
  session.admin({ type: "setCash", cents: Number.MAX_SAFE_INTEGER });
  for (const [model, level] of Object.entries({ changingRooms: 0, ...levels })) {
    session.dispatch({ type: "build", model: model as ModelId });
    const { id } = session.state.buildings.at(-1)!;
    for (let i = 0; i < level; i++) session.dispatch({ type: "upgrade", building: id });
  }
  return session;
}

describe("prestige", () => {
  it("ne change rien jusqu'au niveau 3, puis fait monter le prix d'entrée et attire toujours plus de monde", () => {
    const prices = [0, 3, 4, 10, 20].map((level) => attendanceOf(park({ wavePool: level }).state).entryPriceCents);
    expect(prices).toEqual([100, 100, 103, 132, 285]);
    // Les visiteurs gagnent 30 points par niveau jusqu'au niveau 3, puis 15. Les places en gagnent toujours 30.
    const base = visitorsOf("wavePool", 1);
    for (const [level, percent] of [[0, 70], [3, 160], [4, 175], [9, 250]] as const) {
      expect(visitorsOf("wavePool", level)).toBe(Math.round((base * percent) / 100));
    }
    expect(statsOf("wavePool", 9).capacity / statsOf("wavePool", 1).capacity).toBeCloseTo(3.4, 1);
  });

  it("additionne la part de chaque attraction, celle de la chute libre comptant double", () => {
    const all = Object.fromEntries(ATTRACTIONS.map((model) => [model, 4]));
    const session = park(all);
    // 174 points de prestige, plus 18 pour l'effet de la chute libre, à 15 % : l'entrée passe de 1 € à 1,29 €.
    expect(attendanceOf(session.state).entryPriceCents).toBe(129);
    session.admin({ type: "setVariable", variable: "effects", on: false });
    expect(attendanceOf(session.state).entryPriceCents).toBe(126);
  });

  it("n'est jamais réduit par un achat ou une amélioration", () => {
    const session = park({ paddlingPool: 12 });
    let before = attendanceOf(session.state).entryPriceCents;
    const check = () => {
      const { entryPriceCents } = attendanceOf(session.state);
      expect(entryPriceCents).toBeGreaterThanOrEqual(before);
      before = entryPriceCents;
    };
    for (const model of ["wavePool", "smallPool", "toilets"] as const) {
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
    session.advance(600 * TICK_MS);
    expect(session.state.today.entryIncomeCents).toBe(session.state.today.arrivals * entryPriceCents);
    const { state } = session;
    const old = { ...state, version: 12, finance: { ...state.finance, entryPriceCents: 9_900 } };
    expect(GameSession.load(JSON.stringify(old)).state.finance).not.toHaveProperty("entryPriceCents");
  });

  it("rend toujours plus rentable un parc dont toutes les attractions montent", () => {
    let before = 0;
    for (const level of [3, 10, 20, 40, 50]) {
      const { state } = park(Object.fromEntries(ATTRACTIONS.map((model) => [model, level])));
      const { expected, entryPriceCents } = attendanceOf(state);
      const gain = expected * entryPriceCents - dailyCostsOf(state);
      expect(gain).toBeGreaterThan(before);
      before = gain;
    }
  });

  it("augmente le prix du snack dans la même proportion que l'entrée", () => {
    expect(snackPriceOf(park({ wavePool: 3 }).state)).toBe(10);
    const { state } = park({ wavePool: 20 });
    expect(snackPriceOf(state)).toBe(Math.round(entryPriceOf(state) / 10));
    expect(snackPriceOf(state)).toBeGreaterThan(20);
  });
});
