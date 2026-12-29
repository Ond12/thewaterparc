/**
 * Fabrique toutes les images du jeu et les range dans src/game/assets : `npm run dessins`.
 * À relancer après chaque changement dans src/game/art, src/game/layout.ts, src/game/fun.ts ou src/game/plan.ts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { deflateSync } from "node:zlib";
import type { ModelId } from "../src/core/catalog.ts";
import { DRAWINGS, drawEmptyLot } from "../src/game/art/attractions.ts";
import { Baker, newPicture, SHADOW, type Picture, type Slice } from "../src/game/art/baker.ts";
import { TILE_H, TILE_W, TILE_Z } from "../src/game/art/geometry.ts";
import { UI_ICONS } from "../src/game/art/icons.ts";
import { drawBlimp, drawDecorations } from "../src/game/art/levels.ts";
import { drawPerson } from "../src/game/art/people.ts";
import { drawGround, PROPS } from "../src/game/art/scenery.ts";
import type { Atlas, BakedPiece } from "../src/game/atlas.ts";
import { PLAY_AREAS } from "../src/game/fun.ts";
import { LOTS } from "../src/game/layout.ts";
import { LOOKS, personFrame, POSES } from "../src/game/looks.ts";
import { TIER_LEVELS } from "../src/game/tiers.ts";

const OUT = new URL("../src/game/assets/", import.meta.url);
const FRAMES = 4;
/** L'eau des bassins bouge lentement : il lui faut plus d'images pour rester fluide. */
const CALM_FRAMES = 8;
/** Leur eau est au-dessus du sol. */
const RAISED_WATER = ["jacuzzi"];
const SHEET = 2048;
const COLORS = 254;
const CARD = { width: 176, height: 120 };
const ICON = 64;

const started = performance.now();
const log = (text: string) => console.log(`${((performance.now() - started) / 1000).toFixed(1).padStart(6)} s  ${text}`);

// 1. Rendu en vraies couleurs, réparti entre les cœurs de la machine

type Raw = { key: string; frames: Slice[][] };
type Job = { key: string; w: number; d: number; height: number; draw: (b: Baker, t: number) => void; frames?: number; scale?: number };
const models = Object.entries(DRAWINGS) as [ModelId, (typeof DRAWINGS)[ModelId]][];
const jobs: Job[] = models.map(([model, draw]) => ({ key: model, ...LOTS[model], height: PLAY_AREAS[model].height, draw, frames: CALM_FRAMES }));
for (const size of new Set(models.map(([model]) => `${LOTS[model].w}-${LOTS[model].d}`))) {
  const [w = 0, d = 0] = size.split("-").map(Number);
  jobs.push({ key: `lot-${size}`, w, d, height: 1.6, draw: (b) => drawEmptyLot(b, w, d) });
  TIER_LEVELS.forEach((_, i) => jobs.push({ key: `deco-${size}-${i + 1}`, w, d, height: 2.2, draw: (b, t) => drawDecorations(b, w, d, i + 1, t), frames: FRAMES }));
}
for (const [id, { w = 1, d = 1, height, draw }] of Object.entries(PROPS)) jobs.push({ key: `prop-${id}`, w, d, height, draw });
jobs.push({ key: "blimp", w: 4, d: 2, height: 2.2, draw: drawBlimp });
for (const [model, draw] of models) {
  const { w, d } = LOTS[model];
  const { height } = PLAY_AREAS[model];
  const scale = Math.min((CARD.width - 6) / (((w + d) * TILE_W) / 2), (CARD.height - 6) / (((w + d) * TILE_H) / 2 + height * TILE_Z * 0.72));
  jobs.push({ key: `card-${model}`, w, d, height, scale, draw: (b) => draw(b, 0.25) });
}

