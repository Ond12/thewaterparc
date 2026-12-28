import type Phaser from "phaser";
import type { ModelId } from "../core/catalog.ts";
import { DRAWINGS, drawEmptyLot } from "./art/attractions.ts";
import { Baker, type Baked, type Slice } from "./art/baker.ts";
import { drawBlimp, drawDecorations } from "./art/levels.ts";
import { drawPerson, LOOKS, PERSON, POSES, type Pose } from "./art/people.ts";
import { drawGround, PROPS, type PropId } from "./art/scenery.ts";
import { LOTS, PLACES } from "./layout.ts";

/** Images de l'eau qui bouge. */
export const WATER_FRAMES = 4;

/** Un morceau de dessin, avec sa position. `frames` a une image, ou une par temps de l'animation. */
export type Piece = { texture: string; frames: string[]; x: number; y: number; row: number | null };
export type Sprite = { pieces: Piece[]; mask: Baked["mask"] };

const DOTS: Record<string, number> = { k: 0x23304a, w: 0xffffff, y: 0xffc929, o: 0xe08a1c, g: 0x3c9b3a, r: 0xe2433b, s: 0x8b9bb0, b: 0xb97a45 };
const bubble = (rows: readonly string[], fill: string) => {
  const line = (inner: string) => `k${inner.replaceAll(".", fill)}k`;
  const wide = rows[0]!.length;
  const flat = fill.repeat(wide);
  return [`.${"k".repeat(wide)}.`, line(flat), ...rows.map(line), line(flat), `.${"k".repeat(wide)}.`, `${".".repeat(wide / 2 - 1)}k${fill}${fill}k`, `${".".repeat(wide / 2)}kk`];
};
export const ICONS = {
  /** Panne : une clé. */
  broken: bubble(["..ss....ss..", "..ss....ss..", "..sss..sss..", "...ssssss...", ".....ss.....", ".....ss.....", ".....ss.....", ".....ss.....", ".....ss....."], "r").map((row) => row.replaceAll("s", "w")),
  /** Trop sale : un balai. */
  dirty: bubble(["........bb..", ".......bb...", "......bb....", ".....bb.....", "...kkb......", "..yykk......", ".yyyyk......", ".yyyyy......", ".yy.yy......"], "w"),
  /** Un achat possible. */
  buy: bubble(["............", ".....ww.....", ".....ww.....", ".....ww.....", "..wwwwwwww..", "..wwwwwwww..", ".....ww.....", ".....ww.....", ".....ww....."], "g"),
} as const;
export type IconId = keyof typeof ICONS;

function same(a: ImageData, b: ImageData): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  const [left, right] = [new Uint32Array(a.data.buffer), new Uint32Array(b.data.buffer)];
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

/** Fabrique les dessins et les donne à Phaser. */
export class Sprites {
  readonly #textures: Phaser.Textures.TextureManager;

  constructor(textures: Phaser.Textures.TextureManager) {
    this.#textures = textures;
  }

