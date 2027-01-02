import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS, type GameState } from "../src/core/state.ts";
import { attendanceOf } from "../src/core/systems/visitors.ts";
import { gestureBonusOf, GESTURE_TRIES, levelOfPoints, MAX_STAT_POINTS, pointsForLevel, statEffectOf, STATS, statLevelOf, TRAINING_KINDS, trainingOf, type StatId } from "../src/core/training.ts";
import { describeEvent, listTraining, viewStat } from "../src/text/fr.ts";
import { startWithoutGoals } from "./helpers.ts";

const HOUR = 3_600_000;

function park(points: Partial<Record<StatId, number>> = {}, staffed = true) {
  const base = startWithoutGoals(3);
  base.admin({ type: "setCash", cents: 10_000_000 });
  for (const model of ["changingRooms", "largePool"] as const) base.dispatch({ type: "build", model });
  if (staffed) for (const job of ["lifeguard", "cleaner", "technician"] as const) base.dispatch({ type: "hire", job });
  const state = JSON.parse(base.save()) as GameState;
  Object.assign(state.training.points, points);
  const session = GameSession.load(JSON.stringify(state));
  const events: GameEvent[] = [];
  session.on((event) => events.push(event));
  return { session, events };
}
const max = (stat: StatId) => park({ [stat]: MAX_STAT_POINTS }).session;

describe("règles", () => {
  it("aucune formation ne dure moins de 5 heures", () => {
    for (const kind of TRAINING_KINDS) expect(trainingOf(kind).hours).toBeGreaterThanOrEqual(5);
  });

  it("chaque niveau demande 40 points de plus que le précédent", () => {
    expect([1, 2, 3, 10, 20].map(pointsForLevel)).toEqual([40, 120, 240, 2200, 8400]);
    expect([0, 39, 40, 119, 120, 99_999].map(levelOfPoints)).toEqual([0, 0, 1, 1, 2, 20]);
  });

  it("le geste rapporte selon les essais réussis", () => {
    expect([0, 1, 2, GESTURE_TRIES].map((hits) => gestureBonusOf("course", hits))).toEqual([0, 8, 17, 25]);
  });
});

describe("une formation", () => {
  it("part, revient, attend le geste, puis laisse le chef se reposer aussi longtemps", () => {
    const { session, events } = park();
    const { training } = session.state;
    expect(session.dispatch({ type: "startTraining", stat: "repair", kind: "course" })).toEqual({ ok: true });
    expect(session.dispatch({ type: "startTraining", stat: "care", kind: "course" })).toEqual({ ok: false, reason: "trainingRunning" });
    session.passTime(5 * HOUR - 1);
    expect(training.running?.leftMs).toBe(1);
    session.passTime(1);
    expect(training).toMatchObject({ running: null, returned: { stat: "repair", kind: "course" }, points: { repair: 100 }, restMs: { technician: 5 * HOUR } });
    expect(session.dispatch({ type: "startTraining", stat: "care", kind: "course" })).toEqual({ ok: false, reason: "bonusWaiting" });
    expect(session.dispatch({ type: "finishGesture", hits: 4 })).toEqual({ ok: false, reason: "invalidHits" });
    expect(session.dispatch({ type: "finishGesture", hits: 3 })).toEqual({ ok: true });
    expect(session.dispatch({ type: "finishGesture", hits: 3 })).toEqual({ ok: false, reason: "noGesture" });
    expect(training.points.repair).toBe(125);
    expect(session.dispatch({ type: "startTraining", stat: "prevention", kind: "course" })).toEqual({ ok: false, reason: "chiefResting" });
    session.passTime(5 * HOUR);
    expect(session.dispatch({ type: "startTraining", stat: "prevention", kind: "course" })).toEqual({ ok: true });
    // La première perle mûrit pendant ce temps : elle ne compte pas ici.
    expect(events.map(({ type }) => type).filter((type) => type !== "pearlRipe")).toEqual(["trainingStarted", "trainingEnded", "statRaised", "gestureDone", "statRaised", "trainingStarted"]);
  });

  it("se termine pendant une absence, et le repos compte depuis l'heure du retour", () => {
    const { session } = park();
    session.dispatch({ type: "startTraining", stat: "speed", kind: "course" });
    session.passTime(7 * HOUR);
    expect(session.state.training.restMs.cleaner).toBe(3 * HOUR);
    session.passTime(100 * HOUR);
    expect(session.state.training.restMs.cleaner).toBe(0);
  });

  it("n'avance ni avec la vitesse du parc ni quand la variable est coupée", () => {
    const { session } = park();
    session.dispatch({ type: "startTraining", stat: "speed", kind: "course" });
    session.dispatch({ type: "startDay" });
    session.advance(1000);
    session.admin({ type: "setVariable", variable: "training", on: false });
    session.passTime(HOUR);
    expect(session.state.training.running?.leftMs).toBe(5 * HOUR);
    expect(session.dispatch({ type: "startTraining", stat: "speed", kind: "course" })).toEqual({ ok: false, reason: "variableOff" });
  });

  it("demande un employé du métier et une stat à améliorer", () => {
    expect(park({}, false).session.dispatch({ type: "startTraining", stat: "speed", kind: "course" })).toEqual({ ok: false, reason: "noChief" });
    expect(max("speed").dispatch({ type: "startTraining", stat: "speed", kind: "course" })).toEqual({ ok: false, reason: "maxStat" });
    expect(park().session.dispatch({ type: "startTraining", stat: "force" as StatId, kind: "course" })).toEqual({ ok: false, reason: "unknownTraining" });
  });

  it("ne dépasse jamais le maximum, et se saute pour les tests", () => {
    const { session } = park({ care: MAX_STAT_POINTS - 10 });
    session.dispatch({ type: "startTraining", stat: "care", kind: "seminar" });
    expect(session.admin({ type: "skipTraining" })).toEqual({ ok: true });
    expect(session.state.training).toMatchObject({ points: { care: MAX_STAT_POINTS }, restMs: { cleaner: 0 } });
    session.dispatch({ type: "finishGesture", hits: 0 });
    expect(session.state.training.returned).toBeNull();
  });
});

