/** Rangement des images dans des planches, et fichiers PNG. */
import { deflateSync, inflateSync } from "node:zlib";
import { SHADOW } from "../../src/game/art/baker.ts";
import type { Lab } from "../../src/game/art/lab.ts";
import type { Indexed } from "./pixels.ts";

export function pack(list: readonly Indexed[], size: number): { sheets: Indexed[]; places: number[][] } {
  const places: number[][] = [];
  const order = list.map((_, i) => i).sort((a, b) => list[b]!.height - list[a]!.height || list[b]!.width - list[a]!.width);
  const sheets: { shelves: { y: number; height: number; x: number }[]; bottom: number }[] = [];
  for (const i of order) {
    const { width, height } = list[i]!;
    let place: number[] | null = null;
    for (const [s, sheet] of sheets.entries()) {
      const shelf = sheet.shelves.find((item) => item.height >= height && item.x + width <= size);
      if (shelf) {
        place = [s, shelf.x, shelf.y];
        shelf.x += width + 1;
      } else if (sheet.bottom + height <= size) {
        place = [s, 0, sheet.bottom];
        sheet.shelves.push({ y: sheet.bottom, height, x: width + 1 });
        sheet.bottom += height + 1;
      }
      if (place) break;
    }
    if (!place) {
      place = [sheets.length, 0, 0];
      sheets.push({ shelves: [{ y: 0, height, x: width + 1 }], bottom: height + 1 });
    }
    places[i] = [...place, width, height];
  }
  const drawn = sheets.map(({ bottom }): Indexed => ({ width: size, height: Math.min(size, bottom), data: new Uint8Array(size * Math.min(size, bottom)) }));
  list.forEach(({ width, height, data }, i) => {
    const [s = 0, x = 0, y = 0] = places[i]!;
    for (let line = 0; line < height; line++) drawn[s]!.data.set(data.subarray(line * width, (line + 1) * width), (y + line) * size + x);
  });
  return { sheets: drawn, places };
}

const TABLE = Int32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
export function chunk(type: string, body: Uint8Array): Buffer {
  const part = Buffer.concat([Buffer.from(type, "latin1"), body]);
  let crc = -1;
  for (const byte of part) crc = TABLE[(crc ^ byte) & 255]! ^ (crc >>> 8);
  const [size, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(body.length);
  check.writeUInt32BE(~crc >>> 0);
  return Buffer.concat([size, part, check]);
}
/** Un PNG à palette. La couleur 0 est transparente, la 1 est l'ombre. */
export function pngOf({ width, height, data }: Indexed, palette: readonly Lab[]): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 3, 0, 0, 0], 8);
  const lines = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) lines.set(data.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("PLTE", Uint8Array.from([0, 0, 0, ...SHADOW.slice(0, 3), ...palette.flat()])),
    chunk("tRNS", Uint8Array.from([0, SHADOW[3]])),
    chunk("IDAT", deflateSync(lines, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}

/** Relit une image écrite par `pngOf`, avec sa palette. Ne lit pas les autres PNG. */
export function readPng(file: Buffer): { image: Indexed; palette: Lab[] } {
  const parts = new Map<string, Buffer>();
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) parts.set(file.toString("latin1", at + 4, at + 8), file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
  const header = parts.get("IHDR")!;
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  const lines = inflateSync(parts.get("IDAT")!);
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) data.set(lines.subarray(y * (width + 1) + 1, (y + 1) * (width + 1)), y * width);
  const colors = [...parts.get("PLTE")!];
  return { image: { width, height, data }, palette: Array.from({ length: colors.length / 3 - 2 }, (_, i) => colors.slice(i * 3 + 6, i * 3 + 9) as Lab) };
}
