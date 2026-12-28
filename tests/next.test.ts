import { expect, it } from "vitest";
import { forecastOf } from "../src/core/forecast.ts";
import { nextPurchaseOf } from "../src/core/next.ts";
import type { GameSession } from "../src/core/session.ts";
import type { ModelId } from "../src/core/catalog.ts";
import { startWithoutGoals, withoutUpkeep } from "./helpers.ts";

function rich(...models: ModelId[]) {
  const session = withoutUpkeep(startWithoutGoals(1));
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of models) session.dispatch({ type: "build", model });
  return session;
}

function playDay(session: GameSession) {
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
}

const SERVICES = ["changingRooms", "deckchairs", "toilets", "snackBar"] as const;

it("commence par les vestiaires, obligatoires pour ouvrir", () => {
  const session = startWithoutGoals(1);
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "changingRooms", building: null, missingCents: 0, days: 0 });
  session.admin({ type: "setCash", cents: 0 });
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "changingRooms", missingCents: 5_400, days: null, affordable: 0 });
});

it("conseille ensuite une attraction, puis chaque service manquant", () => {
  const session = rich("changingRooms");
  for (const model of ["smallPool", "deckchairs", "toilets", "snackBar"] as const) {
    expect(nextPurchaseOf(session.state)).toMatchObject({ model, building: null });
    session.dispatch({ type: "build", model });
  }
});

it("vise enfin l'attraction ou l'amélioration d'attraction la moins chère, avec le temps restant", () => {
  const pools = rich(...SERVICES, "paddlingPool", "smallPool");
  expect(nextPurchaseOf(pools.state)).toMatchObject({ model: "paddlingPool", building: 5, level: 1, missingCents: 0, days: 0 });
  const session = rich(...SERVICES, "paddlingPool");
  for (let level = 1; level <= 5; level++) session.dispatch({ type: "upgrade", building: 5 });
  session.admin({ type: "setCash", cents: 10_000 });
  const next = nextPurchaseOf(session.state)!;
  // Les améliorations de services, moins chères, n'attirent personne.
  expect(next).toMatchObject({ model: "smallPool", building: null, level: 0, priceCents: 20_400, missingCents: 10_400, affordable: 2 });
  expect(next.days).toBeCloseTo(10_400 / forecastOf(session.state).gainCents);
});

it("conseille d'agrandir un service débordé, puis attend les chiffres du jour suivant", () => {
  const session = rich(...SERVICES, "paddlingPool", "smallPool", "largePool", "sportsPool", "straightSlide", "wavePool");
  playDay(session);
  const next = nextPurchaseOf(session.state)!;
  expect(next).toMatchObject({ model: "snackBar", building: 4, level: 1 });
  session.dispatch({ type: "upgrade", building: 4 });
  expect(nextPurchaseOf(session.state)!.model).not.toBe("snackBar");
});

it("conseille encore d'agrandir un service débordé après le niveau 3", () => {
  const session = rich(...SERVICES, "paddlingPool", "smallPool", "largePool", "sportsPool", "straightSlide", "lazyRiver", "tubeSlide", "wavePool");
  for (let level = 1; level <= 3; level++) {
    for (const { id } of [...session.state.buildings]) session.dispatch({ type: "upgrade", building: id });
  }
  playDay(session);
  expect(nextPurchaseOf(session.state)).toMatchObject({ model: "snackBar", building: 4, level: 4 });
  session.dispatch({ type: "upgrade", building: 4 });
  expect(nextPurchaseOf(session.state)!.model).not.toBe("snackBar");
});
