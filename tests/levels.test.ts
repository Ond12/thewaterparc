import { expect, it } from "vitest";
import { TIER_LEVELS, tierOf } from "../src/game/art/levels.ts";

it("un emplacement gagne une décoration à chaque seuil, et la garde ensuite", () => {
  expect(tierOf(0)).toBe(0);
  TIER_LEVELS.forEach((level, i) => {
    expect(tierOf(level - 1)).toBe(i);
    expect(tierOf(level)).toBe(i + 1);
  });
  expect(tierOf(70)).toBe(TIER_LEVELS.length);
});
