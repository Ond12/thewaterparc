import type Phaser from "phaser";
import type { ModelId } from "../core/catalog.ts";
import type { Atlas } from "./atlas.ts";
import data from "./assets/atlas.json";
import groundUrl from "./assets/terrain.png";
import { LOTS } from "./layout.ts";
import type { PropId } from "./plan.ts";

const atlas = data as unknown as Atlas;
const sheetUrls = import.meta.glob<string>("./assets/parc-*.png", { eager: true, import: "default", query: "?url" });

/** Images de l'eau qui bouge. */
export const WATER_FRAMES = 4;

/** Un morceau de dessin, avec sa position. `frames` a une image, ou une par temps de l'animation. */
/** Planche et image. */
type Picture = [texture: string, frame: string];
export type Piece = { frames: Picture[]; x: number; y: number; row: number | null };

const pictureAt = (image: number): Picture => [`parc-${atlas.images[image]![0]}`, String(image)];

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

async function open(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** À attendre avant de lancer la scène. */
export async function loadPictures(): Promise<{ ground: HTMLImageElement; sheets: HTMLImageElement[] }> {
  const [ground, ...sheets] = await Promise.all([open(groundUrl), ...Array.from({ length: atlas.sheets }, (_, i) => open(sheetUrls[`./assets/parc-${i}.png`]!))]);
  return { ground: ground!, sheets };
}
export type Pictures = Awaited<ReturnType<typeof loadPictures>>;

/** Donne à Phaser les dessins fabriqués par `npm run dessins`. */
export class Sprites {
  readonly #textures: Phaser.Textures.TextureManager;

  constructor(textures: Phaser.Textures.TextureManager, { ground, sheets }: Pictures) {
    this.#textures = textures;
    textures.addImage("ground", ground);
    const added = sheets.map((image, i) => textures.addImage(`parc-${i}`, image)!);
    atlas.images.forEach(([sheet = 0, x = 0, y = 0, width = 0, height = 0], i) => added[sheet]!.add(String(i), 0, x, y, width, height));
  }

  #pieces(key: string): Piece[] {
    return (atlas.sprites[key] ?? []).map(({ frames, x, y, row }) => ({ frames: frames.map(pictureAt), x, y, row }));
  }

  /** `tier` : décorations gagnées avec le niveau, posées par-dessus. */
  place(model: ModelId, tier: number): Piece[] {
    return [...this.#pieces(model), ...this.#pieces(`deco-${LOTS[model].w}-${LOTS[model].d}-${tier}`)];
  }
  emptyLot = (model: ModelId): Piece[] => this.#pieces(`lot-${LOTS[model].w}-${LOTS[model].d}`);
  prop = (id: PropId): Piece[] => this.#pieces(`prop-${id}`);
  blimp = (): Piece[] => this.#pieces("blimp");
  ground = (): { x: number; y: number } => atlas.ground;

  /** Planche et image d'un visiteur. */
  personAt = (name: string): Picture => pictureAt(atlas.people[name]!);

  icons(): void {
    const canvas = document.createElement("canvas");
    const entries = Object.entries(ICONS);
    [canvas.width, canvas.height] = [32 * entries.length, 32];
    const context = canvas.getContext("2d")!;
    entries.forEach(([, rows], i) =>
      rows.forEach((row, y) =>
        [...row].forEach((key, x) => {
          const color = DOTS[key];
          if (color === undefined) return;
          context.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
          context.fillRect(i * 32 + x, y, 1, 1);
        }),
      ),
    );
    const texture = this.#textures.addCanvas("icons", canvas)!;
    entries.forEach(([name, rows], i) => texture.add(name, 0, i * 32, 0, rows[0]!.length, rows.length));
  }
}
