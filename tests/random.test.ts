import { expect, it } from "vitest";
import { nextRandom } from "../src/core/lib/random.ts";

const draw = (holder: { rng: number }, count: number) => Array.from({ length: count }, () => nextRandom(holder));

it("redonne la même suite pour la même graine, et une autre pour une autre graine", () => {
  expect(draw({ rng: 5 }, 20)).toEqual(draw({ rng: 5 }, 20));
  expect(draw({ rng: 5 }, 20)).not.toEqual(draw({ rng: 6 }, 20));
});

it("reprend la suite depuis une position sauvegardée", () => {
  const holder = { rng: 5 };
  draw(holder, 10);
  const saved = { rng: holder.rng };
  expect(draw(saved, 10)).toEqual(draw(holder, 10));
});

it("reste entre 0 et 1, bien réparti", () => {
  const values = draw({ rng: 1 }, 10_000);
  expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...values)).toBeLessThan(1);
  expect(values.reduce((a, b) => a + b) / values.length).toBeCloseTo(0.5, 1);
});
