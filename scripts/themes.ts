/** Dessine les thèmes proposés dans le showroom : `npm run themes` pour tous, ou `npm run themes -- japon`. */
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { bakeTheme, THEMES } from "../src/showroom/themes/index.ts";
import { chunk } from "./dessins/sheets.ts";

const wanted = process.argv.slice(2);
const folder = new URL("../src/showroom/themes/images/", import.meta.url);
mkdirSync(folder, { recursive: true });
for (const theme of THEMES.filter(({ id }) => !wanted.length || wanted.includes(id))) {
  const slices = bakeTheme(theme).sort((a, b) => (a.row ?? -99) - (b.row ?? -99));
  const [left, top] = [Math.min(...slices.map(({ x }) => x)), Math.min(...slices.map(({ y }) => y))];
  const width = Math.max(...slices.map(({ x, image }) => x + image.width)) - left;
  const height = Math.max(...slices.map(({ y, image }) => y + image.height)) - top;
  const lines = Buffer.alloc((width * 4 + 1) * height);
  for (const { x, y, image } of slices)
    for (let i = 0; i < image.width * image.height; i++) {
      // L'ombre qui dépasse du socle n'est pas gardée.
      if (image.data[i * 4 + 3] !== 255) continue;
      lines.set(image.data.subarray(i * 4, i * 4 + 4), (y - top + Math.floor(i / image.width)) * (width * 4 + 1) + 1 + (x - left + (i % image.width)) * 4);
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  writeFileSync(new URL(`${theme.id}.png`, folder), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(lines, { level: 9 })), chunk("IEND", new Uint8Array())]));
  console.log(`${theme.name} : ${width} × ${height}`);
}
