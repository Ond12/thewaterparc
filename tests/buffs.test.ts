import { describe, expect, it } from "vitest";
import { achievementBonusOf } from "../src/core/achievements.ts";
import { activeBuffsOf, BUFF_KEYS, buffEffectOf, BUFFS, buffOf, buffStrengthOf, isModelPark, MODEL_PARK, newBuffs, strengthAfter, type BuffId, type BuffKey } from "../src/core/buffs.ts";
import { wagesOf } from "../src/core/costs.ts";
import type { GameEvent } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";
import { TICK_MS, type GameState } from "../src/core/state.ts";
import { breakdownRiskOf } from "../src/core/systems/maintenance.ts";
import { attendanceOf } from "../src/core/systems/visitors.ts";
import { tipValueOf } from "../src/core/tips.ts";
import { describeBuffFault, describeBuffHow, describeEvent, listBuffs, viewBuff } from "../src/text/fr.ts";
import { startWithoutGoals } from "./helpers.ts";

/** Petit parc complet et surveillé, avec les séries données. */
function park(days: Partial<Record<BuffId, number>> = {}) {
  const base = startWithoutGoals(3);
  base.admin({ type: "setCash", cents: 10_000_000 });
  for (const model of ["changingRooms", "largePool", "snackBar", "toilets"] as const) base.dispatch({ type: "build", model });
  for (const job of ["lifeguard", "cleaner", "technician"] as const) base.dispatch({ type: "hire", job });
  const state = JSON.parse(base.save()) as GameState;
  Object.assign(state.buffs.days, days);
  const session = GameSession.load(JSON.stringify(state));
  const events: GameEvent[] = [];
  session.on((event) => events.push(event));
  const playDay = () => {
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
  };
  const named = (type: "buffStarted" | "buffLost") => events.flatMap((event) => (event.type === type ? [event.buff] : []));
  return { session, playDay, started: () => named("buffStarted"), lost: () => named("buffLost") };
}

const all = (days: number) => Object.fromEntries(BUFFS.map((id) => [id, days])) as Record<BuffId, number>;

describe("force d'un buff", () => {
  it("commence après la série, grandit chaque jour et s'arrête au maximum", () => {
    for (const id of BUFFS) {
      const { startDays, start, perDay, max } = buffOf(id);
      expect(strengthAfter(id, startDays - 1), id).toBe(0);
      expect(strengthAfter(id, startDays), id).toBe(start);
      expect(strengthAfter(id, startDays + 1), id).toBeCloseTo(start + perDay);
      expect(strengthAfter(id, 10_000), id).toBe(max);
    }
  });

  it("ajoute « Parc modèle » dès que quatre buffs sont actifs", () => {
    const three = park({ sparklingPark: 10, wordOfMouth: 5, expressQueue: 5 }).session.state;
    expect([activeBuffsOf(three).length, isModelPark(three), buffEffectOf(three, "income")]).toEqual([3, false, 0]);
    const four = park({ sparklingPark: 10, wordOfMouth: 5, expressQueue: 5, fullBellies: 5 }).session.state;
    expect([isModelPark(four), buffEffectOf(four, "income")]).toEqual([true, MODEL_PARK.strength]);
  });
});

