import { describe, expect, it } from "vitest";
import { overallRatingOf, reputationFactorOf, reputationOf } from "../src/core/reputation.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS, type DayRecord } from "../src/core/state.ts";
import { attendanceOf } from "../src/core/systems/visitors.ts";

const day = (visitors: number | null, rating: number | null): DayRecord => ({ resultCents: 0, visitors, rating });

describe("note récente du parc", () => {
  it("n'existe pas avant la première note", () => {
    expect(reputationOf([])).toBeNull();
    expect(reputationOf([day(0, null), day(null, null)])).toBeNull();
  });

  it("moyenne les 3 derniers jours notés selon leurs visiteurs, sans compter les jours vides", () => {
    expect(reputationOf([day(500, 1), day(10, 5), day(30, 3), day(0, null), day(10, 4)])).toBeCloseTo(3.6);
  });
});

describe("note moyenne depuis l'ouverture", () => {
  const withDays = (phase: "open" | "report", departures: number, ratingSum: number) => {
    const { state } = GameSession.create(3);
    return {
      ...state,
      clock: { ...state.clock, phase },
      history: [day(30, 2), day(0, null), day(10, 4)],
      today: { ...state.today, departures, ratingSum },
    };
  };

  it("compte tous les jours selon leurs visiteurs, et les départs de la journée en cours", () => {
    expect(overallRatingOf(GameSession.create(3).state)).toBeNull();
    expect(overallRatingOf(withDays("open", 0, 0))).toBeCloseTo(2.5);
    expect(overallRatingOf(withDays("open", 10, 50))).toBeCloseTo(3);
  });

  it("ne compte pas deux fois une journée finie", () => {
    expect(overallRatingOf(withDays("report", 10, 40))).toBeCloseTo(2.5);
  });
});

describe("effet sur la fréquentation", () => {
  it("est neutre sans note et à 3,5, positif au-dessus, négatif en dessous", () => {
    expect([null, 3.5, 5, 4, 2, 1].map(reputationFactorOf)).toEqual([1, 1, 1.375, 1.125, 0.625, 0.375]);
  });

  it("s'applique dès le lendemain, et pas pendant la journée en cours", () => {
    const session = GameSession.create(3);
    for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
    expect(attendanceOf(session.state)).toMatchObject({ rating: null, reputationFactor: 1 });
    session.dispatch({ type: "startDay" });
    session.advance(1200 * TICK_MS);
    expect(attendanceOf(session.state).rating).toBeNull();
    session.admin({ type: "finishDay" });
    const { rating, reputationFactor, expected, base } = attendanceOf(session.state);
    expect(rating).toBeLessThan(3.5);
    expect(reputationFactor).toBeLessThan(1);
    expect(expected).toBe(Math.round(base * reputationFactor));
  });
});
