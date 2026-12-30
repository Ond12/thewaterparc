import { expect, it } from "vitest";
import atlas from "../src/game/assets/atlas.json";
import { BUFFS } from "../src/core/buffs.ts";
import { BUFF_COLORS, BUFF_ICONS } from "../src/game/buffIcons.ts";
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

it("tout ce que le jeu affiche a été dessiné (sinon : npm run dessins, ou npm run icones)", () => {
  const needed = [
    ...PLACES.flatMap((model) => [`lot-${LOTS[model].w}-${LOTS[model].d}`, `${model}-0`, ...TIER_LEVELS.map((_, i) => `${model}-${i + 1}`)]),
    ...sceneryPlan().map(({ id }) => `prop-${id}`),
    "blimp",
  ];
  expect(needed.filter((key) => !sprites[key]?.length)).toEqual([]);
  const people = atlas.people as Record<string, number>;
  for (let look = 0; look < LOOKS; look++) for (const pose of POSES) expect(atlas.images[people[personFrame(look, pose)]!]).toBeDefined();
  const ui = atlas.ui.images as Record<string, number[]>;
  expect([...PLACES, ...Object.keys(CATEGORIES)].filter((id) => !ui[id])).toEqual([]);
});

it("chaque buff a une icône de 9 pixels sur 9, dans des couleurs connues", () => {
  expect(Object.keys(BUFF_ICONS).sort()).toEqual([...BUFFS, "modelPark"].sort());
  for (const [id, lines] of Object.entries(BUFF_ICONS)) {
    expect(lines.map(({ length }) => length), id).toEqual(Array(9).fill(9));
    expect([...lines.join("")].filter((letter) => letter !== "." && !BUFF_COLORS[letter]), id).toEqual([]);
  }
});
