import { expect, it } from "vitest";
import { forecastOf } from "../src/core/forecast.ts";
import { nextPurchaseOf } from "../src/core/next.ts";
import { startWithoutGoals } from "./helpers.ts";

it("commence par les vestiaires, obligatoires pour ouvrir", () => {
  const session = startWithoutGoals(1);
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "changingRooms", building: null, missingCents: 0, days: 0 });
  session.admin({ type: "setCash", cents: 0 });
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "changingRooms", missingCents: 16_200, days: null, affordable: 0 });
});

it("vise ensuite l'achat le moins cher encore hors de portée, avec le temps restant", () => {
  const session = startWithoutGoals(1);
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  session.admin({ type: "setCash", cents: 42_000 });
  const next = nextPurchaseOf(session.state)!;
  expect(next).toMatchObject({ model: "largePool", building: null, level: 0, priceCents: 55_800, missingCents: 13_800 });
  expect(next.days).toBeCloseTo(13_800 / forecastOf(session.state).gainCents);
  // Petit bassin, trois services et deux améliorations.
  expect(next.affordable).toBe(6);
  session.admin({ type: "setCash", cents: 0 });
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "deckchairs", affordable: 0 });
});

it("propose une amélioration quand elle est plus proche, et le plus cher quand tout est possible", () => {
  const session = startWithoutGoals(1);
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  session.admin({ type: "setCash", cents: 18_000 });
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "paddlingPool", building: 2, level: 1, priceCents: 21_600 });
  session.admin({ type: "setCash", cents: 100_000_000 });
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "wavePool", missingCents: 0, days: 0 });
});
