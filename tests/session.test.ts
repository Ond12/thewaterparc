import { describe, expect, it } from "vitest";
import type { GameEvent } from "../src/core/events.ts";
import { GameSession } from "../src/core/session.ts";
import { TICKS_PER_DAY, type Speed } from "../src/core/state.ts";

const DAY_MS = 180_000;

function openPark() {
  const session = GameSession.create(42, "easy");
  const events: GameEvent[] = [];
  session.dispatch({ type: "build", model: "changingRooms" });
  session.on((event) => events.push(event));
  session.dispatch({ type: "startDay" });
  return { session, events };
}

describe("nouvelle partie", () => {
  it("commence au jour 1, parc fermé, avec 20 000 €", () => {
    const { clock, finance } = GameSession.create(42, "easy").state;
    expect(clock).toEqual({ day: 1, tick: 0, phase: "preparation", speed: 1 });
    expect(finance).toEqual({ cashCents: 2_000_000, snackPriceCents: 500 });
  });

  it.each([-1, 1.5, NaN, 2 ** 32])("refuse la graine %s", (seed) => {
    expect(() => GameSession.create(seed)).toThrow(RangeError);
  });
});

describe("horloge", () => {
  it("n'avance pas tant que le parc est fermé", () => {
    const session = GameSession.create(42, "easy");
    session.advance(DAY_MS);
    expect(session.state.clock.tick).toBe(0);
  });

  it("termine une journée en 3 minutes à vitesse normale", () => {
    const { session, events } = openPark();
    session.advance(DAY_MS - 1);
    expect(session.state.clock.phase).toBe("open");
    session.advance(1);
    expect(session.state.clock).toMatchObject({ day: 1, tick: TICKS_PER_DAY, phase: "report" });
    expect(events).toEqual([
      { type: "dayStarted", day: 1 },
      {
        type: "dayEnded",
        report: { day: 1, visitors: 0, averageRating: null, mainComplaint: null, incomeCents: 0, dailyCostCents: 0, fullCostCents: 3_600 },
      },
    ]);
  });

  it.each([2, 4, 8, 16, 32, 64] as const)("va %s fois plus vite", (speed) => {
    const { session } = openPark();
    session.dispatch({ type: "setSpeed", speed });
    session.advance(1_000);
    expect(session.state.clock.tick).toBe(10 * speed);
  });

  it("s'arrête en pause et accepte toujours les commandes", () => {
    const { session } = openPark();
    session.dispatch({ type: "setSpeed", speed: 0 });
    session.advance(10_000);
    expect(session.state.clock.tick).toBe(0);
    expect(session.dispatch({ type: "setSnackPrice", cents: 700 })).toEqual({ ok: true });
  });

  it("donne le même résultat quel que soit le découpage du temps", () => {
    const whole = openPark().session;
    const slices = openPark().session;
    whole.advance(16_000);
    for (let i = 0; i < 1_000; i++) slices.advance(16);
    expect(slices.save()).toBe(whole.save());
  });

  it("attend le lancement du jour suivant, sans garder de temps en trop", () => {
    const { session } = openPark();
    session.advance(DAY_MS * 3 + 50);
    expect(session.state.clock.day).toBe(1);
    session.dispatch({ type: "startDay" });
    expect(session.state.clock).toMatchObject({ day: 2, tick: 0, phase: "open" });
    session.advance(99);
    expect(session.state.clock.tick).toBe(0);
  });

  it.each([-1, NaN, Infinity])("refuse la durée %s", (ms) => {
    expect(() => openPark().session.advance(ms)).toThrow(RangeError);
  });
});

describe("commandes", () => {
  it("refuse d'ouvrir un parc déjà ouvert", () => {
    expect(openPark().session.dispatch({ type: "startDay" })).toEqual({ ok: false, reason: "alreadyOpen" });
  });

  it("refuse une vitesse ou un prix invalide sans rien changer", () => {
    const { session } = openPark();
    const before = session.save();
    expect(session.dispatch({ type: "setSpeed", speed: 3 as Speed })).toEqual({ ok: false, reason: "invalidSpeed" });
    for (const cents of [-1, 0.5, NaN]) {
      expect(session.dispatch({ type: "setSnackPrice", cents })).toEqual({ ok: false, reason: "invalidAmount" });
    }
    expect(session.save()).toBe(before);
  });
});

describe("commandes d'administration", () => {
  it("fixe la trésorerie, jamais négative", () => {
    const { session } = openPark();
    expect(session.admin({ type: "setCash", cents: 100 })).toEqual({ ok: true });
    expect(session.admin({ type: "setCash", cents: -100 })).toEqual({ ok: false, reason: "invalidAmount" });
    expect(session.state.finance.cashCents).toBe(100);
  });

  it("finit la journée comme si le temps avait passé, même en pause", () => {
    const played = openPark();
    const skipped = openPark();
    for (const { session } of [played, skipped]) session.advance(5_050);
    played.session.advance(DAY_MS);
    expect(skipped.session.admin({ type: "finishDay" })).toEqual({ ok: true });
    expect(skipped.session.save()).toBe(played.session.save());
    expect(skipped.events).toEqual(played.events);
    expect(skipped.session.admin({ type: "finishDay" })).toEqual({ ok: false, reason: "notOpen" });

    const paused = openPark().session;
    paused.dispatch({ type: "setSpeed", speed: 0 });
    paused.admin({ type: "finishDay" });
    expect(paused.state.clock.phase).toBe("report");
  });
});

describe("événements", () => {
  it("arrivent quand l'état est à jour, et l'écoute peut s'arrêter", () => {
    const session = GameSession.create(42, "easy");
    session.dispatch({ type: "build", model: "changingRooms" });
    const phases: string[] = [];
    const stop = session.on(() => phases.push(session.state.clock.phase));
    session.dispatch({ type: "startDay" });
    stop();
    session.admin({ type: "finishDay" });
    expect(phases).toEqual(["open"]);
  });
});
