import { expect, it } from "vitest";
import { GOALS, goalOf, goalProgressOf, pendingGoalsOf } from "../src/core/goals.ts";
import type { GameEvent } from "../src/core/events.ts";
import { FAMILY_EVERY } from "../src/core/greeting.ts";
import { hintGoal } from "../src/text/fr.ts";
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
  expect(incomeOf(today)).toBe(today.entryIncomeCents + today.snackIncomeCents + today.bonusCents);
  expect(cash() - before).toBe(resultOf(today)! + rewards);
});

it("tous les objectifs peuvent être atteints", () => {
  const { session } = start();
  session.admin({ type: "setCash", cents: 100_000_000 });
  const models = ["changingRooms", "toilets", "snackBar", "deckchairs", "paddlingPool", "smallPool", "largePool", "sportsPool", "straightSlide", "wavePool"] as const;
  models.forEach((model, i) => {
    session.dispatch({ type: "build", model });
    for (let level = 0; level < 4; level++) session.dispatch({ type: "upgrade", building: i + 1 });
  });
  for (const job of JOBS) for (let i = 0; i < 6; i++) session.dispatch({ type: "hire", job });
  for (let day = 0; day < 8 && pendingGoalsOf(session.state).length > 0; day++) {
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
  }
  // Les premiers gestes : chacun est payé aussitôt.
  session.dispatch({ type: "setSpeed", speed: 2 });
  session.dispatch({ type: "launchAnimation", kind: "advertising" });
  for (let i = 0; i < 10; i++) session.dispatch({ type: "greet" });
  session.dispatch({ type: "startTraining", stat: "care", kind: "course" });
  if (!session.state.tips.offered) session.admin({ type: "offerTip" });
  session.dispatch({ type: "catchTip" });
  session.dispatch({ type: "startDay" });
  session.admin({ type: "soil", building: 1 });
  session.dispatch({ type: "help", building: 1 });
  session.admin({ type: "addBuffDays", days: 20 });
  session.dispatch({ type: "setSpeed", speed: 1 });
  expect(pendingGoalsOf(session.state)).toEqual([]);
  expect([...session.state.goals].sort()).toEqual([...GOALS].sort());
});

it("les premiers gestes ne sont pas donnés d'avance", () => {
  const { session, reached } = start();
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  expect(reached).toEqual(["rooms", "firstAttraction"]);
  session.dispatch({ type: "startDay" });
  expect(reached.at(-1)).toBe("open");
  for (let i = 0; i < 9; i++) session.dispatch({ type: "greet" });
  expect(reached.at(-1)).toBe("open");
  session.dispatch({ type: "greet" });
  expect(reached.at(-1)).toBe("greet10");
  session.admin({ type: "finishDay" });
  expect(reached).toContain("firstDay");
  expect(reached.some((id) => ["speed", "animation", "help", "training", "buff"].includes(id))).toBe(false);
});

it("l'accueil demandé reste sous une famille, et chaque objectif dit où aller", () => {
  for (const id of GOALS) {
    const goal = goalOf(id);
    if (goal.kind === "greet") expect(goal.count).toBeLessThan(FAMILY_EVERY);
    expect(hintGoal(id).length).toBeLessThanOrEqual(35);
  }
});
