import { expect, it } from "vitest";
import { TIER_LEVELS } from "../src/game/tiers.ts";
import { PLACES } from "../src/game/layout.ts";
import { piecesOf } from "../src/showroom/painter.ts";
import { readNote } from "../src/showroom/notes.ts";
import { lookOf, STAGES, stageOf } from "../src/showroom/stages.ts";

it("décrit chaque changement de dessin", () => {
  for (const model of PLACES) for (const stage of STAGES.keys()) expect(lookOf(model, stage), `${model}, étape ${stage}`).toMatch(/\.$/);
  expect(STAGES.map(stageOf)).toEqual(STAGES.map((_, i) => i));
  expect(stageOf(TIER_LEVELS.at(-1)! + 30)).toBe(STAGES.length - 1);
});

it("a un dessin pour chaque élément à chaque étape", () => {
  for (const model of PLACES) {
    const seen = STAGES.map((_, stage) => JSON.stringify(piecesOf(model, stage)));
    expect(new Set(seen).size, model).toBe(STAGES.length);
  }
});

it("lit un commentaire sans lui faire confiance", () => {
  const good = { model: "snackBar", fromLevel: 6, spot: { x: -3, y: 40 }, text: "Plus grand", createdAt: 5, done: false, answer: "" };
  expect(readNote("a", good)).toEqual({ id: "a", ...good });
  expect(readNote("a", { ...good, fromLevel: 4, spot: { x: "1" } })).toMatchObject({ fromLevel: null, spot: null });
  expect(readNote("a", { ...good, model: "inconnu" })).toBeNull();
  expect(readNote("a", undefined)).toBeNull();
});