  /** Range des images dans une seule texture, de haut en bas puis par colonnes. */
  #sheet(key: string, images: readonly { name: string; image: ImageData }[]): void {
    const HEIGHT = 2048;
    let [x, y, column] = [0, 0, 0];
    const placed = images.map(({ name, image }) => {
      if (y + image.height > HEIGHT) [x, y, column] = [x + column + 2, 0, 0];
      const at = { name, image, x, y };
      y += image.height + 2;
      column = Math.max(column, image.width);
      return at;
    });
    const canvas = document.createElement("canvas");
    canvas.width = x + column;
    canvas.height = Math.max(...placed.map((item) => item.y + item.image.height));
    const context = canvas.getContext("2d")!;
    for (const item of placed) context.putImageData(item.image, item.x, item.y);
    const texture = this.#textures.addCanvas(key, canvas)!;
    for (const item of placed) texture.add(item.name, 0, item.x, item.y, item.image.width, item.image.height);
  }

  #sprite(key: string, w: number, d: number, height: number, draw: (b: Baker, t: number) => void, frames: number): Sprite {
    const baked = Array.from({ length: frames }, (_, i) => {
      const baker = new Baker(w, d, height);
      draw(baker, i / frames);
      return baker.finish();
    });
    const images: { name: string; image: ImageData }[] = [];
    const rows = new Set(baked.flatMap(({ slices }) => slices.map(({ row }) => row)));
    const pieces = [...rows].flatMap((row): Piece[] => {
      const slices = baked.map((frame) => frame.slices.find((slice) => slice.row === row));
      const present = slices.filter((slice): slice is Slice => slice !== undefined);
      const add = (slice: Slice, i: number): Piece => {
        const name = `${row}-${i}`;
        images.push({ name, image: slice.image });
        return { texture: key, frames: [name], x: slice.x, y: slice.y, row };
      };
      if (present.length === 1 || present.every((slice) => same(slice.image, present[0]!.image))) return [add(present[0]!, 0)];
      // Même découpe pour toutes les images de l'animation : la plus large.
      const left = Math.min(...present.map(({ x }) => x));
      const top = Math.min(...present.map(({ y }) => y));
      const right = Math.max(...present.map(({ x, image }) => x + image.width));
      const bottom = Math.max(...present.map(({ y, image }) => y + image.height));
      const names = slices.map((slice, i) => {
        const whole = new ImageData(right - left, bottom - top);
        if (slice) for (let line = 0; line < slice.image.height; line++) {
          const { width, data } = slice.image;
          whole.data.set(data.subarray(line * width * 4, (line + 1) * width * 4), ((slice.y - top + line) * whole.width + slice.x - left) * 4);
        }
        images.push({ name: `${row}-${i}`, image: whole });
        return `${row}-${i}`;
      });
      return [{ texture: key, frames: names, x: left, y: top, row }];
    });
    this.#sheet(key, images);
    return { pieces, mask: baked[0]!.mask };
  }

  readonly #places = new Map<string, Sprite>();
  /** `tier` : décorations gagnées avec le niveau. */
  place(model: ModelId, tier = 0): Sprite {
    const key = `place-${model}-${tier}`;
    const known = this.#places.get(key);
    if (known) return known;
    const { w, d } = LOTS[model];
    const { height, draw } = DRAWINGS[model];
    const decorated = (b: Baker, t: number) => {
      draw(b, t);
      drawDecorations(b, w, d, tier, t);
    };
    const sprite = this.#sprite(key, w, d, Math.max(height, 2), decorated, WATER_FRAMES);
    this.#places.set(key, sprite);
    return sprite;
  }

  /** Libère la mémoire d'un dessin qui n'est plus affiché. */
  forget(model: ModelId, tier: number): void {
    const key = `place-${model}-${tier}`;
    if (this.#places.delete(key)) this.#textures.remove(key);
  }

  blimp(): Sprite {
    return this.#sprite("blimp", 4, 2, 2.2, drawBlimp, 1);
  }

  /** Fabrique d'avance un dessin pas encore utilisé. Faux quand il n'en reste plus. */
  prepareOne(owned: ReadonlySet<ModelId>): boolean {
    const next = PLACES.find((model) => !owned.has(model) && !this.#places.has(`place-${model}-0`));
    if (next) this.place(next);
    return next !== undefined;
  }

  emptyLot(model: ModelId): Sprite {
    const { w, d } = LOTS[model];
    const key = `lot-${w}-${d}`;
    const known = this.#places.get(key);
    if (known) return known;
    const sprite = this.#sprite(key, w, d, 1.6, (b) => drawEmptyLot(b, w, d), 1);
    this.#places.set(key, sprite);
    return sprite;
  }

  prop(id: PropId): Sprite {
    const key = `prop-${id}`;
    const known = this.#places.get(key);
    if (known) return known;
    const { height, draw } = PROPS[id];
    const sprite = this.#sprite(key, id === "gate" ? 3 : 1, 1, height, draw, 1);
    this.#places.set(key, sprite);
    return sprite;
  }

  ground(): { x: number; y: number } {
    const { image, x, y } = drawGround();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [image.width, image.height];
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    this.#textures.addCanvas("ground", canvas);
    return { x, y };
  }

  people(): void {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [POSES.length * (PERSON.width + 2), LOOKS * (PERSON.height + 2)];
    const context = canvas.getContext("2d")!;
    const at = (look: number, pose: number) => [pose * (PERSON.width + 2), look * (PERSON.height + 2)] as const;
    for (let look = 0; look < LOOKS; look++) POSES.forEach((pose, i) => context.putImageData(drawPerson(look, pose), ...at(look, i)));
    const texture = this.#textures.addCanvas("people", canvas)!;
    for (let look = 0; look < LOOKS; look++) POSES.forEach((pose, i) => texture.add(personFrame(look, pose), 0, ...at(look, i), PERSON.width, PERSON.height));
  }

  icons(): void {
    const images = Object.entries(ICONS).map(([name, rows]) => {
      const image = new ImageData(rows[0]!.length, rows.length);
      rows.forEach((row, y) =>
        [...row].forEach((key, x) => {
          const color = DOTS[key];
          if (color !== undefined) image.data.set([(color >> 16) & 255, (color >> 8) & 255, color & 255, 255], (y * image.width + x) * 4);
        }),
      );
      return { name, image };
    });
    this.#sheet("icons", images);
  }
}

export const personFrame = (look: number, pose: Pose): string => `${look}-${pose}`;
