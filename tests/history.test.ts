import { describe, expect, it } from "vitest";
import { lastPeriods, outlookOf } from "../src/core/history.ts";
import { GameSession } from "../src/core/session.ts";
import { resultOf } from "../src/core/stats.ts";

function played(days: number) {
  const session = GameSession.create(3);
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  const results: (number | null)[] = [];
  for (let i = 0; i < days; i++) {
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
    results.push(resultOf(session.state.today));
  }
  return { session, results };
}

describe("historique dans la partie", () => {
  it("garde le résultat de chaque jour terminé, et rien pour le jour en cours", () => {
    const { session, results } = played(3);
    expect(session.state.history).toEqual(results);
    session.dispatch({ type: "startDay" });
    expect(session.state.history).toHaveLength(3);
    expect(GameSession.load(session.save()).state.history).toEqual(results);
  });

  it("récupère les deux derniers jours d'une partie de la version 7, les autres restent inconnus", () => {
    const { session, results } = played(4);
    const load = () => {
      const { history: _, ...old } = session.state;
      return GameSession.load(JSON.stringify({ ...old, version: 7 })).state.history;
    };
    expect(load()).toEqual([null, null, results[2], results[3]]);
    session.dispatch({ type: "startDay" });
    expect(load()).toEqual([null, null, null, results[3]]);
  });

  it("refuse un historique abîmé", () => {
    const { state } = played(2).session;
    for (const history of [undefined, [1], [1, 2, 3], [1, "2"], [1, 0.5]]) {
      expect(() => GameSession.load(JSON.stringify({ ...state, history }))).toThrow();
    }
    const { history: _, ...old } = state;
    const clock = { ...state.clock, day: Number.MAX_SAFE_INTEGER };
    expect(() => GameSession.load(JSON.stringify({ ...old, clock, version: 7 }))).toThrow();
  });
});

describe("périodes", () => {
  const history = Array.from({ length: 65 }, (_, i) => (i < 31 ? null : 100));

  it("un mois dure 30 jours, le dernier peut être entamé, un jour inconnu n'est pas compté", () => {
    expect(lastPeriods(history, "month", 12)).toEqual([
      { number: 1, firstDay: 1, lastDay: 30, knownDays: 0, resultCents: null },
      { number: 2, firstDay: 31, lastDay: 60, knownDays: 29, resultCents: 2_900 },
      { number: 3, firstDay: 61, lastDay: 90, knownDays: 5, resultCents: 500 },
    ]);
  });

  it("ne garde que les dernières périodes", () => {
    expect(lastPeriods(history, "day", 30).map(({ number }) => number)).toEqual(Array.from({ length: 30 }, (_, i) => 36 + i));
  });

  it("une année dure 360 jours", () => {
    const years = lastPeriods(Array<number>(361).fill(-1), "year", 10);
    expect(years.map(({ resultCents }) => resultCents)).toEqual([-360, -1]);
  });

  it("est vide avant la fin du premier jour", () => {
    expect(lastPeriods([], "day", 30)).toEqual([]);
  });
});

describe("bilan à long terme", () => {
  it("donne le total de la partie et la moyenne des 30 derniers jours", () => {
    const history = [...Array<number>(20).fill(1_000), ...Array<number>(30).fill(-100)];
    expect(outlookOf(history)).toEqual({ totalCents: 17_000, days: 50, recentAverageCents: -100, recentDays: 30 });
  });

  it("ignore les jours inconnus, et ne dit rien sans aucun jour connu", () => {
    expect(outlookOf([null, 300, 100])).toEqual({ totalCents: 400, days: 2, recentAverageCents: 200, recentDays: 2 });
    expect(outlookOf([null])).toBeNull();
    expect(outlookOf([])).toBeNull();
  });
});
