import { expect, it } from "vitest";
import { doorOf, GATE, groundOf, isPath, MAP, PATH_TILES, PLACES, queueSpot, route } from "../src/game/layout.ts";

it("chaque attraction et chaque service a son emplacement et sa pelouse, sans chevauchement", () => {
  const taken = new Map<string, string>();
  for (const model of PLACES) {
    const { x, y, w, d } = groundOf(model);
    expect(x >= 0 && y >= 0 && x + w <= MAP.w && y + d <= MAP.d, model).toBe(true);
    for (let i = x; i < x + w; i++) {
      for (let j = y; j < y + d; j++) {
        expect(taken.get(`${i},${j}`), `${model} en ${i},${j}`).toBeUndefined();
        taken.set(`${i},${j}`, model);
      }
    }
  }
});

it("on peut aller de l'entrée à chaque porte sans quitter les allées", () => {
  for (const model of PLACES) {
    const path = route(GATE, doorOf(model));
    expect(path.length, model).toBeGreaterThan(0);
    expect(path.every(([x, y]) => isPath(x, y)), model).toBe(true);
    expect(path.at(-1)).toEqual([doorOf(model).x, doorOf(model).y]);
  }
  for (const tile of PATH_TILES) expect(route(tile, GATE).length, `${tile.x},${tile.y}`).toBeGreaterThan(0);
});

it("les files restent sur les allées", () => {
  for (const model of PLACES) {
    for (let i = 0; i < 24; i++) {
      const [x, y] = queueSpot(model, i);
      expect(isPath(Math.floor(x), Math.floor(y)), `${model}, place ${i}`).toBe(true);
    }
  }
});
