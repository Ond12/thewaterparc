import { expect, test } from "vitest";
import maintenance from "../src/catalog/maintenance.json" with { type: "json" };
import { capacityOf } from "../src/core/catalog.ts";
import { GameSession } from "../src/core/session.ts";
import type { GameState } from "../src/core/state.ts";
import { occupancyOf } from "../src/core/stats.ts";
import { helpNeededBy } from "../src/core/systems/maintenance.ts";
import { Calm } from "../src/game/calm.ts";
import { startWithoutGoals } from "./helpers.ts";

/** Un parc très fréquenté, avec des agents d'entretien, joué image par image. */
function play(days: number, look: (state: GameSession["state"], calm: Calm) => void): void {
  const state = structuredClone(startWithoutGoals(4).state) as GameState;
  state.finance.cashCents = 1e9;
  const session = GameSession.load(JSON.stringify(state));
  for (const model of ["changingRooms", "paddlingPool", "smallPool"] as const) session.dispatch({ type: "build", model });
  for (let i = 0; i < 2; i++) session.dispatch({ type: "hire", job: "cleaner" });
  const calm = new Calm();
  for (let day = 0; day < days; day++) {
    session.dispatch({ type: "startDay" });
    while (session.state.clock.phase === "open") {
      session.advance(1000 / 60);
      calm.update(session.state);
      look(session.state, calm);
    }
  }
}
const counter = () => {
  let [last, changes]: [string | null, number] = [null, 0];
  return { see: (value: string) => void ((changes += last !== null && value !== last ? 1 : 0), (last = value)), count: () => changes };
};

test("les nombres de la fiche restent lisibles alors que la file change sans arrêt", () => {
  const [real, shown] = [counter(), counter()];
  play(6, (state, calm) => {
    const pool = state.buildings[1]!;
    const { using = 0, queue = [] } = occupancyOf(state).get(pool.id) ?? {};
    real.see(`${using} ${queue.length}`);
    shown.see(JSON.stringify(calm.crowdOf(pool, capacityOf(pool.model, pool.level))));
  });
  expect(real.count()).toBeGreaterThan(60);
  expect(shown.count()).toBeLessThan(12);
});

test("« Nettoyer » ne clignote pas quand les agents tiennent un lieu propre", () => {
  const button = counter();
  play(6, (state) => button.see(String(helpNeededBy(state.buildings[1]!))));
  expect(maintenance.helpBelow).toBeGreaterThan(maintenance.cleanBelow);
  expect(button.count()).toBeLessThanOrEqual(2);
});
