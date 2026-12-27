import { expect, it } from "vitest";
import { GOALS, goalOf, goalProgressOf, pendingGoalsOf } from "../src/core/goals.ts";
import type { GameEvent } from "../src/core/events.ts";
import { withoutUpkeep } from "./helpers.ts";
import { JOBS } from "../src/core/staff.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS } from "../src/core/state.ts";
import { incomeOf, resultOf } from "../src/core/stats.ts";

function start() {
  const session = GameSession.create(1);
  const reached: string[] = [];
  session.on((event: GameEvent) => {
    if (event.type === "goalReached") reached.push(event.goal);
  });
  return { session, reached, cash: () => session.state.finance.cashCents };
}

it("un objectif est payé dès qu'il est rempli, et une seule fois", () => {
  const { session, reached, cash } = start();
  session.dispatch({ type: "build", model: "changingRooms" });
  expect(reached).toEqual(["rooms"]);
  expect(cash()).toBe(30_000 - 5_400 + goalOf("rooms").rewardCents);
  session.dispatch({ type: "sell", building: 1 });
  session.dispatch({ type: "build", model: "changingRooms" });
  expect(reached).toEqual(["rooms"]);
});

it("un achat refusé ne remplit aucun objectif", () => {
  const { session, reached } = start();
  session.admin({ type: "setCash", cents: 0 });
  session.dispatch({ type: "build", model: "changingRooms" });
  expect(reached).toEqual([]);
});

it("les visiteurs comptent depuis le début de la partie, sans compter deux fois le jour terminé", () => {
  const { session, reached } = start();
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  let total = 0;
  for (let day = 0; day < 3; day++) {
    session.dispatch({ type: "startDay" });
    session.advance(900 * TICK_MS);
    expect(goalProgressOf(session.state, "visitors100").value).toBe(total + session.state.today.arrivals);
    session.admin({ type: "finishDay" });
    total += session.state.today.arrivals;
    expect(goalProgressOf(session.state, "visitors100").value).toBe(total);
  }
  expect(reached).toContain("visitors10");
});

it("la récompense reste en dehors des recettes et du gain du jour", () => {
  const { session, cash } = start();
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  withoutUpkeep(session);
  const before = cash();
  const paidBefore = session.state.goals.length;
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  const rewards = session.state.goals.slice(paidBefore).reduce((sum, id) => sum + goalOf(id).rewardCents, 0);
  const { today } = session.state;
  expect(rewards).toBeGreaterThan(0);
  expect(incomeOf(today)).toBe(today.entryIncomeCents + today.snackIncomeCents);
  expect(cash() - before).toBe(resultOf(today)! + rewards);
});

it("tous les objectifs peuvent être atteints", () => {
  const { session } = start();
  session.admin({ type: "setCash", cents: 100_000_000 });
  const models = ["changingRooms", "toilets", "toilets", "snackBar", "snackBar", "deckchairs", "paddlingPool", "smallPool", "largePool", "sportsPool", "straightSlide", "wavePool"] as const;
  models.forEach((model, i) => {
    session.dispatch({ type: "build", model });
    for (let level = 0; level < 3; level++) session.dispatch({ type: "upgrade", building: i + 1 });
  });
  for (const job of JOBS) for (let i = 0; i < 6; i++) session.dispatch({ type: "hire", job });
  for (let day = 0; day < 8 && pendingGoalsOf(session.state).length > 0; day++) {
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
  }
  expect(pendingGoalsOf(session.state)).toEqual([]);
  expect([...session.state.goals].sort()).toEqual([...GOALS].sort());
});
