import { describe, expect, it } from "vitest";
import { goalOf, type GoalId } from "../src/core/goals.ts";
import { SaveError } from "../src/core/save.ts";
import { GameSession } from "../src/core/session.ts";
import { newBuilding, TICK_MS, type DeepReadonly, type GameState } from "../src/core/state.ts";

const rewardsOf = (goals: readonly GoalId[]) => goals.reduce((sum, id) => sum + goalOf(id).rewardCents, 0);

const problemOf = (text: string) => {
  try {
    GameSession.load(text);
  } catch (error) {
    if (error instanceof SaveError) return error.problem;
    throw error;
  }
  return null;
};

/** Ce que devient une partie d'avant la version 20 : un parc propre et réparé, avec une équipe pour une attraction et un service. */
const equipped = (state: DeepReadonly<GameState>) => ({
  ...state,
  staff: { lifeguard: 1, cleaner: 1, technician: 0 },
  buildings: state.buildings.map((building) => ({ ...building, cleanliness: 100, wear: 0 })),
  // Le bonus des succès n'existait pas encore.
  today: { ...state.today, bonusCents: 0, bonusRest: 0, hungry: 0 },
});

function midDay() {
  const session = GameSession.create(7);
  session.admin({ type: "setCash", cents: 450_000 });
  session.dispatch({ type: "build", model: "changingRooms" });
  session.dispatch({ type: "build", model: "straightSlide" });
  session.dispatch({ type: "upgrade", building: 2 });
  session.dispatch({ type: "startDay" });
  session.advance(600 * TICK_MS);
  return session;
}