describe("réglages de test", () => {
  it("force un buff au maximum, le coupe, puis rend la main à sa série", () => {
    const { session, started, lost } = park({ sparklingPark: 10 });
    const force = (buff: BuffKey, mode: "on" | "off" | null) => session.admin({ type: "forceBuff", buff, mode });
    const strength = (id: BuffId) => buffStrengthOf(session.state, id);
    force("unitedTeam", "on");
    expect([strength("unitedTeam"), started()]).toEqual([buffOf("unitedTeam").max, ["unitedTeam"]]);
    force("sparklingPark", "off");
    expect([strength("sparklingPark"), lost(), session.state.buffs.days.sparklingPark]).toEqual([0, ["sparklingPark"], 10]);
    force("sparklingPark", null);
    expect(strength("sparklingPark")).toBe(strengthAfter("sparklingPark", 10));
    for (const buff of BUFF_KEYS) force(buff, "off");
    expect([activeBuffsOf(session.state), isModelPark(session.state)]).toEqual([[], false]);
    for (const buff of BUFF_KEYS) force(buff, "on");
    expect([activeBuffsOf(session.state).length, isModelPark(session.state)]).toEqual([BUFFS.length, true]);
    expect(force("rien" as BuffKey, "on")).toEqual({ ok: false, reason: "unknownBuff" });
  });

  it("garde le réglage malgré les fautes, la remise à zéro des séries et la sauvegarde", () => {
    const { session, lost } = park();
    session.admin({ type: "forceBuff", buff: "sparklingPark", mode: "on" });
    session.admin({ type: "soil", building: session.state.buildings[0]!.id });
    session.admin({ type: "resetBuffs" });
    const again = GameSession.load(session.save());
    expect([lost(), buffStrengthOf(again.state, "sparklingPark")]).toEqual([[], buffOf("sparklingPark").max]);
  });
});

describe("effets", () => {
  it("touchent les visiteurs, les salaires et les pourboires", () => {
    const without = park().session.state;
    const visitors = park({ sparklingPark: 100, wordOfMouth: 100 }).session.state;
    expect(attendanceOf(visitors).buffFactor).toBeCloseTo(1 + (buffOf("sparklingPark").max + buffOf("wordOfMouth").max) / 100);
    expect(wagesOf(park({ unitedTeam: 100 }).session.state)).toBeLessThan(wagesOf(without));
    expect(tipValueOf(park({ fullBellies: 100 }).session.state)).toBe(Math.round(tipValueOf(without) * (1 + buffOf("fullBellies").max / 100)));
  });

  it("donnent plus de satisfaction à l'arrivée et plus de patience", () => {
    const first = (days: Partial<Record<BuffId, number>>) => {
      const { session } = park(days);
      session.dispatch({ type: "startDay" });
      while (session.state.visitors.length === 0) session.advance(TICK_MS);
      return session.state.visitors[0]!.satisfaction;
    };
    expect(first({ guardedSwim: 100 }) - first({})).toBeCloseTo(buffOf("guardedSwim").max);

    const penaltyAfter = (waited: number, days: Partial<Record<BuffId, number>>) => {
      const base = park(days).session;
      base.dispatch({ type: "startDay" });
      while (base.state.visitors.length === 0) base.advance(TICK_MS);
      const state = JSON.parse(base.save()) as GameState;
      const visitor = state.visitors[0]!;
      state.clock.tick += 400;
      visitor.leaveAt = 1_700;
      visitor.activity = { kind: "queueing", building: 1, since: state.clock.tick - waited };
      const crowd = Array.from({ length: 60 }, (_, i) => ({ ...visitor, id: i + 1, activity: { kind: "using" as const, building: 1, ticksLeft: 40 } }));
      state.visitors = [...crowd, { ...visitor, id: 100 }];
      state.nextVisitorId = 101;
      const session = GameSession.load(JSON.stringify(state));
      session.advance(TICK_MS);
      return session.state.visitors.find(({ id }) => id === 100)!.complaints.queue;
    };
    expect([penaltyAfter(65, {}), penaltyAfter(65, { expressQueue: 100 }), penaltyAfter(90, { expressQueue: 100 })]).toEqual([1, 0, 1]);
  });

  it("ajoutent aux recettes au centime près, et une panne ne reprend rien de ce qui est déjà versé", () => {
    const { session } = park({ oiledMachines: 100 });
    session.dispatch({ type: "startDay" });
    session.advance(900 * TICK_MS);
    const { bonusCents, entryIncomeCents, snackIncomeCents } = session.state.today;
    expect(bonusCents).toBe(Math.floor(((entryIncomeCents + snackIncomeCents) * (achievementBonusOf(session.state) + buffOf("oiledMachines").max)) / 100));
    expect(bonusCents).toBeGreaterThan(0);
    const cash = session.state.finance.cashCents;
    session.admin({ type: "breakDown", building: 2 });
    session.advance(TICK_MS);
    expect(session.state.finance.cashCents).toBeGreaterThanOrEqual(cash);
    expect(session.state.today.bonusCents).toBeGreaterThanOrEqual(bonusCents);
    expect(buffEffectOf(session.state, "income")).toBe(0);
  });
});

