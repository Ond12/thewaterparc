import { expect, it } from "vitest";
import type { ModelId } from "../src/core/catalog.ts";
import { debuffsOf, type Debuff } from "../src/core/debuffs.ts";
import { GameSession } from "../src/core/session.ts";
import type { Building } from "../src/core/state.ts";
import { describeDebuff } from "../src/text/fr.ts";
import { startWithoutGoals } from "./helpers.ts";

const UNGUARDED: Debuff = { kind: "unguarded", visitorsLostPercent: 30 };

function park(...models: ModelId[]) {
  const session = startWithoutGoals(3);
  session.admin({ type: "setCash", cents: 100_000_000 });
  for (const model of ["changingRooms", ...models] as ModelId[]) session.dispatch({ type: "build", model });
  return session;
}

const kindsOf = (session: GameSession) => [...debuffsOf(session.state).values()].map((list) => list.map(({ kind }) => kind));

/** Le même parc, avec un élément changé. */
function changed(session: GameSession, id: number, change: Partial<Building>) {
  const buildings = session.state.buildings.map((building) => (building.id === id ? { ...building, ...change } : building));
  return GameSession.load(JSON.stringify({ ...session.state, buildings }));
}

it("signale les attractions sans surveillance, jusqu'à l'embauche d'un maître-nageur", () => {
  const session = park("paddlingPool", "straightSlide");
  expect([...debuffsOf(session.state)]).toEqual([[1, []], [2, [UNGUARDED]], [3, [UNGUARDED]]]);
  session.dispatch({ type: "hire", job: "lifeguard" });
  expect(kindsOf(session)).toEqual([[], ["unguarded"], []]);
  session.admin({ type: "setVariable", variable: "lifeguards", on: false });
  expect(kindsOf(session)).toEqual([[], [], []]);
});

it("ne signale que le meilleur de deux exemplaires, le seul qui attire du monde", () => {
  const session = park("paddlingPool", "paddlingPool");
  expect(kindsOf(session)).toEqual([[], ["unguarded"], []]);
  session.dispatch({ type: "upgrade", building: 3 });
  expect(kindsOf(session)).toEqual([[], [], ["unguarded"]]);
});

it("signale la saleté sous 60, puis la fermeture, et la panne en premier", () => {
  const session = park("paddlingPool");
  session.dispatch({ type: "hire", job: "lifeguard" });
  expect(kindsOf(changed(session, 2, { cleanliness: 60 }))[1]).toEqual([]);
  expect(kindsOf(changed(session, 2, { cleanliness: 59 }))[1]).toEqual(["dirty"]);
  expect(kindsOf(changed(session, 2, { cleanliness: 20, tooDirty: true }))[1]).toEqual(["tooDirty"]);
  expect(kindsOf(changed(session, 2, { cleanliness: 20, tooDirty: true, repairTicks: 50 }))[1]).toEqual(["broken", "tooDirty"]);
});

it("ne perd ses visiteurs que si aucun exemplaire n'est ouvert", () => {
  const session = park("paddlingPool", "paddlingPool");
  const broken = changed(session, 2, { repairTicks: 50 });
  expect(debuffsOf(broken.state).get(2)).toContainEqual({ kind: "broken", losesVisitors: false });
  expect(debuffsOf(changed(broken, 3, { repairTicks: 50 }).state).get(2)).toContainEqual({ kind: "broken", losesVisitors: true });
});

it("dit l'effet de chaque malus", () => {
  const debuffs: Debuff[] = [
    UNGUARDED,
    { kind: "broken", losesVisitors: true },
    { kind: "tooDirty", losesVisitors: false },
    { kind: "dirty", satisfactionLoss: 4 },
  ];
  expect(debuffs.map((debuff) => describeDebuff(debuff).replaceAll("\u00a0", " "))).toEqual([
    "Sans surveillance : −30 % de visiteurs",
    "En panne : fermé, n'attire plus personne",
    "Trop sale : fermé",
    "Sale : −4 de satisfaction par visite",
  ]);
});
