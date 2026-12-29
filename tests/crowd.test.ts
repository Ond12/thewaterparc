import { expect, it } from "vitest";
import type { ModelId } from "../src/core/catalog.ts";
import { Crowd, MAX_PEOPLE, type Demand } from "../src/game/crowd.ts";
import { PLACES } from "../src/game/layout.ts";

function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}
const demand = (present: number, places: [ModelId, number, number, boolean?][]): Demand => ({
  present,
  places: new Map(places.map(([model, using, queue, open = true]) => [model, { using, queue, open }])),
});
function play(crowd: Crowd, seconds: number, wanted: Demand): void {
  for (let i = 0; i < seconds * 30; i++) crowd.step(1 / 30, wanted);
}

it("affiche autant de monde que le moteur, puis vide le parc", () => {
  const crowd = new Crowd(randomFrom(1));
  play(crowd, 60, demand(40, [["changingRooms", 4, 0], ["smallPool", 20, 0]]));
  expect(Math.abs(crowd.people.filter(({ doing }) => !(doing.kind === "walk" && doing.then === "leave")).length - 40)).toBeLessThanOrEqual(1);
  expect(crowd.countAt("smallPool", "use")).toBeGreaterThan(5);
  play(crowd, 120, demand(0, [["changingRooms", 0, 0], ["smallPool", 0, 0]]));
  expect(crowd.people).toHaveLength(0);
});

it("montre une file là où il y en a une, et pas ailleurs", () => {
  const crowd = new Crowd(randomFrom(2));
  play(crowd, 120, demand(70, [["changingRooms", 2, 0], ["straightSlide", 3, 15], ["largePool", 20, 0]]));
  expect(crowd.countAt("straightSlide", "queue")).toBeGreaterThan(6);
  expect(crowd.countAt("largePool", "queue")).toBeLessThan(4);
});

it("personne ne reste dans une attraction fermée", () => {
  const crowd = new Crowd(randomFrom(3));
  play(crowd, 60, demand(40, [["smallPool", 30, 5]]));
  play(crowd, 1, demand(40, [["smallPool", 0, 0, false]]));
  expect(crowd.countAt("smallPool", "use") + crowd.countAt("smallPool", "queue")).toBe(0);
});

it("un très grand parc garde un nombre de personnages limité, à des positions valides", () => {
  const crowd = new Crowd(randomFrom(4));
  play(crowd, 90, demand(3_000, PLACES.map((model) => [model, 120, 20])));
  expect(crowd.people.length).toBeLessThan(MAX_PEOPLE * 1.3);
  expect(crowd.scale).toBeGreaterThan(8);
  for (const { x, y, z } of crowd.people) expect([x, y, z].every(Number.isFinite)).toBe(true);
});
