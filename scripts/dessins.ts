/**
 * Fabrique toutes les images du jeu et les range dans src/game/assets : `npm run dessins`. Compter une dizaine de minutes.
 * Pour voir vite un bâtiment pendant qu'on le dessine : `npm run apercu`.
 * À relancer après chaque changement dans src/game/art, src/game/layout.ts, src/game/fun.ts, src/game/tiers.ts ou src/game/plan.ts.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { deflateSync } from "node:zlib";
import { Baker, newPicture, SHADOW, type Picture, type Slice } from "../src/game/art/baker.ts";
import { UI_ICONS } from "../src/game/art/icons.ts";
import { drawPerson } from "../src/game/art/people.ts";
import { drawGround } from "../src/game/art/scenery.ts";
import type { Atlas, BakedPiece } from "../src/game/atlas.ts";
import { LOOKS, personFrame, POSES } from "../src/game/looks.ts";
import { BUILDINGS, buildingOf, CARD, stills, type Building, type Still } from "./dessins/jobs.ts";
import { closest, index, labOf, layersOf, near, piecesOf, Store, tighten, usePalette, type Indexed, type Lab } from "./dessins/pixels.ts";

const OUT = new URL("../src/game/assets/", import.meta.url);
const SHEET = 2048;
const COLORS = 254;
const ICON = 64;

const started = performance.now();
const log = (text: string) => console.log(`${((performance.now() - started) / 1000).toFixed(1).padStart(6)} s  ${text}`);

type Order = { still: number } | { building: number } | { palette: readonly Lab[] };
if (!isMainThread) {
  parentPort!.on("message", (order: Order) => {
    if ("palette" in order) usePalette(order.palette);
    else if ("still" in order) parentPort!.postMessage({ key: stills[order.still]!.key, slices: stills[order.still]!.draw() } satisfies Still);
    else parentPort!.postMessage(buildingOf(BUILDINGS[order.building]!));
  });
  await new Promise(() => {});
}
const crew = Array.from({ length: Math.min(8, availableParallelism()) }, () => new Worker(new URL(import.meta.url)));
/** Répartit `count` commandes entre les cœurs. */
const share = <T>(count: number, order: (i: number) => Order, name: (result: T) => string): Promise<T[]> => {
  const results: T[] = [];
  let next = 0;
  return Promise.all(crew.map((worker) => new Promise<void>((done, fail) => {
    const give = () => {
      if (next >= count) return done();
      const at = next++;
      worker.removeAllListeners("message");
      worker.once("message", (result: T) => {
        results[at] = result;
        if (name(result)) log(name(result));
        give();
      });
      worker.postMessage(order(at));
    };
    worker.removeAllListeners("error");
    worker.once("error", fail);
    give();
  }))).then(() => results);
};

// 1. Tout ce qui ne bouge pas, en vraies couleurs

const pending = share<Still>(stills.length, (still) => ({ still }), () => "");
const ground = drawGround();
const rendered = await pending;
log("dessins fixes");

/** Rassemble les tranches d'un dessin en une image, sans l'ombre portée au sol, et la recadre. */
function flatten(slices: readonly Slice[]): Picture {
  const [left, top] = [Math.min(...slices.map(({ x }) => x)), Math.min(...slices.map(({ y }) => y))];
  const [right, bottom] = [Math.max(...slices.map(({ x, image }) => x + image.width)), Math.max(...slices.map(({ y, image }) => y + image.height))];
  const whole = newPicture(right - left, bottom - top);
  const box = { left: whole.width, right: 0, top: whole.height, bottom: 0 };
  for (const { x, y, image } of slices) {
    for (let i = 0; i < image.width * image.height; i++) {
      if (image.data[i * 4 + 3] !== 255) continue;
      const [px, py] = [x - left + (i % image.width), y - top + Math.floor(i / image.width)];
      whole.data.set(image.data.subarray(i * 4, i * 4 + 4), (py * whole.width + px) * 4);
      Object.assign(box, { left: Math.min(box.left, px), right: Math.max(box.right, px), top: Math.min(box.top, py), bottom: Math.max(box.bottom, py) });
    }
  }
  return crop(whole, box.left, box.top, box.right - box.left + 1, box.bottom - box.top + 1);
}
function crop(from: Picture, left: number, top: number, width: number, height: number): Picture {
  const to = newPicture(width, height);
  for (let y = Math.max(0, -top); y < height && y + top < from.height; y++) {
    for (let x = Math.max(0, -left); x < width && x + left < from.width; x++) {
      const at = ((y + top) * from.width + x + left) * 4;
      to.data.set(from.data.subarray(at, at + 4), (y * width + x) * 4);
    }
  }
  return to;
}
const centered = (image: Picture, width: number, height: number) => crop(image, Math.round((image.width - width) / 2), Math.round((image.height - height) / 2), width, height);

