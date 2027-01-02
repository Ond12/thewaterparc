import { describe, expect, it } from "vitest";
import settings from "../src/catalog/achievements.json" with { type: "json" };
import { ACHIEVEMENTS, achievementBonusOf, achievementOf, isAchievementId, measureOf, newRecords, TIER_COUNT, tiersReachedOf, type AchievementId, type Records } from "../src/core/achievements.ts";
import { ATTRACTIONS, maxLevelOf, SERVICES } from "../src/core/catalog.ts";
import type { GameEvent } from "../src/core/events.ts";
import { forecastOf } from "../src/core/forecast.ts";
import { MAX_STARS } from "../src/core/pearls.ts";
import { GameSession } from "../src/core/session.ts";
import { emptyDay, emptyPlace, newBuilding, type DayStats, type GameState } from "../src/core/state.ts";
import { incomeOf, resultOf } from "../src/core/stats.ts";
import { recordDay } from "../src/core/systems/achievements.ts";
import type { WeatherId } from "../src/core/weather.ts";
import { describeAchievement, describeTiers, nameAchievement, viewAchievement } from "../src/text/fr.ts";
import { startWithoutGoals } from "./helpers.ts";

type Tier = { achievement: AchievementId; tier: number };
const plain = (text: string) => text.replaceAll(/[\u00a0\u202f]/g, " ");

function start(change: (state: GameState) => void = () => {}) {
  const state = JSON.parse(startWithoutGoals(3).save()) as GameState;
  change(state);
  const session = GameSession.load(JSON.stringify(state));
  const reached: Tier[] = [];
  session.on((event: GameEvent) => {
    if (event.type === "achievementReached") reached.push({ achievement: event.achievement, tier: event.tier });
  });
  return { session, reached };
}

const withRecords = (records: Partial<Records>) => start((state) => Object.assign(state.records, records)).session.state;

/** Records après une journée fabriquée. */
function after(day: Partial<DayStats>, { weather = "sun", records = {}, off = [] as ("cleanliness" | "breakdowns" | "queues")[] } = {} as { weather?: WeatherId; records?: Partial<Records>; off?: ("cleanliness" | "breakdowns" | "queues")[] }) {
  const state = JSON.parse(GameSession.create(1).save()) as GameState;
  state.weather.kind = weather;
  state.buildings = [newBuilding(1, "paddlingPool", 0)];
  for (const variable of off) state.variables[variable] = false;
  Object.assign(state.records, records);
  state.today = { ...emptyDay(), dailyCostCents: 0, ...day };
  recordDay(state);
  return state.records;
}