describe("sauvegarde", () => {
  it("reprend la partie à l'identique, en pleine journée", () => {
    const original = midDay();
    const copy = GameSession.load(original.save());
    expect(copy.state).toEqual(original.state);
    for (const session of [original, copy]) session.advance(2000 * TICK_MS);
    expect(copy.save()).toBe(original.save());
  });

  it("accepte chaque phase de la journée", () => {
    const session = GameSession.create(7);
    expect(problemOf(session.save())).toBeNull();
    session.dispatch({ type: "build", model: "changingRooms" });
    session.dispatch({ type: "startDay" });
    expect(problemOf(session.save())).toBeNull();
    session.admin({ type: "finishDay" });
    expect(problemOf(session.save())).toBeNull();
  });

  it("explique pourquoi un texte est refusé", () => {
    expect(problemOf("bonjour")).toBe("unreadable");
    for (const text of ["", "{"]) expect(problemOf(text)).toBe("unreadable");
    for (const text of ["null", "[]", "3", "{}"]) expect(problemOf(text)).toBe("invalid");
    expect(problemOf(JSON.stringify({ ...midDay().state, version: 99 }))).toBe("newerVersion");
  });

  it.each([
    ["clock", { day: 0 }],
    ["clock", { tick: 1_800 }],
    ["clock", { tick: "600" }],
    ["clock", { phase: "nuit" }],
    ["clock", { phase: "preparation" }],
    ["clock", { speed: 3 }],
    ["finance", { cashCents: null }],
    ["finance", { cashCents: -1 }],
    ["variables", { queues: "oui" }],
  ] as const)("refuse une valeur abîmée : %s %o", (part, change) => {
    const state = midDay().state;
    expect(problemOf(JSON.stringify({ ...state, [part]: { ...state[part], ...change } }))).toBe("invalid");
  });

  it("reprend une partie de la version 1, avec un parc vide", () => {
    const old =
      '{"version":1,"seed":1,"rng":1,"clock":{"day":2,"tick":64,"phase":"open","speed":4},"finance":{"cashCents":-50000,"entryPriceCents":2550}}';
    const { state } = GameSession.load(old);
    expect(state).toMatchObject({ version: 31, goals: ["open", "firstDay"], buildings: [], nextBuildingId: 1, visitors: [] });
    expect(state.clock.day).toBe(2);
    // Une dette disparaît, et ce qui est déjà fait est payé.
    expect(state.finance).toEqual({ cashCents: rewardsOf(["open", "firstDay"]) });
  });

  it("reprend une partie de la version 2, en pleine journée et avec ses achats", () => {
    const old =
      '{"version":2,"seed":1,"rng":1,"clock":{"day":1,"tick":64,"phase":"open","speed":1},"finance":{"cashCents":100,"entryPriceCents":2000},"buildings":[{"id":1,"model":"changingRooms","level":2},{"id":2,"model":"wavePool","level":1}],"nextBuildingId":3}';
    const session = GameSession.load(old);
    expect(session.state.buildings.map(({ level }) => level)).toEqual([2, 1]);
    session.advance(600 * TICK_MS);
    expect(session.state.visitors.length).toBeGreaterThan(0);
  });

  it("reprend une partie de la version 3 avec toutes les variables activées", () => {
    const { variables, ...old } = midDay().state;
    const { state } = GameSession.load(JSON.stringify({ ...old, version: 3 }));
    expect(state.variables).toEqual(variables);
    expect(state.visitors).toEqual(old.visitors);
  });

  it("reprend une partie de la version 21 en gardant un seul exemplaire de chaque élément", () => {
    const { state } = midDay();
    const buildings = [
      newBuilding(1, "changingRooms", 0),
      newBuilding(2, "straightSlide", 1),
      newBuilding(3, "straightSlide", 0),
      newBuilding(4, "snackBar", 3),
      newBuilding(5, "snackBar", 3),
      newBuilding(6, "straightSlide", 4),
    ];
    const [first] = state.visitors;
    const visitors = [2, 6].map((building, i) => ({ ...first, id: i + 1, activity: { kind: "walking", building, ticksLeft: 5 } }));
    const { state: loaded } = GameSession.load(JSON.stringify({ ...state, version: 21, buildings, nextBuildingId: 7, visitors, nextVisitorId: 3 }));
    // Deux snacks de niveau 3 font 16 places : le niveau 8 en offre autant.
    expect(loaded.buildings.map(({ id, model, level }) => [id, model, level])).toEqual([
      [1, "changingRooms", 0],
      [4, "snackBar", 8],
      [6, "straightSlide", 4],
    ]);
    // Les deux toboggans en trop sont remboursés en entier : 1 494 € puis 1 494 € + 996 €.
    const rewards = rewardsOf(loaded.goals.filter((id) => !state.goals.includes(id)));
    expect(loaded.finance.cashCents - state.finance.cashCents - rewards).toBe(149_400 * 3);
    expect(loaded.visitors.map(({ activity }) => activity.kind)).toEqual(["idle", "walking"]);
  });

  it("reprend une partie de la version 10 avec l'effet de la note activé et les autres réglages gardés", () => {
    const { state } = midDay();
    const { reputation: _, ...variables } = { ...state.variables, queues: false };
    const loaded = GameSession.load(JSON.stringify({ ...state, version: 10, variables }));
    expect(loaded.state.variables).toEqual({ ...variables, reputation: true });
    expect(problemOf(JSON.stringify({ ...state, version: 10, variables: null }))).toBe("invalid");
  });

  it("reprend une partie de la version 16, quelle que soit sa difficulté", () => {
    const { state } = midDay();
    for (const difficulty of ["easy", "expert"]) {
      const loaded = GameSession.load(JSON.stringify({ ...state, version: 16, difficulty })).state;
      const cashCents = state.finance.cashCents + rewardsOf(loaded.goals);
      expect(loaded).toEqual({ ...equipped(state), goals: loaded.goals, finance: { ...state.finance, cashCents } });
    }
  });

  it("réduit les montants d'une partie de la version 14, sans toucher au parc", () => {
    const { state } = midDay();
    const day = { ...state.today, entryIncomeCents: 40_000, snackIncomeCents: 2_000, dailyCostCents: 10_000 };
    const old = {
      ...state,
      version: 14,
      finance: { cashCents: 1_234_567, snackPriceCents: 650 },
      clock: { ...state.clock, day: 2 },
      yesterday: day,
      history: [{ resultCents: -5_000, visitors: 60, rating: 4 }],
    };
    const loaded = GameSession.load(JSON.stringify(old)).state;
    expect(loaded.finance).toEqual({ cashCents: 61_728 + rewardsOf(loaded.goals) });
    expect(loaded.yesterday).toMatchObject({ entryIncomeCents: 2_000, snackIncomeCents: 100, dailyCostCents: 500 });
    expect(loaded.history).toEqual([{ resultCents: -250, visitors: 60, rating: 4 }]);
    expect(loaded.buildings).toEqual(equipped(state).buildings);
  });

  it("reprend une partie de la version 17, puis paie les objectifs déjà remplis", () => {
    const { goals, ...old } = midDay().state;
    const session = GameSession.load(JSON.stringify({ ...old, version: 17 }));
    const announced: string[] = [];
    session.on((event) => {
      if (event.type === "goalReached") announced.push(event.goal);
    });
    expect([...session.state.goals].sort()).toEqual([...goals, "lifeguard", "cleaner"].sort());
    expect(session.state.finance.cashCents).toBe(old.finance.cashCents + rewardsOf(session.state.goals));
    session.advance(TICK_MS);
    expect([...announced].sort()).toEqual([...session.state.goals].sort());
  });

  it("retire d'une partie de la version 18 tout ce qui réglait le prix du snack", () => {
    const { state } = midDay();
    const withComplaint = <T extends { complaints: object }>(item: T) => ({ ...item, complaints: { ...item.complaints, snackPrice: 3 } });
    const old = {
      ...state,
      version: 18,
      finance: { ...state.finance, snackPriceCents: 650 },
      variables: { ...state.variables, price: false },
      today: withComplaint(state.today),
      yesterday: withComplaint(state.today),
      visitors: state.visitors.map((visitor) => ({ ...withComplaint(visitor), snackBudgetCents: 80 })),
    };
    const loaded = GameSession.load(JSON.stringify(old)).state;
    const paid = loaded.goals.filter((goal) => !state.goals.includes(goal));
    const cashCents = state.finance.cashCents + rewardsOf(paid);
    expect(loaded).toEqual({ ...equipped(state), yesterday: equipped(state).today, goals: [...state.goals, ...paid], finance: { cashCents } });
  });

  it("oublie l'ancien objectif de vitesse", () => {
    const { state } = midDay();
    const old = { ...state, version: 29, goals: [...state.goals, "speed"] };
    expect(GameSession.load(JSON.stringify(old)).state.goals).toEqual(state.goals);
  });

  it.each([[0, 0], [1, 1], [16, 1], [32, 1], [64, 2]])("convertit l'ancienne vitesse x%s en x%s", (before, after) => {
    const { state } = midDay();
    const old = { ...state, version: 18, clock: { ...state.clock, speed: before } };
    expect(GameSession.load(JSON.stringify(old)).state.clock.speed).toBe(after);
    expect(problemOf(JSON.stringify({ ...old, clock: { ...old.clock, speed: 3 } }))).toBe("invalid");
  });

  it.each([[["inconnu"]], [["rooms", "rooms"]], [null]])("refuse des objectifs abîmés : %o", (goals) => {
    expect(problemOf(JSON.stringify({ ...midDay().state, goals }))).toBe("invalid");
  });

  it("refuse des visiteurs abîmés", () => {
    const { state } = midDay();
    const [first, ...others] = state.visitors;
    expect(first).toBeDefined();
    const broken = [
      { ...first, satisfaction: 101 },
      { ...first, needs: { ...first!.needs, fun: null } },
      { ...first, activity: { kind: "vole" } },
      { ...first, activity: { kind: "using", building: 99, ticksLeft: 5 } },
      { ...first, activity: { kind: "leaving" } },
      { ...first, complaints: {} },
      { ...first, id: 9_999 },
    ];
    for (const visitor of broken) {
      expect(problemOf(JSON.stringify({ ...state, visitors: [visitor, ...others] }))).toBe("invalid");
    }
    expect(problemOf(JSON.stringify({ ...state, today: { ...state.today, arrivals: -1 } }))).toBe("invalid");
    expect(problemOf(JSON.stringify({ ...state, clock: { ...state.clock, tick: 1_800, phase: "report" } }))).toBe("invalid");
  });

  it("donne une équipe à la taille d'un parc d'avant la version 20", () => {
    const { staff: _, ...state } = midDay().state;
    const old = {
      ...state,
      version: 19,
      buildings: state.buildings.map(({ id, model, level }) => ({ id, model, level })),
      today: { ...state.today, staff: undefined, work: undefined },
    };
    const session = GameSession.load(JSON.stringify(old));
    expect(session.state.staff).toEqual({ lifeguard: 1, cleaner: 1, technician: 0 });
    session.admin({ type: "finishDay" });
    expect(problemOf(session.save())).toBeNull();
  });

  it.each([
    ["staff", { lifeguard: -1, cleaner: 0, technician: 0 }],
    ["staff", { lifeguard: 0, cleaner: 0 }],
    ["buildings", [{ id: 1, model: "toilets", level: 0, cleanliness: 101, tooDirty: false, wear: 0, repairTicks: null }]],
    ["buildings", [{ id: 1, model: "toilets", level: 0, cleanliness: 50, tooDirty: false, wear: 0, repairTicks: 10 }]],
  ])("refuse un personnel ou un état abîmé : %s %o", (part, value) => {
    expect(problemOf(JSON.stringify({ ...GameSession.create(1).state, nextBuildingId: 2, [part]: value }))).toBe("invalid");
  });

  const slide = newBuilding(1, "straightSlide", 1);
  it.each([
    ["liste absente", undefined, 2],
    ["modèle inconnu", [{ ...slide, model: "toString" }], 2],
    ["niveau trop haut", [{ ...slide, level: 91 }], 2],
    ["deux fois le même modèle", [slide, { ...slide, id: slide.id + 1 }], slide.id + 2],
    ["niveau négatif", [{ ...slide, level: -1 }], 2],
    ["numéro en double", [slide, slide], 2],
    ["prochain numéro déjà pris", [slide], 1],
  ])("refuse un parc abîmé : %s", (_, buildings, nextBuildingId) => {
    expect(problemOf(JSON.stringify({ ...midDay().state, buildings, nextBuildingId }))).toBe("invalid");
  });
});