const ui = new Map<string, Picture>();
for (const { key, slices } of rendered) if (key.startsWith("card-")) ui.set(key.slice(5), centered(flatten(slices), CARD.width, CARD.height));
for (const [id, draw] of Object.entries(UI_ICONS)) {
  // Un premier essai donne la taille, un second remplit la case.
  const at = (scale: number) => {
    const baker = new Baker(1.4, 1.4, 1.5, scale);
    draw(baker);
    return flatten(baker.finish());
  };
  const first = at(0.8);
  const scale = (0.8 * (ICON - 2)) / Math.max(first.width, first.height);
  const icon = centered(at(scale), ICON, ICON);
  // Petites et posées sur du blanc, les icônes sont un peu plus claires que le parc.
  for (let i = 0; i < icon.data.length; i++) if (i % 4 !== 3) icon.data[i] = 255 * (icon.data[i]! / 255) ** 0.78;
  ui.set(id, icon);
}
log("cartes et icônes du menu");
const people = new Map<string, Picture>();
for (let look = 0; look < LOOKS; look++) for (const pose of POSES) people.set(personFrame(look, pose), drawPerson(look, pose));

// 2. Une palette commune, tirée de tous les dessins

const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
function count({ data }: Picture, weight: number): void {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 255) continue;
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    buckets.set(key, { n: bucket.n + weight, r: bucket.r + r * weight, g: bucket.g + g * weight, b: bucket.b + b * weight });
  }
}
for (const { key, slices } of rendered) if (!key.startsWith("card-")) for (const { image } of slices) count(image, key.startsWith("sample-") ? 0.4 : 1);
for (const image of ui.values()) count(image, 2);
for (const image of people.values()) count(image, 1.5);
count(ground.image, 0.15);
// La racine carrée laisse leur place aux couleurs rares, comme le rouge d'une bouée.
const points = [...buckets.values()].map(({ n, r, g, b }) => ({ weight: Math.sqrt(n), lab: labOf(Math.round(r / n), Math.round(g / n), Math.round(b / n)), rgb: [r / n, g / n, b / n] as Lab }));
const centers: Lab[] = [points.reduce((best, point) => (point.weight > best.weight ? point : best)).lab];
const far = points.map(({ lab }) => near(lab, centers[0]!));
while (centers.length < COLORS) {
  let best = 0;
  points.forEach(({ weight }, i) => {
    if (far[i]! * weight > far[best]! * points[best]!.weight) best = i;
  });
  const center = points[best]!.lab;
  centers.push(center);
  points.forEach(({ lab }, i) => (far[i] = Math.min(far[i]!, near(lab, center))));
}
const palette: Lab[] = centers.map(() => [0, 0, 0]);
for (let round = 0; round < 14; round++) {
  const sums = centers.map(() => ({ n: 0, lab: [0, 0, 0], rgb: [0, 0, 0] }));
  for (const { weight, lab, rgb } of points) {
    const sum = sums[closest(centers, lab)]!;
    sum.n += weight;
    for (let k = 0; k < 3; k++) {
      sum.lab[k]! += lab[k]! * weight;
      sum.rgb[k]! += rgb[k]! * weight;
    }
  }
  sums.forEach(({ n, lab, rgb }, c) => {
    if (n === 0) return;
    centers[c] = lab.map((value) => value / n) as Lab;
    palette[c] = rgb.map((value) => Math.round(value / n)) as Lab;
  });
}
palette.forEach((rgb, c) => (centers[c] = labOf(...rgb)));
log(`palette de ${palette.length} couleurs`);

