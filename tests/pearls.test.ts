import { expect, it } from "vitest";
import settings from "../src/catalog/pearls.json" with { type: "json" };
import { ATTRACTIONS, capacityOf, effectOf, isAttraction, NO_EFFECT, SERVICES, starGainOf, visitorsOf } from "../src/core/catalog.ts";
import { arrivalJoyOf, effectsOf, seatsOf, starredEffectOf } from "../src/core/effects.ts";
import type { GameEvent } from "../src/core/events.ts";
import { incomeBonusOf } from "../src/core/income.ts";
import { drawPearlKind, EARLY_MS, MAX_PEARL_BONUS, MAX_STARS, PEARL_KINDS, pearlStageOf, RIPE_MS } from "../src/core/pearls.ts";
import { themedVisitorsOf } from "../src/core/season.ts";
import { GameSession } from "../src/core/session.ts";
import { snackPriceOf } from "../src/core/systems/visitors.ts";
import { describeEffect, describeStarGain } from "../src/text/fr.ts";

const OK = { ok: true };
const HOUR = 3_600_000;

function play(seed = 1) {
  const session = GameSession.create(seed);
  const events: GameEvent[] = [];
  session.on((event) => events.push(event));
  return { session, events, state: session.state };
}

it("la perle pousse en temps réel, attend une fois mûre, puis l'huître recommence", () => {
  const { session, events, state } = play();
  expect(pearlStageOf(state)).toBe("growing");
  expect(session.dispatch({ type: "pickPearl" })).toEqual({ ok: false, reason: "pearlNotReady" });
  session.passTime(settings.firstHours * HOUR);
  session.passTime(500 * HOUR);
  expect(events.map(({ type }) => type)).toEqual(["pearlRipe"]);
  expect(session.dispatch({ type: "pickPearl" })).toEqual(OK);
  expect(state.pearls).toMatchObject({ held: 1, leftMs: RIPE_MS });
  session.passTime(RIPE_MS - EARLY_MS - 1);
  expect(pearlStageOf(state)).toBe("growing");
  session.passTime(1);
  expect(pearlStageOf(state)).toBe("early");
  session.passTime(EARLY_MS);
  expect(pearlStageOf(state)).toBe("ripe");
});

it("cueillir tôt réussit une fois sur deux, et une perle mûre à chaque fois", () => {
  const { session, events, state } = play(5);
  const tries = 2_000;
  for (let i = 0; i < tries; i++) {
    session.admin({ type: "setOyster", kind: "single", ripe: false });
    session.dispatch({ type: "pickPearl" });
  }
  expect(events.filter(({ type }) => type === "pearlLost")).toHaveLength(tries - state.pearls.held);
  expect(state.pearls.held / tries).toBeGreaterThan(0.46);
  expect(state.pearls.held / tries).toBeLessThan(0.54);
  session.admin({ type: "setPearls", count: 0 });
  const counts = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const before = state.pearls.held;
    session.admin({ type: "setOyster", kind: "golden", ripe: true });
    session.dispatch({ type: "pickPearl" });
    counts.add(state.pearls.held - before);
  }
  expect([...counts].sort()).toEqual([2, 3, 4, 5, 6, 7]);
});

it("les perles rares sortent aussi souvent que prévu", () => {
  const random = { rng: 42 };
  const drawn = Array.from({ length: 20_000 }, () => drawPearlKind(random));
  for (const kind of PEARL_KINDS) expect((100 * drawn.filter((item) => item === kind).length) / drawn.length).toBeCloseTo(settings.kinds[kind].weight, -0.5);
});

it("chaque perle gardée augmente les recettes, jusqu'au plafond", () => {
  const { session, state } = play();
  session.admin({ type: "setPearls", count: 3 });
  expect(incomeBonusOf(state)).toBe(3 * settings.bonusPercent);
  session.admin({ type: "setPearls", count: 500 });
  expect(incomeBonusOf(state)).toBe(MAX_PEARL_BONUS);
  session.admin({ type: "setVariable", variable: "pearls", on: false });
  expect(incomeBonusOf(state)).toBe(0);
  expect(session.admin({ type: "setPearls", count: -1 })).toEqual({ ok: false, reason: "invalidAmount" });
});

