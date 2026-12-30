import { expect, it } from "vitest";
import { ATTRACTIONS, SERVICES, type ModelId } from "../src/core/catalog.ts";
import { GOALS } from "../src/core/goals.ts";
import { GameSession } from "../src/core/session.ts";
import { STATS, statLevelOf } from "../src/core/training.ts";

const MODELS = [...ATTRACTIONS, ...SERVICES];
const OK = { ok: true };
/** La partie reste valable. Au chargement, un objectif déjà mérité est payé : seul le parc doit être identique. */
const reload = (session: GameSession) => expect(GameSession.load(session.save()).state).toMatchObject({ buildings: session.state.buildings, training: session.state.training });

it("pose, change et retire les éléments sans payer, même en pleine journée", () => {
  const session = GameSession.create(1);
  const { cashCents } = session.state.finance;
  for (const model of MODELS) expect(session.admin({ type: "setLevel", model, level: 20 })).toEqual(OK);
  expect(session.state.finance.cashCents).toBe(cashCents);
  session.dispatch({ type: "startDay" });
  session.advance(2_500);
  expect(session.state.visitors.length).toBeGreaterThan(20);
  for (const model of MODELS) session.admin({ type: "setLevel", model, level: 0 });
  session.advance(500);
  reload(session);
  for (const model of ATTRACTIONS) session.admin({ type: "setLevel", model, level: null });
  expect(session.state.buildings).toHaveLength(SERVICES.length);
  reload(session);
  session.admin({ type: "finishDay" });
  reload(session);
  for (const level of [-1, 1.5, 51, NaN]) expect(session.admin({ type: "setLevel", model: "largePool", level })).toEqual({ ok: false, reason: "invalidLevel" });
  expect(session.admin({ type: "setLevel", model: "x" as ModelId, level: 1 })).toEqual({ ok: false, reason: "unknownModel" });
});

it("remet tout en état", () => {
  const session = GameSession.create(1);
  for (const model of ["changingRooms", "largePool"] as const) session.admin({ type: "setLevel", model, level: 1 });
  expect(session.admin({ type: "breakDown", building: 2 })).toEqual(OK);
  expect(session.admin({ type: "soil", building: 1 })).toEqual(OK);
  session.admin({ type: "restore" });
  expect(session.state.buildings.every(({ repairTicks, tooDirty }) => repairTicks === null && !tooDirty)).toBe(true);
});

it("règle les formations et fait revenir un chef", () => {
  const session = GameSession.create(1);
  for (const stat of STATS) for (const level of [20, 3, 0]) {
    session.admin({ type: "setStat", stat, level });
    expect(statLevelOf(session.state, stat)).toBe(level);
  }
  expect(session.admin({ type: "setStat", stat: "care", level: 21 })).toEqual({ ok: false, reason: "invalidLevel" });
  session.admin({ type: "offerGesture", stat: "care" });
  expect(session.dispatch({ type: "finishGesture", hits: 3 })).toEqual(OK);
  expect(session.state.training.points.care).toBe(25);
  // Une formation déjà en cours se termine, elle n'est pas remplacée.
  session.dispatch({ type: "hire", job: "technician" });
  session.dispatch({ type: "startTraining", stat: "repair", kind: "seminar" });
  session.admin({ type: "offerGesture", stat: "care" });
  expect(session.state.training).toMatchObject({ running: null, returned: { stat: "repair", kind: "seminar" } });
  reload(session);
});

it("débloque et efface succès, objectifs, buffs et accueil", () => {
  const session = GameSession.create(1);
  const { cashCents } = session.state.finance;
  session.admin({ type: "setAchievements", all: true });
  session.admin({ type: "setGoals", all: true });
  session.admin({ type: "addBuffDays", days: 5 });
  session.admin({ type: "fillGreeting", family: true });
  expect(session.state.goals).toEqual(GOALS);
  expect(session.state.finance.cashCents).toBe(cashCents);
  reload(session);
  for (const model of ["changingRooms", "largePool"] as const) session.admin({ type: "setLevel", model, level: 0 });
  let family = false;
  session.on((event) => (family ||= event.type === "greeted" && event.family));
  session.dispatch({ type: "greet" });
  expect(family).toBe(true);
  session.admin({ type: "resetBuffs" });
  session.admin({ type: "setAchievements", all: false });
  session.admin({ type: "setGoals", all: false });
  expect(Object.values(session.state.buffs.days).every((days) => days === 0)).toBe(true);
  expect(session.state).toMatchObject({ achievements: {}, goals: [] });
  reload(session);
});
