import type Phaser from "phaser";
import type { ModelId } from "../core/catalog.ts";
import type { Atlas } from "./atlas.ts";
import data from "./assets/atlas.json";
import groundUrl from "./assets/terrain.png";
import { LOTS } from "./layout.ts";
import type { PropId } from "./plan.ts";

const atlas = data as unknown as Atlas;
const sheetUrls = import.meta.glob<string>("./assets/parc-*.png", { eager: true, import: "default", query: "?url" });

/** Un morceau de dessin, avec sa position. `frames` a une image, ou une par temps de l'animation. */
/** Planche et image. */
type Picture = [texture: string, frame: string];
export type Piece = { frames: Picture[]; x: number; y: number; row: number | null; calm: boolean };

const pictureAt = (image: number): Picture => [`parc-${atlas.images[image]![0]}`, String(image)];

const DOTS: Record<string, string> = {
  k: "#23304a", w: "#ffffff", s: "#c3cddb", b: "#9a5a2c", y: "#ffe58a", o: "#e08a1c",
  // Fond, clair et foncé de chaque panneau
  r: "#e2332b", R: "#ff8f7d", d: "#97150f",
  a: "#ffc929", A: "#fff0ae", c: "#c07c0a",
  g: "#3c9b3a", G: "#9be08a", e: "#1f6420",
};
/** Un panneau carré en relief, avec une pointe vers l'attraction. */
const sign = (rows: readonly string[], [fill, light, dark]: readonly [string, string, string]) => {
  const inner = rows[0]!.length + 2;
  const side = (middle: string) => `k${light}${middle}${dark}k`;
  const wide = inner + 4;
  const tail = Array.from({ length: 5 }, (_, i) => {
    const body = 8 - 2 * i;
    const pad = ".".repeat((wide - body - 2) / 2);
    return `${pad}k${fill.repeat(body)}k${pad}`;
  });
  return [
    "k".repeat(wide),
    `k${light.repeat(inner + 1)}${dark}k`,
    side(fill.repeat(inner)),
    ...rows.map((row) => side(fill + row.replaceAll(".", fill) + fill)),
    side(fill.repeat(inner)),
    `k${light}${dark.repeat(inner + 1)}k`,
    "k".repeat(wide),
    ...tail,
  ];
};
export const ICONS = {
  /** Panne : une clé plate. */
  broken: sign(
    [
      "..........kkkk....",
      ".........kwwk.....",
      "........kwwk...k..",
      "........kwwk..kwk.",
      "........kwwwkkwwk.",
      "........kwwwwwwwk.",
      ".......kwwwwwwwsk.",
      "......kwwwwwwssk..",
      ".....kwwwwskkkk...",
      "....kwwwwsk.......",
      "...kwwwwsk........",
      "..kwwwwsk.........",
      ".kwwwwsk..........",
      ".kwkkwsk..........",
      ".kwkkwsk..........",
      ".kwwwsk...........",
      "..kkkk............",
      "..................",
    ],
    ["r", "R", "d"],
  ),
  /** Trop sale : un balai. */
  dirty: sign(
    [
      "...............kk.",
      "..............kbbk",
      ".............kbbk.",
      "............kbbk..",
      "...........kbbk...",
      "..........kbbk....",
      ".........kbbk.....",
      "......kkkbbk......",
      ".....krrkbk.......",
      "....kwrrrkk.......",
      "...kwwwrrrk.......",
      "..kwwswwrrk.......",
      ".kwwswwswk........",
      "kwwswwswwk........",
      "kwswwswwk...kk....",
      ".kwwswwk...kwwk.k.",
      "..kkwwk.....kk....",
      "....kk............",
    ],
    ["a", "A", "c"],
  ),
  /** Un achat possible. */
  buy: sign(["...ww...", "...ww...", "...ww...", "wwwwwwww", "wwwwwwww", "...ww...", "...ww...", "...ww..."], ["g", "G", "e"]),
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
    return (atlas.sprites[key] ?? []).map(({ frames, x, y, row, calm = false }) => ({ frames: frames.map(pictureAt), x, y, row, calm }));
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
          if (!color) return;
          context.fillStyle = color;
          context.fillRect(i * 32 + x, y, 1, 1);
        }),
      ),
    );
    const texture = this.#textures.addCanvas("icons", canvas)!;
    entries.forEach(([name, rows], i) => texture.add(name, 0, i * 32, 0, rows[0]!.length, rows.length));
  }
}