function render({ key, w, d, height, draw, frames = 1, scale = 1 }: Job): Raw {
  return {
    key,
    frames: Array.from({ length: frames }, (_, i) => {
      const baker = new Baker(w, d, height, scale);
      draw(baker, i / frames);
      return baker.finish();
    }),
  };
}
if (!isMainThread) {
  parentPort!.on("message", (at: number) => parentPort!.postMessage(render(jobs[at]!)));
  await new Promise(() => {});
}
const rendered: Raw[] = [];
let nextJob = 0;
const cores = Math.min(8, availableParallelism());
const ground = await Promise.all([
  ...Array.from({ length: cores }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const give = () => (nextJob < jobs.length ? worker.postMessage(nextJob++) : void worker.terminate().then(() => done()));
    worker.on("message", (raw: Raw) => {
      rendered[jobs.findIndex(({ key }) => key === raw.key)] = raw;
      give();
    });
    worker.on("error", fail);
    give();
  })),
]).then(() => drawGround());
const raws = rendered.filter(({ key }) => !key.startsWith("card-"));
log("dessins");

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
for (const { key, frames } of rendered) if (key.startsWith("card-")) ui.set(key.slice(5), centered(flatten(frames[0]!), CARD.width, CARD.height));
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

type Lab = [number, number, number];
const linear = Float64Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
function labOf(r: number, g: number, b: number): Lab {
  const [R, G, B] = [linear[r]!, linear[g]!, linear[b]!];
  const l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0815 * B);
  const m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B);
  const s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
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
for (const { key, frames } of raws) if (!key.startsWith("deco")) for (const { image } of frames[0]!) count(image, 1);
for (const image of ui.values()) count(image, 2);
for (const image of people.values()) count(image, 1.5);
count(ground.image, 0.15);
// La racine carrée laisse leur place aux couleurs rares, comme le rouge d'une bouée.
const points = [...buckets.values()].map(({ n, r, g, b }) => ({ weight: Math.sqrt(n), lab: labOf(Math.round(r / n), Math.round(g / n), Math.round(b / n)), rgb: [r / n, g / n, b / n] as Lab }));
const near = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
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
const closest = (lab: Lab) => {
  let [best, distance] = [0, Infinity];
  for (let c = 0; c < centers.length; c++) {
    const at = near(lab, centers[c]!);
    if (at < distance) [best, distance] = [c, at];
  }
  return best;
};
for (let round = 0; round < 14; round++) {
  const sums = centers.map(() => ({ n: 0, lab: [0, 0, 0], rgb: [0, 0, 0] }));
  for (const { weight, lab, rgb } of points) {
    const sum = sums[closest(lab)]!;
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

// 3. Réduction à la palette, avec une trame ordonnée : le même motif à chaque image de l'animation.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DITHER = 9;
const known = new Map<number, number>();
type Indexed = { width: number; height: number; data: Uint8Array };
/** 0 : transparent. 1 : ombre. Le reste : la palette. */
function index({ width, height, data }: Picture, x: number, y: number): Indexed {
  const result = new Uint8Array(width * height);
  for (let i = 0; i < result.length; i++) {
    const alpha = data[i * 4 + 3]!;
    if (alpha === 0) continue;
    if (alpha !== 255) {
      result[i] = 1;
      continue;
    }
    const step = (BAYER[(((y + Math.floor(i / width)) & 3) << 2) | ((x + (i % width)) & 3)]! / 15 - 0.5) * DITHER;
    const at = (k: number) => Math.min(255, Math.max(0, Math.round(data[i * 4 + k]! + step)));
    const key = (at(0) << 16) | (at(1) << 8) | at(2);
    let color = known.get(key);
    if (color === undefined) known.set(key, (color = closest(labOf(at(0), at(1), at(2))) + 2));
    result[i] = color;
  }
  return { width, height, data: result };
}

// 4. Rangement dans les planches

const images: Indexed[] = [];
const seen = new Map<string, number>();
function store(image: Indexed): number {
  const key = `${image.width}/${Buffer.from(image.data).toString("latin1")}`;
  const found = seen.get(key);
  if (found !== undefined) return found;
  seen.set(key, images.push(image) - 1);
  return images.length - 1;
}
function trim({ width, height, data }: Indexed): { image: Indexed; left: number; top: number } | null {
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let i = 0; i < data.length; i++) {
    if (data[i] === 0) continue;
    const [x, y] = [i % width, Math.floor(i / width)];
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  }
  if (right < 0) return null;
  const image = { width: right - left + 1, height: bottom - top + 1, data: new Uint8Array((right - left + 1) * (bottom - top + 1)) };
  for (let y = 0; y < image.height; y++) image.data.set(data.subarray((y + top) * width + left, (y + top) * width + right + 1), y * image.width);
  return { image, left, top };
}

const sprites: Record<string, BakedPiece[]> = {};
for (const { key, frames } of raws) {
  const pieces: BakedPiece[] = [];
  for (const row of new Set(frames.flatMap((slices) => slices.map((slice) => slice.row)))) {
    // Jets, chutes et drapeaux gardent leur allure : une image sur deux suffit.
    const quick = frames.length === CALM_FRAMES && row !== null && !RAISED_WATER.includes(key);
    const slices = (quick ? frames.filter((_, i) => i % 2 === 0) : frames).map((all) => all.find((slice) => slice.row === row));
    const present = slices.filter((slice): slice is Slice => slice !== undefined);
    const [left, top] = [Math.min(...present.map(({ x }) => x)), Math.min(...present.map(({ y }) => y))];
    const [width, height] = [Math.max(...present.map(({ x, image }) => x + image.width)) - left, Math.max(...present.map(({ y, image }) => y + image.height)) - top];
    const whole = slices.map((slice): Uint8Array => {
      const data = new Uint8Array(width * height);
      if (!slice) return data;
      const small = index(slice.image, slice.x, slice.y);
      for (let y = 0; y < small.height; y++) data.set(small.data.subarray(y * small.width, (y + 1) * small.width), (y + slice.y - top) * width + slice.x - left);
      return data;
    });
    // L'eau et ce qui passe devant n'avancent pas à la même allure : on complète ce qu'un jet cachait avec l'image la plus proche.
    if (row === null && frames.length === CALM_FRAMES) {
      const seen = whole.map((data) => data.slice());
      whole.forEach((data, f) => {
        for (let i = 0; i < data.length; i++) {
          for (let gap = 1; data[i] === 0 && gap <= CALM_FRAMES / 2; gap++) {
            const other = seen[(f + gap) % CALM_FRAMES]![i]! || seen[(f - gap + CALM_FRAMES) % CALM_FRAMES]![i]!;
            if (other > 1) data[i] = other;
          }
        }
      });
    }
    // Ce qui ne bouge pas une seule fois, puis ce qui change à chaque image.
    const still = whole[0]!.map((color, i) => (whole.every((data) => data[i] === color) ? color : 0));
    const fixed = trim({ width, height, data: still });
    if (fixed) pieces.push({ frames: [store(fixed.image)], x: left + fixed.left, y: top + fixed.top, row });
    const moves = trim({ width, height, data: still.map((_, i) => (whole.some((data) => data[i] !== still[i]) ? 1 : 0)) });
    if (!moves) continue;
    const { left: mx, top: my, image: area } = moves;
    const steps = whole.map((data) => {
      const part = new Uint8Array(area.width * area.height);
      for (let i = 0; i < part.length; i++) {
        const at = (my + Math.floor(i / area.width)) * width + mx + (i % area.width);
        if (data[at] !== still[at]) part[i] = data[at]!;
      }
      return store({ width: area.width, height: area.height, data: part });
    });
    pieces.push({ frames: steps, x: left + mx, y: top + my, row });
  }
  sprites[key] = pieces;
}
const persons = Object.fromEntries([...people].map(([name, image]) => [name, store(index(image, 0, 0))]));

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
const park = pack(images, SHEET);
park.sheets.forEach((sheet, i) => writePng(`parc-${i}.png`, sheet));
writePng("terrain.png", index(ground.image, 0, 0));
const cards = pack([...ui.values()].map((image) => index(image, 0, 0)), 1024);
writePng("menu.png", cards.sheets[0]!);
const atlas: Atlas = {
  images: park.places,
  sprites,
  people: persons,
  ground: { x: ground.x, y: ground.y },
  sheets: park.sheets.length,
  ui: { width: cards.sheets[0]!.width, height: cards.sheets[0]!.height, images: Object.fromEntries([...ui.keys()].map((id, i) => [id, cards.places[i]!.slice(1)])) },
};
writeFileSync(new URL("atlas.json", OUT), JSON.stringify(atlas));
log("terminé");