describe("effets", () => {
  it("s'arrêtent sans équipe, sans perdre les niveaux", () => {
    const session = max("speed");
    expect(statEffectOf(session.state, "speed")).toBe(100);
    session.dispatch({ type: "fire", job: "cleaner" });
    expect([statEffectOf(session.state, "speed"), statLevelOf(session.state, "speed")]).toEqual([0, 20]);
  });

  it("la vigilance attire plus de monde aux attractions surveillées seulement", () => {
    expect(attendanceOf(max("vigilance").state).trainingFactor).toBeCloseTo(1.1);
    const session = max("vigilance");
    session.dispatch({ type: "build", model: "sportsPool" });
    const { trainingFactor } = attendanceOf(session.state);
    expect(trainingFactor).toBeGreaterThan(1);
    expect(trainingFactor).toBeLessThan(1.1);
  });

  it("l'accueil donne de la satisfaction à l'arrivée", () => {
    const first = (session: GameSession) => {
      session.dispatch({ type: "startDay" });
      while (session.state.visitors.length === 0) session.advance(TICK_MS);
      return session.state.visitors[0]!.satisfaction;
    };
    expect(first(max("welcome")) - first(park().session)).toBeCloseTo(4);
  });

  it("nettoyage, réparation, saleté et usure changent de vitesse", () => {
    const after = (session: GameSession, change: (state: GameState) => void = () => {}, ticks = 1) => {
      const state = JSON.parse(session.save()) as GameState;
      change(state);
      const next = GameSession.load(JSON.stringify(state));
      next.dispatch({ type: "startDay" });
      next.advance(ticks * TICK_MS);
      return GameSession.load(next.save()).state.buildings[1]!;
    };
    const dirty = (state: GameState) => (state.buildings[1]!.cleanliness = 50);
    expect(after(park().session, dirty).cleanliness).toBeCloseTo(50.1);
    expect(after(max("speed"), dirty).cleanliness).toBeCloseTo(50.2);
    const broken = (state: GameState) => (state.buildings[1]!.repairTicks = 120);
    expect(after(max("repair"), broken).repairTicks).toBeCloseTo(118);
    expect(after(max("repair"), broken, 80).repairTicks).toBeNull();
    expect(after(park().session, broken, 80).repairTicks).toBe(40);

    const used = (stat?: StatId) => {
      const { session } = park(stat ? { [stat]: MAX_STAT_POINTS } : {});
      const building = after(session, undefined, 400);
      return { dirt: 100 - building.cleanliness, wear: building.wear };
    };
    expect(used("care").dirt / used().dirt).toBeCloseTo(0.6);
    expect(used("prevention").wear / used().wear).toBeCloseTo(0.6);
  });
});

describe("sauvegarde", () => {
  it("ajoute les formations à une partie de la version 26", () => {
    const { training: _, ...old } = park().session.state;
    const { training: __, ...variables } = old.variables;
    const { state } = GameSession.load(JSON.stringify({ ...old, version: 26, variables }));
    expect(state.variables.training).toBe(true);
    expect(state.training).toMatchObject({ running: null, returned: null, points: { care: 0 } });
  });

  it("garde une formation en cours et refuse des formations abîmées", () => {
    const { session } = park();
    session.dispatch({ type: "startTraining", stat: "care", kind: "seminar" });
    session.passTime(HOUR + 0.5);
    expect(GameSession.load(session.save()).state).toEqual(session.state);
    const { training } = session.state;
    for (const bad of [null, { ...training, points: {} }, { ...training, points: { ...training.points, care: 99_999 } }, { ...training, returned: { stat: "x", kind: "course" } }, { ...training, running: { stat: "care", kind: "course", leftMs: 99 * HOUR } }, { ...training, restMs: { cleaner: -1 } }]) {
      expect(() => GameSession.load(JSON.stringify({ ...session.state, training: bad })), JSON.stringify(bad)).toThrow();
    }
  });
});

it("les textes disent où en sont les chefs", () => {
  const { session, events } = park({ speed: 60 });
  expect(viewStat(session.state, "speed")).toEqual({ name: "Rapidité", level: "niv. 1", effect: "Nettoyage +5 %", progress: "20/80", ratio: 0.25 });
  expect(listTraining(session.state)).toContain("Aucune formation en cours");
  session.dispatch({ type: "startTraining", stat: "speed", kind: "longCourse" });
  session.passTime(HOUR + 1);
  expect(listTraining(session.state)).toContain("encore 9 h");
  session.admin({ type: "skipTraining" });
  session.dispatch({ type: "finishGesture", hits: 3 });
  for (const event of events) expect(describeEvent(event)).not.toMatch(/undefined|NaN/);
  for (const stat of STATS) expect(viewStat(max(stat).state, stat)).toMatchObject({ progress: "max.", ratio: 1 });
});