describe("paliers", () => {
  it("montent sans jamais redescendre, et chacun est annoncé une fois", () => {
    const { session, reached } = start();
    session.admin({ type: "setCash", cents: 10_000_000 });
    for (const model of ["paddlingPool", "smallPool", "largePool"] as const) session.dispatch({ type: "build", model });
    expect(reached.filter(({ achievement }) => achievement === "fullPark")).toEqual([{ achievement: "fullPark", tier: 1 }]);
    expect(reached.filter(({ achievement }) => achievement === "piggyBank").map(({ tier }) => tier)).toEqual([1, 2, 3]);
    for (const { id } of [...session.state.buildings]) session.dispatch({ type: "sell", building: id });
    session.dispatch({ type: "build", model: "paddlingPool" });
    expect(session.state.achievements.fullPark).toBe(1);
    expect(reached.filter(({ achievement }) => achievement === "fullPark" || achievement === "firstSplash")).toHaveLength(2);
  });

  it("peuvent tous être atteints, et leurs étapes montent toujours", () => {
    for (const id of ACHIEVEMENTS) {
      const { steps } = achievementOf(id);
      expect([1, 6], id).toContain(steps.length);
      expect(steps, id).toEqual([...steps].sort((a, b) => a - b));
      expect(new Set(steps).size, id).toBe(steps.length);
    }
    const top = Object.fromEntries(Object.keys(newRecords()).map((key) => [key, key.toLowerCase().includes("rating") && key !== "ratingStreak" ? 5 : 1e12]));
    const { session } = start((state) => {
      Object.assign(state.records, top);
      state.finance.cashCents = 1e12;
      state.clock.day = 10_000;
      state.visitors = [];
      state.history = Array.from({ length: 9_999 }, () => ({ resultCents: 0, visitors: 0, rating: null }));
      state.buildings = [...ATTRACTIONS, "snackBar" as const].map((model, i) => ({ id: i + 1, model, level: maxLevelOf(model), cleanliness: 100, tooDirty: false, wear: 0, repairTicks: null }));
      state.nextBuildingId = 50;
      state.pearls.held = 10;
      state.pearls.stars = Object.fromEntries([...ATTRACTIONS, ...SERVICES].map((model) => [model, MAX_STARS]));
    });
    const { achievements } = session.state;
    expect(ACHIEVEMENTS.filter((id) => achievements[id] !== achievementOf(id).steps.length)).toEqual([]);
    expect(tiersReachedOf(session.state)).toBe(TIER_COUNT);
  });

  it("mesurent aussi le parc tel qu'il est", () => {
    const { session } = start();
    session.admin({ type: "setCash", cents: 100_000_000 });
    for (const model of ["changingRooms", "snackBar", "jacuzzi", "lazyRiver"] as const) session.dispatch({ type: "build", model });
    for (let level = 0; level < 5; level++) session.dispatch({ type: "upgrade", building: 2 });
    expect(measureOf(session.state, "relaxation")).toBe(2);
    expect(measureOf(session.state, "thrills")).toBe(0);
    expect(measureOf(session.state, "allForTheSnack")).toBe(5);
    expect(measureOf(session.state, "allAtTheTop")).toBe(0);
    for (let level = 0; level < 5; level++) session.dispatch({ type: "upgrade", building: 3 });
    expect(measureOf(session.state, "allForTheSnack")).toBe(0);
    expect(measureOf(session.state, "perfectionist")).toBe(5);
  });
});

describe("records", () => {
  it("retiennent les totaux et les meilleurs jours", () => {
    const records = { visitors: 10, earnedCents: 50, dayVisitors: 30, dayGainCents: 5_000 };
    expect(after({ arrivals: 20, departures: 20, ratingSum: 90, entryIncomeCents: 2_000, staff: { lifeguard: 2, cleaner: 1, technician: 1 } }, { records })).toMatchObject({
      visitors: 30,
      earnedCents: 2_050,
      dayVisitors: 30,
      dayGainCents: 5_000,
      rating: 4.5,
      staff: 4,
      ratingStreak: 1,
      aloneStreak: 0,
    });
  });

  it("comptent les séries, et une variable coupée les met en attente", () => {
    const records = { cleanStreak: 4, soundStreak: 4, ratingStreak: 4, aloneStreak: 4 };
    const closed = { arrivals: 1, departures: 1, ratingSum: 3, places: { 1: { ...emptyPlace(), dirtyTicks: 5, brokenTicks: 5 } } };
    expect(after(closed, { records })).toMatchObject({ cleanStreak: 0, soundStreak: 0, ratingStreak: 0, aloneStreak: 5 });
    expect(after(closed, { records, off: ["cleanliness", "breakdowns"] })).toMatchObject({ cleanStreak: 4, soundStreak: 4 });
    expect(after({ arrivals: 1, departures: 1, ratingSum: 4 }, { records })).toMatchObject({ cleanStreak: 5, soundStreak: 5, ratingStreak: 5 });
  });

  it("distinguent la pluie, la canicule et les points bloquants", () => {
    const day = (gaveUp: number) => ({ arrivals: 120, departures: 120, ratingSum: 552, places: { 1: { ...emptyPlace(), openTicks: 1_800, seatTicks: 1_800, visits: 50, gaveUp } } });
    expect(after(day(0))).toMatchObject({ calmVisitors: 120, calmHeatVisitors: 0, rainRating: 0 });
    expect(after(day(0), { weather: "heatwave" })).toMatchObject({ calmVisitors: 120, calmHeatVisitors: 120 });
    expect(after(day(1), { weather: "heatwave" })).toMatchObject({ calmVisitors: 0, calmHeatVisitors: 0 });
    expect(after(day(1), { off: ["queues"] })).toMatchObject({ calmVisitors: 0 });
    expect(after(day(0), { weather: "rain" })).toMatchObject({ rainRating: 4.6 });
    expect(after({ arrivals: 5, departures: 5, ratingSum: 25 }, { weather: "rain" })).toMatchObject({ rainRating: 0, rating: 5 });
  });

  it("suivent les actions du joueur et ses absences", () => {
    const { session, reached } = start();
    session.admin({ type: "setCash", cents: 100_000 });
    for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
    session.dispatch({ type: "startDay" });
    session.dispatch({ type: "launchAnimation", kind: "show" });
    session.admin({ type: "chargeAnimations" });
    session.dispatch({ type: "launchAnimation", kind: "advertising" });
    session.admin({ type: "offerTip" });
    const { cents } = session.state.tips.offered!;
    session.dispatch({ type: "catchTip" });
    session.admin({ type: "soil", building: 1 });
    session.dispatch({ type: "help", building: 1 });
    expect(session.state.records).toMatchObject({ shows: 1, tips: 1, helps: 1, earnedCents: cents });
    session.admin({ type: "finishDay" });
    const { visitors, earnedCents } = session.state.records;
    const report = session.comeBack(8 * 3_600_000)!;
    expect(session.state.records).toMatchObject({ visitors: visitors + report.visitors, earnedCents: earnedCents + report.gainCents, awayMs: 8 * 3_600_000 });
    expect(reached).toContainEqual({ achievement: "welcomeBack", tier: 1 });
  });
});

