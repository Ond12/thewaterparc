import { describe, expect, it } from "vitest";
import { TestConsole } from "../src/cli/console.ts";
import type { ModelId } from "../src/core/catalog.ts";
import { DIFFICULTIES, type Difficulty } from "../src/core/difficulty.ts";
import { GameSession } from "../src/core/session.ts";
import { dailyCostsOf } from "../src/core/systems/finance.ts";
import { expectedVisitors } from "../src/core/systems/visitors.ts";

function park(difficulty?: Difficulty) {
  const session = GameSession.create(3, difficulty);
  const models: ModelId[] = ["changingRooms", "straightSlide", "paddlingPool", "toilets", "snackBar", "deckchairs"];
  for (const model of models) session.dispatch({ type: "build", model });
  return session;
}

function dayResult(difficulty: Difficulty): number {
  const session = park(difficulty);
  const before = session.state.finance.cashCents;
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  return session.state.finance.cashCents - before;
}

describe("difficulté", () => {
  it("vaut « normal » par défaut", () => {
    expect(GameSession.create(1).state.difficulty).toBe("normal");
  });

  it("réduit le résultat du jour à chaque niveau", () => {
    const results = DIFFICULTIES.map(dayResult);
    expect(results).toEqual([...results].sort((a, b) => b - a));
    expect(new Set(results).size).toBe(DIFFICULTIES.length);
  });

  it("change visiteurs attendus et coûts, et fait payer le coût affiché", () => {
    const session = park("easy");
    expect([expectedVisitors(session.state), dailyCostsOf(session.state)]).toEqual([84, 31_680]);
    expect(session.admin({ type: "setDifficulty", difficulty: "hard" })).toEqual({ ok: true });
    expect([expectedVisitors(session.state), dailyCostsOf(session.state)]).toEqual([50, 63_360]);
    const before = session.state.finance.cashCents;
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
    const { entryIncomeCents, snackIncomeCents } = session.state.today;
    expect(before + entryIncomeCents + snackIncomeCents - session.state.finance.cashCents).toBe(63_360);
  });

  it("fait monter les besoins plus vite", () => {
    const hunger = (difficulty: Difficulty) => {
      const session = park("easy");
      session.dispatch({ type: "startDay" });
      session.advance(20_000);
      const before = session.state.visitors.map(({ needs }) => needs.hunger);
      session.admin({ type: "setDifficulty", difficulty });
      session.advance(100);
      return session.state.visitors[0]!.needs.hunger - before[0]!;
    };
    expect(hunger("easy")).toBeCloseTo(0.12);
    expect(hunger("expert")).toBeCloseTo(0.156);
  });

  it("refuse un niveau inconnu, y compris dans une sauvegarde", () => {
    const session = park();
    const difficulty = "toString" as Difficulty;
    expect(session.admin({ type: "setDifficulty", difficulty })).toEqual({ ok: false, reason: "unknownDifficulty" });
    expect(() => GameSession.load(JSON.stringify({ ...session.state, difficulty }))).toThrow();
  });

  it("est gardée par la sauvegarde ; une partie de la version 4 passe en « normal »", () => {
    const session = park("expert");
    expect(GameSession.load(session.save()).state.difficulty).toBe("expert");
    const { difficulty: _, ...old } = session.state;
    expect(GameSession.load(JSON.stringify({ ...old, version: 4 })).state.difficulty).toBe("normal");
  });

  it("se règle dans la console et reste la même dans une nouvelle partie", () => {
    const game = new TestConsole({ read: () => "", write: () => {} });
    expect(game.run("difficulte Expert")).toContain("Expert");
    expect(game.run("difficulte tres difficile")).toContain("Très difficile");
    expect(game.run("difficulte expert")).toContain("Expert");
    expect(game.run("nouveau 2")).toContain("Expert");
    expect(game.run("difficulte impossible")).toContain("Difficulté inconnue");
  });
});