describe("séries", () => {
  it("gagnent un jour par journée sans faute, et annoncent le buff une fois", () => {
    const { session, playDay, started } = park({ oiledMachines: 9, unitedTeam: 3 });
    session.admin({ type: "setVariable", variable: "cleanliness", on: false });
    playDay();
    expect(session.state.buffs.days).toMatchObject({ oiledMachines: 10, guardedSwim: 1, unitedTeam: 4, sparklingPark: 0 });
    expect(started()).toContain("oiledMachines");
    playDay();
    expect(started().filter((id) => id === "oiledMachines")).toHaveLength(1);
  });

  it("s'arrêtent aussitôt pour une panne ou un lieu sale, et la journée ne compte plus", () => {
    const { session, playDay, lost } = park(all(20));
    session.dispatch({ type: "startDay" });
    session.admin({ type: "breakDown", building: 2 });
    session.admin({ type: "soil", building: 4 });
    session.advance(TICK_MS);
    expect(session.state.buffs.days).toMatchObject({ oiledMachines: 0, sparklingPark: 0, unitedTeam: 20 });
    expect(lost()).toEqual(expect.arrayContaining(["oiledMachines", "sparklingPark"]));
    session.admin({ type: "finishDay" });
    expect(session.state.buffs.days).toMatchObject({ oiledMachines: 0, sparklingPark: 0, unitedTeam: 21 });
    playDay();
    expect(session.state.buffs.days.oiledMachines).toBe(1);
    expect(lost().filter((id) => id === "oiledMachines")).toHaveLength(1);
  });

  it("jugent la surveillance le soir : embaucher avant la fermeture suffit", () => {
    const { session } = park(all(20));
    session.dispatch({ type: "startDay" });
    session.dispatch({ type: "build", model: "sportsPool" });
    session.advance(100 * TICK_MS);
    expect(session.state.buffs.days.guardedSwim).toBe(20);
    session.dispatch({ type: "hire", job: "lifeguard" });
    session.admin({ type: "finishDay" });
    expect(session.state.buffs.days.guardedSwim).toBe(21);
    session.dispatch({ type: "build", model: "straightSlide" });
    session.dispatch({ type: "startDay" });
    session.admin({ type: "finishDay" });
    expect(session.state.buffs.days.guardedSwim).toBe(0);
  });

  it("perdent l'équipe soudée au premier renvoi, même parc fermé", () => {
    const { session, playDay, lost } = park(all(20));
    session.dispatch({ type: "fire", job: "cleaner" });
    expect(session.state.buffs.days.unitedTeam).toBe(0);
    expect(lost()).toEqual(["unitedTeam"]);
    playDay();
    expect(session.state.buffs.days.unitedTeam).toBe(1);
  });

  it("jugent la note, la faim et les files sur la journée entière", () => {
    const judged = (change: (state: GameState) => void) => {
      const { session } = park(all(20));
      session.dispatch({ type: "startDay" });
      session.advance(1_799 * TICK_MS);
      const state = JSON.parse(session.save()) as GameState;
      state.visitors = [];
      Object.assign(state.today, { departures: 100, ratingSum: 400, hungry: 15 });
      for (const place of Object.values(state.today.places)) Object.assign(place, { gaveUp: 0, waitTicks: 0 });
      change(state);
      const end = GameSession.load(JSON.stringify(state));
      end.admin({ type: "finishDay" });
      const { wordOfMouth, fullBellies, expressQueue } = end.state.buffs.days;
      return [wordOfMouth, fullBellies, expressQueue];
    };
    expect(judged(() => {})).toEqual([21, 21, 21]);
    expect(judged(({ today }) => Object.assign(today, { ratingSum: 398 }))).toEqual([0, 21, 21]);
    expect(judged(({ today }) => Object.assign(today, { hungry: 16 }))).toEqual([21, 0, 21]);
    expect(judged(({ today }) => (Object.values(today.places)[0]!.gaveUp = 1))).toEqual([21, 21, 0]);
  });

  it("attendent quand le parc est vide, ou que la variable est coupée", () => {
    const { session, playDay } = park(all(20));
    session.dispatch({ type: "sell", building: 2 });
    playDay();
    expect(session.state.buffs.days).toEqual(all(20));
    session.dispatch({ type: "build", model: "largePool" });
    session.admin({ type: "setVariable", variable: "buffs", on: false });
    playDay();
    session.dispatch({ type: "fire", job: "cleaner" });
    expect(session.state.buffs.days).toEqual(all(20));
    expect(activeBuffsOf(session.state)).toEqual([]);
    expect(attendanceOf(session.state).buffFactor).toBe(1);
    expect(session.admin({ type: "addBuffDays", days: 5 })).toEqual({ ok: false, reason: "variableOff" });
  });

  it("s'allongent pour les tests", () => {
    const { session, started } = park();
    expect(session.admin({ type: "addBuffDays", days: 0 })).toEqual({ ok: false, reason: "invalidDays" });
    expect(session.admin({ type: "addBuffDays", days: 15 })).toEqual({ ok: true });
    expect(started()).toEqual([...BUFFS, "modelPark"]);
  });
});