describe("perles et étoiles", () => {
  it("comptent les cueillettes, les perles dorées et les étoiles", () => {
    const { session, reached } = start((state) => Object.assign(state, { buildings: [newBuilding(1, "paddlingPool", 0)], nextBuildingId: 2 }));
    session.admin({ type: "setOyster", kind: "golden", ripe: true });
    session.dispatch({ type: "pickPearl" });
    const { pearls } = session.state.records;
    expect(session.state.records).toMatchObject({ pearls: session.state.pearls.held, goldenPearls: 1, lostPearls: 0 });
    expect(reached).toContainEqual({ achievement: "rarePearl", tier: 1 });
    session.admin({ type: "setPearls", count: 15 });
    for (let i = 0; i < MAX_STARS; i++) session.dispatch({ type: "addStar", building: 1 });
    expect(reached).toContainEqual({ achievement: "necklace", tier: 1 });
    expect(reached).toContainEqual({ achievement: "starrySky", tier: 1 });
    expect(reached).toContainEqual({ achievement: "constellation", tier: 1 });
    for (let i = 0; i < 30; i++) {
      session.admin({ type: "setOyster", kind: "single", ripe: false });
      session.dispatch({ type: "pickPearl" });
    }
    const { records } = session.state;
    expect(records.lostPearls).toBeGreaterThan(0);
    expect(records.pearls - pearls + records.lostPearls).toBe(30);
    expect(reached).toContainEqual({ achievement: "tooEager", tier: 1 });
  });

  it("une partie de la version 32 retrouve ses perles déjà cueillies", () => {
    const old = JSON.parse(GameSession.create(1).save());
    for (const key of ["pearls", "goldenPearls", "lostPearls"]) delete old.records[key];
    Object.assign(old, { version: 32, pearls: { ...old.pearls, held: 4, stars: { jacuzzi: 3, toilets: 1 } } });
    expect(GameSession.load(JSON.stringify(old)).state.records).toMatchObject({ pearls: 11, goldenPearls: 0, lostPearls: 0 });
  });
});

describe("bonus", () => {
  it("s'ajoute aux recettes du jour, au centime près, et à la prévision", () => {
    const play = (tiers: number) => {
      const { session } = start((state) => {
        state.finance.cashCents = 50_000;
        if (tiers > 0) state.achievements = { crowd: 4, fame: 4, boss: 2 };
      });
      for (const model of ["changingRooms", "paddlingPool", "snackBar"] as const) session.dispatch({ type: "build", model });
      const cash = session.state.finance.cashCents;
      session.dispatch({ type: "startDay" });
      session.admin({ type: "finishDay" });
      return { session, earned: session.state.finance.cashCents - cash };
    };
    const { session, earned } = play(10);
    const { today } = session.state;
    // Aucun palier de plus pendant cette première journée.
    const percent = achievementBonusOf(session.state);
    expect(percent).toBe(11 * settings.bonusPercent);
    expect(today.bonusCents).toBe(Math.floor(((today.entryIncomeCents + today.snackIncomeCents) * percent) / 100));
    expect(today.bonusCents).toBeGreaterThan(0);
    expect(earned).toBe(resultOf(today)!);
    expect(incomeOf(today)).toBe(today.entryIncomeCents + today.snackIncomeCents + today.bonusCents);
    const without = play(0).session;
    expect(session.state.today.entryIncomeCents).toBe(without.state.today.entryIncomeCents);
    expect(forecastOf(session.state).incomeCents).toBeGreaterThan(forecastOf(without.state).incomeCents);
  });
});

