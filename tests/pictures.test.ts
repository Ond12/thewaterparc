import { expect, it } from "vitest";
import atlas from "../src/game/assets/atlas.json";
import { LOTS, PLACES } from "../src/game/layout.ts";
import { LOOKS, personFrame, POSES } from "../src/game/looks.ts";
import { sceneryPlan } from "../src/game/plan.ts";
import { CATEGORIES } from "../src/game/shop.ts";
import { TIER_LEVELS } from "../src/game/tiers.ts";

const sprites = atlas.sprites as Record<string, unknown[]>;

it("chaque attraction et service est dans un seul rayon de la boutique", () => {
  const sold = Object.values(CATEGORIES).flatMap(({ models }) => [...models]);
  expect(sold.sort()).toEqual([...PLACES].sort());
});

it("tout ce que le jeu affiche a été dessiné (sinon : npm run dessins)", () => {
  const needed = [
    ...PLACES.flatMap((model) => [model, `lot-${LOTS[model].w}-${LOTS[model].d}`, ...TIER_LEVELS.map((_, i) => `deco-${LOTS[model].w}-${LOTS[model].d}-${i + 1}`)]),
    ...sceneryPlan().map(({ id }) => `prop-${id}`),
    "blimp",
  ];
  expect(needed.filter((key) => !sprites[key]?.length)).toEqual([]);
  const people = atlas.people as Record<string, number>;
  for (let look = 0; look < LOOKS; look++) for (const pose of POSES) expect(atlas.images[people[personFrame(look, pose)]!]).toBeDefined();
  const ui = atlas.ui.images as Record<string, number[]>;
  expect([...PLACES, ...Object.keys(CATEGORIES)].filter((id) => !ui[id])).toEqual([]);
});
