/**
 * Redessine seulement les icônes de l'interface (src/game/art/icons.ts), avec la palette du dernier `npm run dessins` : `npm run icones`.
 * Les vignettes des bâtiments sont reprises telles quelles.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { Atlas } from "../src/game/atlas.ts";
import { MODELS } from "../src/game/art/attractions.ts";
import { drawIcons } from "./dessins/icons.ts";
import { index, labOf, usePalette, type Indexed } from "./dessins/pixels.ts";
import { pack, pngOf, readPng } from "./dessins/sheets.ts";

const OUT = new URL("../src/game/assets/", import.meta.url);
const atlas = JSON.parse(readFileSync(new URL("atlas.json", OUT), "utf8")) as Atlas;
const { image: menu, palette } = readPng(readFileSync(new URL("menu.png", OUT)));
usePalette(palette.map((rgb) => labOf(...rgb)));

const images = new Map<string, Indexed>();
for (const model of MODELS) {
  const [x = 0, y = 0, width = 0, height = 0] = atlas.ui.images[model]!;
  const data = new Uint8Array(width * height);
  for (let line = 0; line < height; line++) data.set(menu.data.subarray((y + line) * menu.width + x, (y + line) * menu.width + x + width), line * width);
  images.set(model, { width, height, data });
}
for (const [id, icon] of drawIcons()) images.set(id, index(icon, 0, 0));

const { sheets, places } = pack([...images.values()], menu.width);
const sheet = sheets[0]!;
atlas.ui = { width: sheet.width, height: sheet.height, images: Object.fromEntries([...images.keys()].map((id, i) => [id, places[i]!.slice(1)])) };
writeFileSync(new URL("menu.png", OUT), pngOf(sheet, palette));
writeFileSync(new URL("atlas.json", OUT), JSON.stringify(atlas));
console.log(`${images.size} images, ${sheet.width}×${sheet.height}`);