describe("sauvegarde", () => {
  it("retrouve dans l'historique d'une partie de la version 24 ce qui compte pour les succès", () => {
    const { session } = start();
    session.admin({ type: "setCash", cents: 50_000 });
    for (const model of ["changingRooms", "paddlingPool"] as const) session.dispatch({ type: "build", model });
    for (let day = 0; day < 4; day++) {
      session.dispatch({ type: "startDay" });
      session.admin({ type: "finishDay" });
    }
    const { records, achievements: _, ...old } = session.state;
    const { bonusCents: __, ...today } = old.today;
    const loaded = GameSession.load(JSON.stringify({ ...old, version: 24, today })).state;
    const { visitors, earnedCents, dayVisitors, dayGainCents, rating, ratingStreak } = records;
    expect(loaded.records).toEqual({ ...newRecords(), visitors, earnedCents, dayVisitors, dayGainCents, rating, ratingStreak });
    expect(loaded.achievements.firstSplash).toBe(1);
  });

  it("rattrape au chargement les paliers ajoutés depuis, sans en retirer", () => {
    const { session } = start((state) => {
      state.buildings = ATTRACTIONS.map((model, i) => newBuilding(i + 1, model, 0));
      state.nextBuildingId = 50;
      state.achievements = { fullPark: 4, crowd: 4 };
    });
    expect(session.state.achievements).toMatchObject({ fullPark: 6, crowd: 4 });
  });

  it("refuse des succès abîmés", () => {
    const { state } = start().session;
    for (const change of [{ achievements: { crowd: 7 } }, { achievements: { inconnu: 1 } }, { achievements: null }, { records: { ...state.records, tips: -1 } }, { records: {} }]) {
      expect(() => GameSession.load(JSON.stringify({ ...state, ...change })), JSON.stringify(change)).toThrow();
    }
    expect(isAchievementId("toString")).toBe(false);
  });
});

describe("textes", () => {
  it("nomme chaque palier et sa condition", () => {
    for (const id of ACHIEVEMENTS) {
      achievementOf(id).steps.forEach((_, i) => {
        expect(nameAchievement(id, i + 1), id).toBeTruthy();
        expect(describeAchievement(id, i + 1), id).not.toMatch(/undefined|NaN/);
      });
    }
    expect(plain(describeTiers([{ achievement: "fame", tier: 4 }]))).toBe("Succès : Phénomène mondial, diamant, +0,2 % de recettes.");
    expect(plain(describeTiers([{ achievement: "goodAddress", tier: 1 }]))).toBe("Succès : Bonne adresse, +0,2 % de recettes.");
    expect(plain(describeTiers(Array(3).fill({ achievement: "fame", tier: 1 })))).toBe("3 paliers de succès atteints, +0,6 % de recettes.");
  });

  it("montre l'avancement sans jamais annoncer un palier trop tôt, et cache les secrets", () => {
    const state = withRecords({ dayVisitors: 120, rating: 3.99, earnedCents: 999_999 });
    expect(viewAchievement(state, "crowd")).toMatchObject({ goal: "250 visiteurs en un jour", progress: "120 sur 250", tier: 1, tiers: 6 });
    expect(viewAchievement(state, "goodAddress")).toMatchObject({ progress: "3,99 sur 4", tier: 0 });
    expect(plain(viewAchievement(state, "millionaire").progress)).toBe("9 999 € sur 10 000 €");
    expect(viewAchievement(state, "alone")).toMatchObject({ name: "Succès secret", hidden: true });
    expect(viewAchievement(withRecords({ aloneStreak: 30 }), "alone")).toMatchObject({ name: "Seul au monde", progress: "atteint", ratio: 1 });
  });
});
