import { expect, it } from "vitest";
import atlas from "../src/game/assets/atlas.json";
import { BUFF_ICONS } from "../src/game/buffIcons.ts";
import { LOTS, PLACES } from "../src/game/layout.ts";
import { LOOKS, personFrame, POSES } from "../src/game/looks.ts";
import { STAT_ICONS } from "../src/game/teamIcons.ts";
import { PIXEL_COLORS, PIXEL_ICONS } from "../src/game/pixelIcons.ts";
import { sceneryPlan } from "../src/game/plan.ts";
import { CATEGORIES } from "../src/game/shop.ts";
import { TROUBLE_ICONS } from "../src/game/stateIcons.ts";
import { TIER_LEVELS } from "../src/game/tiers.ts";

const sprites = atlas.sprites as Record<string, unknown[]>;

it("chaque attraction et service est dans un seul rayon de la boutique", () => {
  const sold = Object.values(CATEGORIES).flatMap(({ models }) => [...models]);
  expect(sold.sort()).toEqual([...PLACES].sort());
});

it("tout ce que le jeu affiche a été dessiné (sinon : npm run dessins)", () => {
  const needed = [
    ...PLACES.flatMap((model) => [`lot-${LOTS[model].w}-${LOTS[model].d}`, `${model}-0`, ...TIER_LEVELS.map((_, i) => `${model}-${i + 1}`)]),
    ...sceneryPlan().map(({ id }) => `prop-${id}`),
    "blimp",
  ];
  expect(needed.filter((key) => !sprites[key]?.length)).toEqual([]);
  const people = atlas.people as Record<string, number>;
  for (let look = 0; look < LOOKS; look++) for (const pose of POSES) expect(atlas.images[people[personFrame(look, pose)]!]).toBeDefined();
  const ui = atlas.ui.images as Record<string, number[]>;
  expect(PLACES.filter((id) => !ui[id])).toEqual([]);
});

it.each([["menus", PIXEL_ICONS, 14], ["buffs", BUFF_ICONS, 9], ["états", TROUBLE_ICONS, 9], ["stats", STAT_ICONS, 9]] as const)("les icônes des %s ont la bonne taille et des couleurs connues", (_name, icons, size) => {
  for (const [id, lines] of Object.entries(icons)) {
    expect(lines.map(({ length }) => length), id).toEqual(Array(size).fill(size));
    expect([...lines.join("")].filter((letter) => letter !== "." && !PIXEL_COLORS[letter]), id).toEqual([]);
  }
});
