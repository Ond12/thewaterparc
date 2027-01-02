/** Aperçu rapide des bâtiments, sans refaire les images du jeu : `npm run apercu -- fichier.png modèles niveaux [temps]`. */
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import type { ModelId } from "../src/core/catalog.ts";
import { drawBuilding, MODELS } from "../src/game/art/attractions.ts";
import { Baker, newPicture } from "../src/game/art/baker.ts";
import { playAreaOf } from "../src/game/fun.ts";
import { GROWTH, LOTS } from "../src/game/layout.ts";

const [out = "apercu.png", names = "", levels = "0,10,20", time = "0.25"] = process.argv.slice(2);
const cells = (names ? (names.split(",") as ModelId[]) : MODELS).map((model) =>
  levels.split(",").map(Number).map((level) => {
    const { w, d } = LOTS[model];
    const baker = new Baker(w, d, playAreaOf(model, level).height, 1, GROWTH[model]);
    drawBuilding(baker, Number(time), model, level);
    const slices = baker.finish().sort((a, b) => (a.row ?? -9) - (b.row ?? -9));
    const [left, top] = [Math.min(...slices.map(({ x }) => x)), Math.min(...slices.map(({ y }) => y))];
    return { slices, left, top, width: Math.max(...slices.map(({ x, image }) => x + image.width)) - left, height: Math.max(...slices.map(({ y, image }) => y + image.height)) - top };
  }),
);
const width = Math.max(...cells.map((row) => row.reduce((sum, cell) => sum + cell.width, 0)));
const heights = cells.map((row) => Math.max(...row.map((cell) => cell.height)));
const sheet = newPicture(width, heights.reduce((a, b) => a + b, 0));
for (let i = 0; i < sheet.data.length; i += 4) sheet.data.set([112, 178, 70, 255], i);
let y0 = 0;
cells.forEach((row, r) => {
  let x0 = 0;
  for (const { slices, left, top, width: w, height: h } of row) {
    for (const { x, y, image } of slices)
      for (let i = 0; i < image.width * image.height; i++) {
        const alpha = image.data[i * 4 + 3]! / 255;
        if (!alpha) continue;
        const at = ((y0 + heights[r]! - h + y - top + Math.floor(i / image.width)) * width + x0 + x - left + (i % image.width)) * 4;
        for (let k = 0; k < 3; k++) sheet.data[at + k] = sheet.data[at + k]! * (1 - alpha) + image.data[i * 4 + k]! * alpha;
      }
    x0 += w;
  }
  y0 += heights[r]!;
});
const lines = Buffer.alloc((width * 3 + 1) * sheet.height);
for (let y = 0; y < sheet.height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < 3; k++) lines[y * (width * 3 + 1) + 1 + x * 3 + k] = sheet.data[(y * width + x) * 4 + k]!;
const crcOf = (part: Buffer) => {
  let crc = -1;
  for (const byte of part) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return ~crc >>> 0;
};
const chunk = (type: string, body: Buffer) => {
  const part = Buffer.concat([Buffer.from(type), body]);
  const [size, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(body.length);
  check.writeUInt32BE(crcOf(part));
  return Buffer.concat([size, part, check]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(sheet.height, 4);
header.set([8, 2, 0, 0, 0], 8);
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(lines)), chunk("IEND", Buffer.alloc(0))]));
