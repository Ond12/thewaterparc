import { expect, it } from "vitest";
import { TIER_LEVELS } from "../src/game/tiers.ts";
import { PLACES } from "../src/game/layout.ts";
import { piecesOf } from "../src/showroom/painter.ts";
import { readFileSync } from "node:fs";
import { matcherOf, recolorHead } from "../src/showroom/recolor.ts";
import { STYLES } from "../src/showroom/styles.ts";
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

it("chaque palette recolore les images du jeu avec ses seules couleurs", () => {
  const png = readFileSync(new URL("../src/game/assets/menu.png", import.meta.url));
  const head = new Uint8Array(png.subarray(0, 813));
  // Sans changement, le fichier reste identique, somme de contrôle comprise.
  expect(recolorHead(head, (rgb) => rgb)).toEqual(head);
  for (const style of STYLES) {
    expect(style.colors.every((color) => /^[0-9a-f]{6}$/.test(color)), style.name).toBe(true);
    const next = recolorHead(head, matcherOf(style));
    const used = new Set(Array.from({ length: 255 }, (_, i) => Buffer.from(next.subarray(44 + i * 3, 47 + i * 3)).toString("hex")));
    expect([...used].filter((color) => !style.colors.includes(color)), style.name).toEqual([]);
    expect(used.size, style.name).toBeGreaterThan(20);
  }
});
