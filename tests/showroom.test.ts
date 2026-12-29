import { expect, it } from "vitest";
import { TIER_LEVELS } from "../src/game/tiers.ts";
import { PLACES } from "../src/game/layout.ts";
import { piecesOf } from "../src/showroom/painter.ts";
import { LOOKS_ADDED, STAGES, stageOf } from "../src/showroom/stages.ts";

it("décrit chaque changement de dessin", () => {
  expect(LOOKS_ADDED).toHaveLength(STAGES.length);
  expect(STAGES.map(stageOf)).toEqual(STAGES.map((_, i) => i));
  expect(stageOf(TIER_LEVELS.at(-1)! + 30)).toBe(STAGES.length - 1);
});

it("a un dessin pour chaque élément à chaque étape", () => {
  for (const model of PLACES) {
    const seen = STAGES.map((_, stage) => JSON.stringify(piecesOf(model, stage)));
    expect(new Set(seen).size, model).toBe(STAGES.length);
  }
});
