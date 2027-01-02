import { INK } from "./pixelIcons.ts";

/** Quatre teintes par palier, de la plus foncée à la plus claire : bronze, argent, or, diamant, maître, légende. */
export const TIER_COLORS: readonly (readonly [string, string, string, string])[] = [
  ["#6b3a14", "#a9652b", "#dc9a55", "#fbd9a6"],
  ["#55636d", "#8c9aa3", "#c6d1d7", "#ffffff"],
  ["#8f5d00", "#d19a00", "#ffd23f", "#fff4b8"],
  ["#12568c", "#2b9fe0", "#85d7ff", "#ecfbff"],
  ["#4a2383", "#8a4fd0", "#bf90f6", "#f1e0ff"],
  ["#7d1040", "#d8327a", "#ff82b3", "#ffe0ec"],
];
type Colors = (typeof TIER_COLORS)[number];

/** Place laissée autour du panneau pour ce qui dépasse, et largeur de la bordure. */
export const MARGIN = 8;
export const BORDER = 7;

/** Le fond du panneau, derrière le texte. */
export const GROUND = "#fff6dc";

/** Une grille de couleurs, vide là où rien n'est dessiné. */
export class Pixels {
  readonly cells: (string | null)[];
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.cells = new Array<string | null>(width * height).fill(null);
  }
  at(x: number, y: number): string | null {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? null : this.cells[y * this.width + x]!;
  }
  set(x: number, y: number, color: string | null): void {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.cells[y * this.width + x] = color;
  }
  rect(x: number, y: number, width: number, height: number, color: string | null): void {
    for (let j = y; j < y + height; j++) for (let i = x; i < x + width; i++) this.set(i, j, color);
  }
  /** Le contour foncé, commun à tous les dessins du jeu. */
  outline(): this {
    const empty: [number, number][] = [];
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++)
        if (!this.at(x, y) && (this.at(x - 1, y) || this.at(x + 1, y) || this.at(x, y - 1) || this.at(x, y + 1))) empty.push([x, y]);
    for (const [x, y] of empty) this.set(x, y, INK);
    return this;
  }
  /** Pose un dessin avec son contour, retourné au besoin. */
  stamp(other: Pixels, left: number, top: number, flipX = false, flipY = false): void {
    for (let y = 0; y < other.height; y++)
      for (let x = 0; x < other.width; x++) {
        const color = other.at(flipX ? other.width - 1 - x : x, flipY ? other.height - 1 - y : y);
        if (color) this.set(left + x, top + y, color);
      }
  }
}

/** Un petit dessin écrit en lettres. Une ligne et une colonne vides sont gardées autour, pour le contour. */
function sprite(rows: readonly string[], palette: Record<string, string>): Pixels {
  const pixels = new Pixels(Math.max(...rows.map((row) => row.length)) + 2, rows.length + 2);
  rows.forEach((row, y) => [...row].forEach((letter, x) => palette[letter] && pixels.set(x + 1, y + 1, palette[letter])));
  return pixels.outline();
}

const tierPalette = ([d, b, l, s]: Colors): Record<string, string> => ({ d, b, l, s, w: "#ffffff", k: INK });

const CUP = [
  "....llllllllll....",
  "....bssllllbbd....",
  ".llllssllllbbdddd.",
  ".l..bssllllbbd..d.",
  ".l..bssllllbbd..d.",
  ".bl.bsslllbbbd.dd.",
  "..blbsslllbbbddd..",
  "...bbbslllbbddd...",
  ".....bslllbbd.....",
  "......bllbbd......",
  ".......lbbd.......",
  "........bd........",
  "........bd........",
  ".......lbbd.......",
  "......llbbdd......",
  ".....kkkkkkkk.....",
  "....kssllbbbdk....",
  "....kkkkkkkkkk....",
];
export const drawCup = (colors: Colors): Pixels => sprite(CUP, tierPalette(colors));

/** Le fond crème du panneau, avec son liseré d'ombre en haut à gauche. */
function ground(pixels: Pixels): void {
  const { width, height } = pixels;
  const edge = MARGIN + BORDER;
  pixels.rect(edge, edge, width - 2 * edge, height - 2 * edge, GROUND);
  pixels.rect(edge, edge, width - 2 * edge, 2, "#e6cf9c");
  pixels.rect(edge, edge, 1, height - 2 * edge, "#e6cf9c");
}