usePalette(centers);
for (const worker of crew) worker.postMessage({ palette: centers } satisfies Order);

// 3. Les bâtiments, étape par étape

const store = new Store();
const sprites: Record<string, BakedPiece[]> = {};
for (const { key, slices } of rendered) {
  if (key.startsWith("card-") || key.startsWith("sample-")) continue;
  const [left, top] = [Math.min(...slices.map(({ x }) => x)), Math.min(...slices.map(({ y }) => y))];
  const box = { left, top, width: Math.max(...slices.map(({ x, image }) => x + image.width)) - left, height: Math.max(...slices.map(({ y, image }) => y + image.height)) - top };
  sprites[key] = piecesOf(layersOf([slices], box, 1, false), box, store, null);
}
const buildings = await share<Building>(BUILDINGS.length, (building) => ({ building }), ({ model, images: { length } }) => `${model}, ${length} images`);
for (const worker of crew) void worker.terminate();
/** Chaque bâtiment a ses planches : le jeu n'ouvre que ce qu'il montre. */
const lots = buildings.map(({ model, images, stages }) => {
  const own = new Store();
  const done = new Map<BakedPiece, BakedPiece[]>();
  const tight = (piece: BakedPiece) => done.get(piece) ?? done.set(piece, tighten(piece, images, own)).get(piece)!;
  return { model, images: own.images, stages: stages.map((pieces) => pieces.flatMap(tight)) };
});
const persons = Object.fromEntries([...people].map(([name, image]) => [name, store.add(index(image, 0, 0))]));

// 4. Rangement dans les planches

function pack(list: readonly Indexed[], size: number): { sheets: Indexed[]; places: number[][] } {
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
function chunk(type: string, body: Uint8Array): Buffer {
  const part = Buffer.concat([Buffer.from(type, "latin1"), body]);
  let crc = -1;
  for (const byte of part) crc = TABLE[(crc ^ byte) & 255]! ^ (crc >>> 8);
  const [size, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(body.length);
  check.writeUInt32BE(~crc >>> 0);
  return Buffer.concat([size, part, check]);
}
function writePng(name: string, { width, height, data }: Indexed): void {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 3, 0, 0, 0], 8);
  const lines = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) lines.set(data.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  const file = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("PLTE", Uint8Array.from([0, 0, 0, ...SHADOW.slice(0, 3), ...palette.flat()])),
    chunk("tRNS", Uint8Array.from([0, SHADOW[3]])),
    chunk("IDAT", deflateSync(lines, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
  writeFileSync(new URL(name, OUT), file);
  log(`${name} ${width}×${height}, ${Math.round(file.length / 1024)} Ko`);
}

mkdirSync(OUT, { recursive: true });
for (const name of readdirSync(OUT)) if (/^parc-\d+\.png$/.test(name)) rmSync(new URL(name, OUT));
const places: number[][] = [];
let sheets = 0;
/** Range des images dans de nouvelles planches. Rend le numéro de la première image. */
function shelve(images: readonly Indexed[]): number {
  const first = places.length;
  const packed = pack(images, SHEET);
  places.push(...packed.places.map(([sheet = 0, ...rest]) => [sheets + sheet, ...rest]));
  for (const sheet of packed.sheets) writePng(`parc-${sheets++}.png`, sheet);
  return first;
}
shelve(store.images);
const common = sheets;
for (const { model, images, stages } of lots) {
  const first = shelve(images);
  stages.forEach((pieces, stage) => (sprites[`${model}-${stage}`] = pieces.map((piece) => ({ ...piece, frames: piece.frames.map((id) => first + id) }))));
}
writePng("terrain.png", index(ground.image, 0, 0));
const cards = pack([...ui.values()].map((image) => index(image, 0, 0)), 1024);
writePng("menu.png", cards.sheets[0]!);
const atlas: Atlas = {
  images: places,
  sprites,
  people: persons,
  ground: { x: ground.x, y: ground.y },
  sheets,
  common,
  ui: { width: cards.sheets[0]!.width, height: cards.sheets[0]!.height, images: Object.fromEntries([...ui.keys()].map((id, i) => [id, cards.places[i]!.slice(1)])) },
};
writeFileSync(new URL("atlas.json", OUT), JSON.stringify(atlas));
log("terminé");
