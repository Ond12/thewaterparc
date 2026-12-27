import { expect, it } from "vitest";
import { withoutUpkeep } from "./helpers.ts";
import { GameSession } from "../src/core/session.ts";
import { overallRatingOf } from "../src/core/reputation.ts";
import { incomeOf } from "../src/core/stats.ts";
import { entryPriceOf, expectedVisitors } from "../src/core/systems/visitors.ts";
import { trendsOf } from "../src/core/trends.ts";

function playedDay() {
  const session = withoutUpkeep(GameSession.create(3));
  session.admin({ type: "setCash", cents: 300_000 });
  for (const model of ["changingRooms", "paddlingPool", "straightSlide"] as const) session.dispatch({ type: "build", model });
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  return session;
}

it("ne compare rien le premier jour", () => {
  const session = GameSession.create(3);
  expect(trendsOf(session.state)).toEqual({ visitors: null, rating: null, income: null });
  expect(trendsOf(playedDay().state)).toEqual({ visitors: null, rating: null, income: null });
});

it("compare le jour à la veille, et la note moyenne du parc à celle de la veille au soir", () => {
  const session = playedDay();
  const first = session.state.today;
  session.dispatch({ type: "startDay" });
  expect(session.state.yesterday).toEqual(first);
  expect(trendsOf(session.state).visitors).toEqual({ today: 24, yesterday: first.arrivals });
  const before = overallRatingOf(session.state)!;
  expect(trendsOf(session.state).rating).toEqual({ today: before, yesterday: before });
  session.admin({ type: "finishDay" });
  const { today } = session.state;
  expect(trendsOf(session.state)).toEqual({
    visitors: { today: today.arrivals, yesterday: first.arrivals },
    rating: { today: overallRatingOf(session.state), yesterday: before },
    income: { today: today.entryIncomeCents, yesterday: first.entryIncomeCents },
  });
});

it("prévoit tout de suite une baisse quand une attraction est vendue", () => {
  const session = playedDay();
  session.dispatch({ type: "startDay" });
  session.dispatch({ type: "sell", building: 3 });
  const { visitors } = trendsOf(session.state);
  expect(visitors!.today).toBeLessThan(visitors!.yesterday);
});

it("la veille est sauvegardée, vérifiée, et absente d'une partie de la version 5", () => {
  const session = playedDay();
  session.dispatch({ type: "startDay" });
  expect(GameSession.load(session.save()).state.yesterday).toEqual(session.state.yesterday);
  const { yesterday, ...old } = session.state;
  expect(GameSession.load(JSON.stringify({ ...old, version: 5 })).state.yesterday).toBeNull();
  expect(() => GameSession.load(JSON.stringify({ ...old, yesterday: { ...yesterday, arrivals: -1 } }))).toThrow();
});

it("prévoit les recettes du soir, entrées et snack compris", () => {
  const session = playedDay();
  session.dispatch({ type: "build", model: "snackBar" });
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  const { snackIncomeCents } = session.state.today;
  expect(snackIncomeCents).toBeGreaterThan(0);
  session.dispatch({ type: "startDay" });
  const entries = expectedVisitors(session.state) * entryPriceOf(session.state);
  const forecast = trendsOf(session.state).income!;
  expect(forecast.today).toBeGreaterThan(entries);
  expect(forecast.today).toBeLessThan(entries + 2 * snackIncomeCents);
  session.admin({ type: "finishDay" });
  expect(trendsOf(session.state).income!.today).toBe(incomeOf(session.state.today));
});
