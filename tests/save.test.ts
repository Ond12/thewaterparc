import { describe, expect, it } from "vitest";
import { SaveError } from "../src/core/save.ts";
import { GameSession } from "../src/core/session.ts";

const problemOf = (text: string) => {
  try {
    GameSession.load(text);
  } catch (error) {
    if (error instanceof SaveError) return error.problem;
    throw error;
  }
  return null;
};

function midDay() {
  const session = GameSession.create(7);
  session.dispatch({ type: "startDay" });
  session.advance(60_000);
  session.dispatch({ type: "setPrice", item: "entry", cents: 1_550 });
  return session;
}

describe("sauvegarde", () => {
  it("reprend la partie à l'identique, en pleine journée", () => {
    const original = midDay();
    const copy = GameSession.load(original.save());
    expect(copy.state).toEqual(original.state);
    for (const session of [original, copy]) session.advance(200_000);
    expect(copy.save()).toBe(original.save());
  });

  it("accepte chaque phase de la journée", () => {
    const session = GameSession.create(7);
    expect(problemOf(session.save())).toBeNull();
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
    ["finance", { entryPriceCents: -1 }],
  ] as const)("refuse une valeur abîmée : %s %o", (part, change) => {
    const state = midDay().state;
    expect(problemOf(JSON.stringify({ ...state, [part]: { ...state[part], ...change } }))).toBe("invalid");
  });
});