it("une étoile coûte une perle de plus que la précédente, et seulement sur une installation du parc", () => {
  const { session, events, state } = play();
  session.admin({ type: "setLevel", model: "largePool", level: 2 });
  const [pool] = state.buildings.map(({ id }) => id);
  const star = (building = pool!) => session.dispatch({ type: "addStar", building });
  expect(star()).toEqual({ ok: false, reason: "notEnoughPearls" });
  session.admin({ type: "setPearls", count: 16 });
  expect(star(99)).toEqual({ ok: false, reason: "unknownBuilding" });
  for (let i = 0; i < MAX_STARS; i++) expect(star()).toEqual(OK);
  expect(events.flatMap((event) => (event.type === "starAdded" ? [event.cost] : []))).toEqual([1, 2, 3, 4, 5]);
  expect(state.pearls.held).toBe(1);
  expect(star()).toEqual({ ok: false, reason: "maxStars" });

  const more = 1 + (settings.starVisitorsPercent * MAX_STARS) / 100;
  expect(themedVisitorsOf(state, "largePool", 2)).toBe(Math.round(visitorsOf("largePool", 2) * more));
  expect(seatsOf(state, state.buildings[0]!)).toBe(Math.round(capacityOf("largePool", 2) * more));
  expect(effectsOf(state, "largePool").dirtPercent).toBeLessThan(effectOf("largePool").dirtPercent!);

  // Une vente ne les efface pas, et couper la variable les suspend.
  session.dispatch({ type: "sell", building: pool! });
  session.admin({ type: "setLevel", model: "largePool", level: 0 });
  expect(seatsOf(state, state.buildings.at(-1)!)).toBe(Math.round(capacityOf("largePool", 0) * more));
  session.admin({ type: "setVariable", variable: "pearls", on: false });
  expect(seatsOf(state, state.buildings.at(-1)!)).toBe(capacityOf("largePool", 0));
});

it("les étoiles des services ajoutent des places, et leur propre bonus", () => {
  const { session, state } = play();
  for (const model of SERVICES) session.admin({ type: "setLevel", model, level: 0 });
  session.admin({ type: "setLevel", model: "playStructure", level: 0 });
  session.admin({ type: "setPearls", count: SERVICES.length });
  const joy = arrivalJoyOf(state);
  for (const { id, model } of [...state.buildings].filter(({ model }) => !isAttraction(model))) {
    expect(session.dispatch({ type: "addStar", building: id }), model).toEqual(OK);
    expect(seatsOf(state, { model, level: 0 }), model).toBe(Math.round(capacityOf(model, 0) * 1.1));
  }
  expect(state.pearls.held).toBe(0);
  // Les vestiaires et la structure de jeux s'additionnent.
  session.admin({ type: "setStars", model: "playStructure", stars: 2 });
  expect(arrivalJoyOf(state)).toBe(joy + 3);

  // Un snack étoilé vend plus cher.
  session.admin({ type: "setStars", model: "snackBar", stars: MAX_STARS });
  session.dispatch({ type: "startDay" });
  session.admin({ type: "finishDay" });
  const sales = Object.values(state.today.places).reduce((sum, place) => sum + place.incomeCents, 0);
  const visits = state.today.places[state.buildings.find(({ model }) => model === "snackBar")!.id]!.visits;
  expect(visits).toBeGreaterThan(0);
  expect(sales / visits).toBeCloseTo(Math.round(snackPriceOf(state) * 1.5), 5);
});

it("chaque attraction et chaque service a une étoile qui la renforce et la décrit, sans jamais dépasser les bornes", () => {
  for (const model of [...ATTRACTIONS, ...SERVICES]) {
    expect(Object.keys(starGainOf(model)).length, model).toBeGreaterThan(0);
    for (let stars = 1; stars <= MAX_STARS; stars++) {
      for (const value of Object.values(starredEffectOf(model, stars))) expect(Number(value), model).toBeGreaterThanOrEqual(0);
      expect(describeEffect(model, stars), model).not.toMatch(/undefined|NaN|Infinity|−|-\d/);
    }
    expect(describeStarGain(model), model).not.toMatch(/undefined|NaN/);
    expect(starredEffectOf(model, 0)).toEqual({ ...NO_EFFECT, ...effectOf(model) });
  }
});

it("une nouvelle saison garde l'huître, les perles et les étoiles", () => {
  const { session, state } = play();
  session.admin({ type: "setPearls", count: 7 });
  session.admin({ type: "setStars", model: "freeFall", stars: 3 });
  session.passTime(HOUR);
  const before = structuredClone(state.pearls);
  session.admin({ type: "setSeasonBest", cents: 400 });
  expect(session.dispatch({ type: "startSeason", theme: "family" })).toEqual(OK);
  expect(state.pearls).toEqual(before);
});

it("cueillir ne change pas la suite de la journée", () => {
  const { session, state } = play();
  const { rng } = state;
  session.admin({ type: "setOyster", kind: "golden", ripe: true });
  session.dispatch({ type: "pickPearl" });
  expect(state.rng).toBe(rng);
});

it("reprend une partie de la version 30, et refuse une huître abîmée", () => {
  const { pearls, ...old } = GameSession.create(1).state;
  const { pearls: _, ...variables } = old.variables;
  expect(GameSession.load(JSON.stringify({ ...old, version: 30, variables })).state).toMatchObject({ version: 32, pearls, variables: { pearls: true } });
  for (const change of [{ leftMs: -1 }, { leftMs: RIPE_MS + 1 }, { held: 0.5 }, { kind: "x" }, { stars: { smallPool: MAX_STARS + 1 } }, { stars: { inconnu: 1 } }, { stars: null }]) {
    expect(() => GameSession.load(JSON.stringify({ ...old, pearls: { ...pearls, ...change } }))).toThrow();
  }
});
