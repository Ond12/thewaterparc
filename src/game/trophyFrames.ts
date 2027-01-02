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
  // Le joint clair entre les carreaux.
  pixels.rect(MARGIN, MARGIN, width - 2 * MARGIN, height - 2 * MARGIN, "#f4ead0");
  pixels.rect(edge, edge, width - 2 * edge, height - 2 * edge, GROUND);
  pixels.rect(edge, edge, width - 2 * edge, 2, "#e6cf9c");
  pixels.rect(edge, edge, 1, height - 2 * edge, "#e6cf9c");
}

/** Le même dessin aux quatre coins, centré sur la bordure et tourné vers le dehors. */
function corners(pixels: Pixels, drawing: Pixels): void {
  const middle = MARGIN + Math.floor(BORDER / 2);
  const [left, top] = [middle - Math.floor(drawing.width / 2), middle - Math.floor(drawing.height / 2)];
  for (const flipX of [false, true])
    for (const flipY of [false, true]) {
      pixels.stamp(drawing, flipX ? pixels.width - drawing.width - left : left, flipY ? pixels.height - drawing.height - top : top, flipX, flipY);
    }
}

/** Carreaux de piscine à la couleur du palier, et un motif plus riche aux coins. */
function mosaic(pixels: Pixels, colors: Colors): void {
  const [d, b, l, s] = colors;
  const { width, height } = pixels;
  const [w, h] = [width - 2 * MARGIN, height - 2 * MARGIN];
  const shades = [b, l, "#35b4cf", b, "#8fe3ec", l, "#1b86a8", l];
  const tile = (x: number, y: number, color: string) => {
    pixels.rect(x, y, 3, 3, color);
    pixels.set(x, y, s);
  };
  for (const [row, offset] of [[0, 0], [4, 3]] as const) {
    for (let x = 0; x + 3 <= w; x += 4) {
      tile(MARGIN + x, MARGIN + row, shades[(x / 4 + offset) % 8]!);
      tile(MARGIN + x, MARGIN + h - 3 - row, shades[(x / 4 + offset + 2) % 8]!);
    }
    for (let y = 8; y + 11 <= h; y += 4) {
      tile(MARGIN + row, MARGIN + y, shades[(y / 4 + offset) % 8]!);
      tile(MARGIN + w - 3 - row, MARGIN + y, shades[(y / 4 + offset + 2) % 8]!);
    }
  }
  const edge = MARGIN + BORDER;
  pixels.rect(edge, edge, width - 2 * edge, 1, d);
  pixels.rect(edge, height - 1 - edge, width - 2 * edge, 1, d);
  pixels.rect(edge, edge, 1, height - 2 * edge, d);
  pixels.rect(width - 1 - edge, edge, 1, height - 2 * edge, d);
  const star = sprite(
    [
      "ddddddddddddddd",
      "dwwwwwwlwwwwwwd",
      "dwtttwlslwtttwd",
      "dwtttwlslwtttwd",
      "dwttwlsslbwttwd",
      "dwwwlssllbbwwwd",
      "dwllssslllbbbwd",
      "dlssssslllllbbd",
      "dwbbllllllbbbwd",
      "dwwwbllllbdwwwd",
      "dwttwbllbdwttwd",
      "dwtttwblbwtttwd",
      "dwtttwbbbwtttwd",
      "dwwwwwwdwwwwwwd",
      "ddddddddddddddd",
    ],
    { d, b, l, s, w: "#fff8e6", t: "#35b4cf" },
  );
  corners(pixels, star);
}

/** Le panneau d'un succès, dessiné pixel par pixel à la taille voulue : rien n'est étiré. */
export function drawFrame(colors: Colors, width: number, height: number): Pixels {
  const pixels = new Pixels(width, height);
  ground(pixels);
  mosaic(pixels, colors);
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
