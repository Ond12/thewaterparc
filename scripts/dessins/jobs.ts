/** Les dessins à fabriquer, et leur rendu en vraies couleurs. Tourne dans chaque cœur de la machine. */
import type { ModelId } from "../../src/core/catalog.ts";
import { drawBuilding, drawEmptyLot, MODELS } from "../../src/game/art/attractions.ts";
import { Baker, type Slice } from "../../src/game/art/baker.ts";
import { TILE_H, TILE_W, TILE_Z } from "../../src/game/art/geometry.ts";
import { drawBlimp } from "../../src/game/art/levels.ts";
import { PROPS } from "../../src/game/art/scenery.ts";
import type { BakedPiece } from "../../src/game/atlas.ts";
import { playAreaOf } from "../../src/game/fun.ts";
import { GROWTH, LOTS } from "../../src/game/layout.ts";
import { TIER_LEVELS } from "../../src/game/tiers.ts";
import { layersOf, piecesOf, Store, type Box, type Indexed, type Layers } from "./pixels.ts";

export const FRAMES = 8;
/** La houle avance loin d'une image à l'autre : il lui en faut plus pour que le fondu soit propre. */
const WAVE_FRAMES = 24;
/** Leur eau est au-dessus du sol. */
const RAISED_WATER = ["jacuzzi"];
export const CARD = { width: 176, height: 120 };
/** Premier niveau de chaque étape de dessin. */
export const STAGE_LEVELS = [0, ...TIER_LEVELS];

/** Toutes les étapes d'un bâtiment sont dessinées dans le même espace : ce qui ne change pas tombe sur les mêmes pixels. */
const tallest = (model: ModelId) => Math.max(...STAGE_LEVELS.map((level) => playAreaOf(model, level).height));
function bake(model: ModelId, level: number, t: number): Baker {
  const { w, d } = LOTS[model];
  const baker = new Baker(w, d, tallest(model), 1, GROWTH[model]);
  drawBuilding(baker, t, model, level);
  return baker;
}

export type Still = { key: string; slices: Slice[] };
/** Dessins sans animation, vignettes, et quelques étapes des bâtiments pour choisir la palette. */
export const stills: { key: string; draw: () => Slice[] }[] = [];
const still = (key: string, w: number, d: number, height: number, draw: (b: Baker) => void, scale = 1) =>
  stills.push({ key, draw: () => {
    const baker = new Baker(w, d, height, scale);
    draw(baker);
    return baker.finish();
  } });
for (const size of new Set(MODELS.map((model) => `${LOTS[model].w}-${LOTS[model].d}`))) {
  const [w = 0, d = 0] = size.split("-").map(Number);
  still(`lot-${size}`, w, d, 1.6, (b) => drawEmptyLot(b, w, d));
}
for (const [id, { w = 1, d = 1, height, draw }] of Object.entries(PROPS)) still(`prop-${id}`, w, d, height, draw);
still("blimp", 4, 2, 2.2, drawBlimp);
for (const model of MODELS) {
  const { w, d } = LOTS[model];
  const { height } = playAreaOf(model, 0);
  const scale = Math.min((CARD.width - 6) / (((w + d) * TILE_W) / 2), (CARD.height - 6) / (((w + d) * TILE_H) / 2 + height * TILE_Z * 0.72));
  still(`card-${model}`, w, d, height, (b) => drawBuilding(b, 0.25, model, 0), scale);
  for (const level of [0, 12, 20]) stills.push({ key: `sample-${model}-${level}`, draw: () => bake(model, level, 0).finish() });
}

export type Building = { model: ModelId; images: Indexed[]; stages: BakedPiece[][] };
/** Toutes les étapes d'un bâtiment. */
export function buildingOf(model: ModelId): Building {
  const store = new Store();
  const stages: BakedPiece[][] = [];
  const count = model === "wavePool" ? WAVE_FRAMES : FRAMES;
  const { left, right, back } = GROWTH[model];
  const { w, d } = LOTS[model];
  const height = tallest(model);
  const box: Box = { left: -(d + 2 + left) * 32 - 16, top: -Math.ceil((height + 1) * TILE_Z + (left + back + 2) * 16) - 16, width: 0, height: 0 };
  // Mêmes bornes que Baker, un peu plus larges.
  box.width = (w + 2 + right + back) * 32 + Math.ceil(height * 40) + 32 - box.left;
  box.height = (w + d + 4 + right) * 16 + 32 - box.top;
  let before: { layers: Layers; pieces: BakedPiece[] } | null = null;
  let last: Baker | null = null;
  for (const level of STAGE_LEVELS) {
    const first = bake(model, level, 0);
    const frames = [first.finish(last)];
    for (let i = 1; i < count; i++) frames.push(bake(model, level, i / count).finish(first));
    last = first;
    const layers = layersOf(frames, box, FRAMES, RAISED_WATER.includes(model));
    const pieces: BakedPiece[] = piecesOf(layers, box, store, before);
    before = { layers, pieces };
    stages.push(pieces);
  }
  return { model, images: store.images, stages };
}
/** Les plus longs d'abord, pour que tous les cœurs finissent en même temps. */
export const BUILDINGS: ModelId[] = [...MODELS].sort((a, b) => weight(b) - weight(a));
function weight(model: ModelId): number {
  const { w, d } = LOTS[model];
  return w * d * tallest(model) * (model === "wavePool" ? 3 : 1);
}
