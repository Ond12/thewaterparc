import { INK } from "./pixelIcons.ts";

/** Les bordures d'un succès, dessinées pixel par pixel à la taille voulue : rien n'est étiré. */
export const TROPHY_FRAMES = ["sculpted", "buoys", "waves", "bamboo", "mosaic"] as const;
export type TrophyFrame = (typeof TROPHY_FRAMES)[number];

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
function corners(pixels: Pixels, drawing: Pixels, sides: "all" | "top" | "bottom" = "all", shift = 0): void {
  const middle = MARGIN + Math.floor(BORDER / 2);
  const [left, top] = [middle - Math.floor(drawing.width / 2) + shift, middle - Math.floor(drawing.height / 2)];
  for (const flipX of [false, true])
    for (const flipY of [false, true]) {
      if ((flipY && sides === "top") || (!flipY && sides === "bottom")) continue;
      pixels.stamp(drawing, flipX ? pixels.width - drawing.width - left : left, flipY ? pixels.height - drawing.height - top : top, flipX, flipY);
    }
}

/** Métal en relief, rivets, coins à pierre taillée et fronton. */
function sculpted(pixels: Pixels, colors: Colors): void {
  const [d, b, l, s] = colors;
  band(pixels, (along, deep, side) => {
    const lit = side === "top" || side === "left";
    if (deep === 0) return lit ? s : d;
    if (deep === 1) return lit ? l : b;
    if (deep === 5) return lit ? d : l;
    if (deep === 6) return INK;
    // Une frise de losanges dans la gorge.
    const step = along % 8;
    const wide = deep === 3 ? 2 : 1;
    return Math.abs(step - 4) < wide ? (step < 4 ? s : l) : d;
  });
  const palette = { ...tierPalette(colors), r: "#ff5a6e", R: "#b3162f", p: "#ffc2c9" };
  corners(
    pixels,
    sprite(
      [
        "..sssssssss..",
        ".slllllllllb.",
        "sllbbbbbbbldb",
        "slbbkkkkkbbdb",
        "slbkprrrrkbdb",
        "slbkprrrrkbdb",
        "slbkrrrrRkbdb",
        "slbkrrrRRkbdb",
        "slbkrrRRRkbdb",
        "slbbkkkkkbbdb",
        "sldbbbbbbbddb",
        ".bddddddddddb",
        "..bbbbbbbbbb.",
      ],
      palette,
    ),
  );
  const crest = sprite(
    [
      "............s............",
      "...........sls...........",
      "..........slklb..........",
      "....sss..slkpklb..sss....",
      "...slllssslkprrklbsslllb.",
      "..slkkllllkprrrrkllllkkdb",
      "..slkdbllbkrrrrRkblbddkdb",
      "...sbbbdddbkrrRkbdddbbbd.",
      "....ddd..ddbkRkbdd..ddd..",
      "..........ddbkbdd........",
      "............ddd..........",
    ],
    palette,
  );
  pixels.stamp(crest, Math.floor((pixels.width - crest.width) / 2), 0);
}

/** Corde tressée, et une bouée à la couleur du palier à chaque coin. */
function buoys(pixels: Pixels, colors: Colors): void {
  const [d, b, l] = colors;
  const rope = ["#8a5a2b", "#c98f4e", "#eec083", "#fbe0b0", "#eec083", "#c98f4e"];
  band(pixels, (along, deep, side) => {
    if (deep === 0 || deep === 6) return null;
    const lit = side === "top" || side === "left";
    const twist = rope[(along + deep * (lit ? 1 : 5)) % 6]!;
    return deep === 5 && twist !== rope[0] ? rope[1]! : twist;
  });
  // Le jour laissé par la corde, côté panneau.
  const { width, height } = pixels;
  const edge = MARGIN + BORDER - 1;
  for (let x = edge; x < width - edge; x++) for (const y of [edge, height - 1 - edge]) pixels.set(x, y, INK);
  for (let y = edge; y < height - edge; y++) for (const x of [edge, width - 1 - edge]) pixels.set(x, y, INK);
  const ring = new Pixels(21, 21);
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 21; x++) {
      const [dx, dy] = [x - 10, y - 10];
      const far = Math.hypot(dx, dy);
      if (far > 9.4 || far < 3.8) continue;
      // Quatre bandes de couleur dans les diagonales, du blanc entre elles.
      const colored = Math.abs(Math.abs(dx) - Math.abs(dy)) < 4.2;
      const light = -(dx + dy) / 12 + (far > 8.2 || far < 4.8 ? -0.35 : 0.1);
      ring.set(x, y, colored ? (light > 0.2 ? l : light > -0.6 ? b : d) : light > -0.1 ? "#ffffff" : light > -0.7 ? "#d9e3ea" : "#a9b8c4");
    }
  corners(pixels, ring.outline());
}

/** Vagues qui déferlent en haut, bassin en bas, coquillage et étoile de mer aux coins. */
function waves(pixels: Pixels, colors: Colors): void {
  const [d, b, l] = colors;
  const [deepBlue, blue, sky, foam] = ["#0f6a9c", "#1f97cf", "#63cdf0", "#ffffff"];
  band(pixels, (along, deep) => {
    if (deep === 6) return d;
    if (deep === 5) return l;
    if (deep === 4) return b;
    return deep === 0 ? sky : deep === 1 || (along + deep * 3) % 11 < 3 ? blue : deepBlue;
  });
  const crest = ["....wwww....", "..wwwcccww..", ".wwccbbbcww.", "wwcbbb..bcw.", "wcbbb....cw.", "cbbbb...ww..", "bbbbbb......", "bbbbbbb....b", "bbbbbbbbbbbb"];
  const tint: Record<string, string> = { w: foam, c: sky, b: blue };
  const span = pixels.width - 2 * MARGIN;
  const count = Math.floor(span / 12);
  const start = MARGIN + Math.floor((span - count * 12) / 2);
  for (let i = 0; i < count; i++) {
    // Les deux moitiés déferlent vers le centre.
    const flip = i >= count / 2;
    crest.forEach((row, y) => [...row].forEach((letter, x) => tint[letter] && pixels.set(start + i * 12 + (flip ? 11 - x : x), 1 + y, tint[letter])));
  }
  const palette = tierPalette(colors);
  const shell = sprite(
    [
      "......ss.......",
      "...ssllbllss...",
      "..slblslblsbl..",
      ".slblslblslbdb.",
      ".slblslblslbdb.",
      "slblsllbllsbldb",
      "slblsllbllsbldb",
      ".lblslbllsbldb.",
      "..blblblblbdb..",
      "...bblblbdbd...",
      "....dbbbbdd....",
      "...bssdbsldd...",
      "...dddddddd....",
    ],
    palette,
  );
  corners(pixels, shell, "bottom");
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
  band(pixels, () => "#f4ead0");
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

const painters: Record<TrophyFrame, (pixels: Pixels, colors: Colors) => void> = { sculpted, buoys, waves, bamboo, mosaic };

/** Le panneau entier, ornements compris. */
export function drawFrame(frame: TrophyFrame, colors: Colors, width: number, height: number): Pixels {
  const pixels = new Pixels(width, height);
  ground(pixels);
  painters[frame](pixels, colors);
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
