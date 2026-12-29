import { expect, it } from "vitest";
import { cursorAt, isHit, zoneAt } from "../src/game/gesture.ts";

it("le curseur va d'un bord à l'autre, puis revient", () => {
  expect([0, 1_300, 2_600].map((ms) => cursorAt(0, ms))).toEqual([0, 1, 0]);
  expect(cursorAt(0, 650)).toBeCloseTo(0.5);
});

it("la zone reste loin des bords, et chaque essai peut être réussi", () => {
  for (const round of [0, 1, 2]) {
    for (const draw of [0, 0.5, 1]) {
      const zone = zoneAt(round, draw);
      expect(zone).toBeGreaterThan(0.1);
      expect(isHit(round, zone, zone - 0.01)).toBe(false);
      expect(isHit(round, zone, zone + 0.08)).toBe(true);
      expect(isHit(round, zone, 0.9)).toBe(false);
    }
  }
});
