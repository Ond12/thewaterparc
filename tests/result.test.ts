import { expect, it } from "vitest";
import type { DayReport } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";
import { incomeOf, resultOf } from "../src/core/stats.ts";

function openPark() {
  const session = GameSession.create(3);
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  session.dispatch({ type: "startDay" });
  return session;
}

it("n'est connu qu'à la fermeture, et vaut ce que la journée a changé dans la caisse", () => {
  const session = openPark();
  const before = session.state.finance.cashCents;
  session.advance(60_000);
  expect(resultOf(session.state.today)).toBeNull();
  session.admin({ type: "finishDay" });
  expect(resultOf(session.state.today)).toBe(session.state.finance.cashCents - before);
});

it("vaut 0 sans aucune recette : les coûts ne sont pas payés", () => {
  const session = openPark();
  session.dispatch({ type: "sell", building: 2 });
  session.admin({ type: "finishDay" });
  expect(incomeOf(session.state.today)).toBe(0);
  expect(resultOf(session.state.today)).toBe(0);
});

it("garde au moins 20 % des recettes quand les coûts sont trop élevés", () => {
  const session = GameSession.create(3, "expert");
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  for (let i = 0; i < 30; i++) session.dispatch({ type: "build", model: "toilets" });
  session.admin({ type: "setCash", cents: 0 });
  const reports: DayReport[] = [];
  session.on((event) => event.type === "dayEnded" && reports.push(event.report));
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  const [report] = reports;
  expect(report!.fullCostCents).toBeGreaterThan(report!.incomeCents);
  expect(report!.dailyCostCents).toBe(Math.floor(report!.incomeCents * 0.8));
  expect(session.state.finance.cashCents).toBe(report!.incomeCents - report!.dailyCostCents);
  expect(session.state.finance.cashCents).toBeGreaterThan(0);
});

it("ne bouge plus le soir, même après un achat ou un changement de difficulté", () => {
  const session = openPark();
  session.admin({ type: "finishDay" });
  const result = resultOf(session.state.today);
  session.dispatch({ type: "build", model: "straightSlide" });
  session.admin({ type: "setDifficulty", difficulty: "expert" });
  expect(resultOf(session.state.today)).toBe(result);
  expect(resultOf(GameSession.load(session.save()).state.today)).toBe(result);
  session.dispatch({ type: "startDay" });
  expect(resultOf(session.state.today)).toBeNull();
});

it("reste inconnu pour un soir venu d'une partie de la version 6", () => {
  const session = openPark();
  session.admin({ type: "finishDay" });
  const { dailyCostCents: _, ...today } = session.state.today;
  const { state } = GameSession.load(JSON.stringify({ ...session.state, version: 6, today }));
  expect(resultOf(state.today)).toBeNull();
  expect(state.today.arrivals).toBe(today.arrivals);
});
