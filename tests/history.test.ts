import { describe, expect, it } from "vitest";
import { lastPeriods, outlookOf, recordOf } from "../src/core/history.ts";
import { GameSession } from "../src/core/session.ts";
import type { DayRecord } from "../src/core/state.ts";

const only = (resultCents: number | null): DayRecord => ({ resultCents, visitors: null, rating: null });

/** Les parties d'avant la version 15 comptaient des montants 20 fois plus grands. */
const smaller = (day: DayRecord): DayRecord => ({ ...day, resultCents: Math.round(day.resultCents! / 20) });

function played(days: number) {
  const session = GameSession.create(3);
  for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
  const results: DayRecord[] = [];
  for (let i = 0; i < days; i++) {
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
    results.push(recordOf(session.state.today));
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
    expect(load()).toEqual([only(null), only(null), smaller(results[2]!), smaller(results[3]!)]);
    session.dispatch({ type: "startDay" });
    expect(load()).toEqual([only(null), only(null), only(null), smaller(results[3]!)]);
  });

  it("garde tous les gains d'une partie de la version 9, avec visiteurs et note des deux derniers jours", () => {
    const { session, results } = played(4);
    const history = results.map(({ resultCents }) => resultCents);
    const { state } = GameSession.load(JSON.stringify({ ...session.state, version: 9, history }));
    const [first, second, third, last] = results.map(smaller);
    expect(state.history).toEqual([only(first!.resultCents), only(second!.resultCents), third, last]);
  });

  it("refuse un historique abîmé", () => {
    const { state } = played(2).session;
    const wrong = [[only(1)], [only(1), only(2), only(3)], [1, 2], [only(1), only(0.5)], [only(1), { ...only(1), rating: 6 }]];
    for (const history of [undefined, ...wrong]) {
      expect(() => GameSession.load(JSON.stringify({ ...state, history }))).toThrow();
    }
    const { history: _, ...old } = state;
    const clock = { ...state.clock, day: Number.MAX_SAFE_INTEGER };
    expect(() => GameSession.load(JSON.stringify({ ...old, clock, version: 7 }))).toThrow();
  });
});

describe("périodes", () => {
  const history = Array.from({ length: 65 }, (_, i) => only(i < 31 ? null : 100));
  const unknown = { visitorsPerDay: null, rating: null };

  it("un mois dure 30 jours, le dernier peut être entamé, un jour inconnu n'est pas compté", () => {
    expect(lastPeriods(history, "month", 12)).toEqual([
      { ...unknown, number: 1, firstDay: 1, lastDay: 30, knownDays: 0, resultCents: null },
      { ...unknown, number: 2, firstDay: 31, lastDay: 60, knownDays: 29, resultCents: 2_900 },
      { ...unknown, number: 3, firstDay: 61, lastDay: 90, knownDays: 5, resultCents: 500 },
    ]);
  });

  it("ne garde que les dernières périodes", () => {
    expect(lastPeriods(history, "day", 30).map(({ number }) => number)).toEqual(Array.from({ length: 30 }, (_, i) => 36 + i));
  });

  it("une année dure 360 jours", () => {
    const years = lastPeriods(Array<DayRecord>(361).fill(only(-1)), "year", 10);
    expect(years.map(({ resultCents }) => resultCents)).toEqual([-360, -1]);
  });

  it("moyenne les visiteurs par jour, et la note selon le nombre de visiteurs", () => {
    const days: DayRecord[] = [
      { resultCents: 0, visitors: 30, rating: 5 },
      { resultCents: 0, visitors: 90, rating: 3 },
      { resultCents: 0, visitors: 0, rating: null },
      only(0),
    ];
    expect(lastPeriods(days, "month", 12)[0]).toMatchObject({ visitorsPerDay: 40, rating: 3.5 });
    expect(lastPeriods(days, "day", 30)[2]).toMatchObject({ visitorsPerDay: 0, rating: null });
  });

  it("est vide avant la fin du premier jour", () => {
    expect(lastPeriods([], "day", 30)).toEqual([]);
  });
});

describe("bilan à long terme", () => {
  it("donne le total de la partie et la moyenne des 30 derniers jours", () => {
    const history = [...Array<DayRecord>(20).fill(only(1_000)), ...Array<DayRecord>(30).fill(only(-100))];
    expect(outlookOf(history)).toEqual({ totalCents: 17_000, days: 50, recentAverageCents: -100, recentDays: 30 });
  });

  it("ignore les jours inconnus, et ne dit rien sans aucun jour connu", () => {
    expect(outlookOf([null, 300, 100].map(only))).toEqual({ totalCents: 400, days: 2, recentAverageCents: 200, recentDays: 2 });
    expect(outlookOf([only(null)])).toBeNull();
    expect(outlookOf([])).toBeNull();
  });
});