/** Suit les quatre côtés : `along` avance le long du côté, `deep` va du dehors (0) vers le dedans. */
function band(pixels: Pixels, colorOf: (along: number, deep: number, side: "top" | "right" | "bottom" | "left") => string | null): void {
  const { width, height } = pixels;
  const [w, h] = [width - 2 * MARGIN, height - 2 * MARGIN];
  for (let deep = 0; deep < BORDER; deep++) {
    for (let x = deep; x < w - deep; x++) {
      pixels.set(MARGIN + x, MARGIN + deep, colorOf(x, deep, "top"));
      pixels.set(MARGIN + x, MARGIN + h - 1 - deep, colorOf(x, deep, "bottom"));
    }
    for (let y = deep + 1; y < h - 1 - deep; y++) {
      pixels.set(MARGIN + deep, MARGIN + y, colorOf(y, deep, "left"));
      pixels.set(MARGIN + w - 1 - deep, MARGIN + y, colorOf(y, deep, "right"));
    }
  }
}

/** Le même dessin aux quatre coins, centré sur la bordure et tourné vers le dehors. */
function corners(pixels: Pixels, drawing: Pixels, sides: "top" | "bottom", shift = 0): void {
  const middle = MARGIN + Math.floor(BORDER / 2);
  const [left, top] = [middle - Math.floor(drawing.width / 2) + shift, middle - Math.floor(drawing.height / 2)];
  for (const flipX of [false, true])
    for (const flipY of [false, true]) {
      if ((flipY && sides === "top") || (!flipY && sides === "bottom")) continue;
      pixels.stamp(drawing, flipX ? pixels.width - drawing.width - left : left, flipY ? pixels.height - drawing.height - top : top, flipX, flipY);
    }
}

/** Tiges de bambou liées aux coins, palmes et fleur d'hibiscus. */
function bamboo(pixels: Pixels, colors: Colors): void {
  const cane = ["#dff08a", "#b9d957", "#9cc63f", "#79a72e", "#4f7a20"];
  band(pixels, (along, deep) => {
    if (deep === 0) return null;
    if (deep === 6) return INK;
    const step = along % 17;
    if (step === 8) return "#3c611a";
    if (step === 7 || step === 9) return deep === 1 ? "#f3fbb5" : cane[Math.max(0, deep - 2)]!;
    return cane[deep - 1]!;
  });
  const leaves = { g: "#3fa34d", G: "#1f7036", l: "#7fd35f" };
  const palm = sprite(
    [
      ".......lll..............",
      ".....llgggll............",
      "...llggGGgggl...........",
      "..lggGG..GGggl...lllll..",
      ".lgGG.ll...Ggglllgggggl.",
      ".gG.llgggl..GggggGGGGggl",
      ".G.lgggGggl.GggGG....GGg",
      "..lggG.GGgglggG........G",
      "..lgG....GgggG..........",
      ".lgG..lllggggGll........",
      ".lgG.lggggGggggggll.....",
      ".gG.lggGGG.GgGGGgggl....",
      ".G..lgG....Ggl..GGGgl...",
      "....lgG.....ggl....Ggl..",
      "....gG......Ggl.....Gg..",
      "....gG.......Ggl.....G..",
      "....G........Ggl........",
      "..............Gg........",
      "..............GG........",
    ],
    leaves,
  );
  corners(pixels, palm, "top", 4);
  const tie = sprite(["cCccCccC", "CccCccCc", "ccCccCcc", "cCccCccC", "CccCccCc", "ccCccCcc", "cCccCccC", "CccCccCc"], { c: "#e2b06c", C: "#9a6730" });
  corners(pixels, tie, "bottom");
  const flower = sprite(
    ["....lll..lll....", "...lsslllssbl...", "...lslbllbsbl...", ".lllslbbbbsblll.", "lssllbbddbbllssb", "lsslbbdyydbblsbb", ".llbbddywyddbbb.", "..lbbddyyyddbb..", ".lsslbbdddbblsb.", ".lssllbbbbbllsb.", ".lbbblslbsslbbb.", "..bbblssbsslbb..", "....bbbb.bbbb..."],
    { ...tierPalette(colors), y: "#ffd84a", w: "#ffffff" },
  );
  corners(pixels, flower, "top", -1);
}

/** Le panneau d'un succès, dessiné pixel par pixel à la taille voulue : rien n'est étiré. */
export function drawFrame(colors: Colors, width: number, height: number): Pixels {
  const pixels = new Pixels(width, height);
  ground(pixels);
  bamboo(pixels, colors);
  return pixels.outline();
}

export function toCanvas(pixels: Pixels): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement("canvas"), { width: pixels.width, height: pixels.height });
  const brush = canvas.getContext("2d")!;
  pixels.cells.forEach((color, i) => {
    if (!color) return;
    brush.fillStyle = color;
    brush.fillRect(i % pixels.width, Math.floor(i / pixels.width), 1, 1);
  });
  return canvas;
}
