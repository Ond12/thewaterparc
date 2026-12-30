/**
 * Fabrique toutes les images du jeu et les range dans src/game/assets : `npm run dessins`. Compter une dizaine de minutes.
 * Pour les icônes seules : `npm run icones`, quelques secondes.
 * Pour voir vite un bâtiment pendant qu'on le dessine : `npm run apercu`.
 * À relancer après chaque changement dans src/game/art, src/game/layout.ts, src/game/fun.ts, src/game/tiers.ts ou src/game/plan.ts.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import type { Picture } from "../src/game/art/baker.ts";
import { drawPerson } from "../src/game/art/people.ts";
import { drawGround } from "../src/game/art/scenery.ts";
import type { Atlas, BakedPiece } from "../src/game/atlas.ts";
import { LOOKS, personFrame, POSES } from "../src/game/looks.ts";
import { centered, drawIcons, flatten } from "./dessins/icons.ts";
import { pack, pngOf } from "./dessins/sheets.ts";
import { BUILDINGS, buildingOf, CARD, stills, type Building, type Still } from "./dessins/jobs.ts";
import { closest, index, labOf, layersOf, near, piecesOf, Store, tighten, usePalette, type Indexed, type Lab } from "./dessins/pixels.ts";

const OUT = new URL("../src/game/assets/", import.meta.url);
const SHEET = 2048;
const COLORS = 254;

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

const ui = new Map<string, Picture>();
for (const { key, slices } of rendered) if (key.startsWith("card-")) ui.set(key.slice(5), centered(flatten(slices), CARD.width, CARD.height));
for (const [id, icon] of drawIcons()) ui.set(id, icon);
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

function writePng(name: string, image: Indexed): void {
  const file = pngOf(image, palette);
  writeFileSync(new URL(name, OUT), file);
  log(`${name} ${image.width}×${image.height}, ${Math.round(file.length / 1024)} Ko`);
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