it("ne risque aucune panne tant que l'usure reste basse", () => {
  expect([breakdownRiskOf(0), breakdownRiskOf(15)]).toEqual([0, 0]);
  expect(breakdownRiskOf(16)).toBeGreaterThan(0);
  expect(breakdownRiskOf(100)).toBeGreaterThan(breakdownRiskOf(50));
});

describe("sauvegarde", () => {
  it("reprend les séries déjà connues d'une partie de la version 25", () => {
    const { session, playDay } = park();
    playDay();
    const { buffs: _, ...old } = JSON.parse(session.save()) as GameState;
    const { bonusRest: __, hungry: ___, ...today } = old.today;
    const { buffs: ____, ...variables } = old.variables;
    const records = { ...old.records, soundStreak: 12, ratingStreak: 3 };
    const { state } = GameSession.load(JSON.stringify({ ...old, version: 25, today, variables, records }));
    expect(state.buffs).toEqual({ days: { ...newBuffs().days, oiledMachines: 12, wordOfMouth: 3 }, lostToday: [] });
    expect(state.variables.buffs).toBe(true);
    expect(state.today).toMatchObject({ bonusRest: 0, hungry: 0 });
  });

  it("refuse des buffs abîmés", () => {
    const { state } = park().session;
    for (const buffs of [null, { days: {}, lostToday: [] }, { days: all(-1), lostToday: [] }, { days: all(1), lostToday: ["inconnu"] }, { days: all(1) }]) {
      expect(() => GameSession.load(JSON.stringify({ ...state, buffs })), JSON.stringify(buffs)).toThrow();
    }
  });
});

describe("textes", () => {
  it("montrent la série en cours, puis la force du buff", () => {
    const view = (days: number) => viewBuff(park({ oiledMachines: days }).session.state, "oiledMachines");
    expect(view(7)).toMatchObject({ effect: "10 jours sans panne : +2 % de recettes", progress: "7 sur 10 j", active: false, ratio: 0.7 });
    expect(view(11)).toMatchObject({ effect: "+2,2 % de recettes", progress: "max. 5", active: true });
    expect(view(100)).toMatchObject({ progress: "maximum", ratio: 1 });
    expect(viewBuff(park(all(20)).session.state, "modelPark")).toMatchObject({ active: true, progress: "actif" });
    expect(listBuffs(park().session.state).split("\n")).toHaveLength(BUFFS.length + 1);
    for (const id of BUFFS) expect(describeBuffFault(id)).not.toMatch(/undefined|NaN/);
    for (const id of BUFFS) expect(describeBuffHow(id)).toContain(`${buffOf(id).startDays} jours de suite`);
    expect(describeEvent({ type: "buffStarted", buff: "modelPark" })).toBe("Buff actif : Parc modèle, +2 % de recettes.");
    expect(describeEvent({ type: "buffLost", buff: "oiledMachines" })).toBe("Buff perdu : Mécanique huilée.");
  });
});
