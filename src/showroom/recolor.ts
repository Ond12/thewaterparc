import { closest, labOf, type Lab } from "../game/art/lab.ts";
import { PICTURE_URLS } from "../game/sprites.ts";
import type { Style } from "./styles.ts";

type Rgb = [number, number, number];
const rgbOf = (hex: string): Rgb => [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
/** L'écart de clarté compte un peu plus que l'écart de teinte : le relief reste lisible. */
const weigh = ([l, a, b]: Lab): Lab => [l * 1.26, a, b];

/** Pour un style, la couleur qui remplace chaque couleur du jeu. */
export function matcherOf({ colors, light: [black, white], middle = 1, vivid, tint }: Style): (rgb: Rgb) => Rgb {
  const choices = colors.map(rgbOf);
  const labs = choices.map((rgb) => weigh(labOf(...rgb)));
  return (rgb) => {
    const [l, a, b] = labOf(...rgb);
    return choices[closest(labs, weigh([black + Math.max(0, l) ** middle * (white - black), a * vivid + tint[0] * l, b * vivid + tint[1] * l]))]!;
  };
}

// Toutes les images du jeu partagent une palette de 256 couleurs, écrite juste après l'en-tête du PNG.
// La changer là recolore l'image entière sans toucher à un seul pixel.
const PALETTE_AT = 41;
/** Fin de la palette, somme de contrôle comprise : 813 octets, soit 1084 caractères en base 64, sans reste. */
const HEAD = 813;
const PREFIX = "data:image/png;base64,";

function checksum(bytes: Uint8Array): number {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return ~crc >>> 0;
}
/** Le début d'un PNG à palette, avec d'autres couleurs. La couleur 0 est transparente. */
export function recolorHead(head: Uint8Array, match: (rgb: Rgb) => Rgb): Uint8Array {
  if (String.fromCharCode(...head.subarray(PALETTE_AT - 4, PALETTE_AT)) !== "PLTE" || head.length !== HEAD) throw new Error("PNG sans palette de 256 couleurs");
  const next = head.slice();
  for (let at = PALETTE_AT + 3; at < HEAD - 4; at += 3) next.set(match([next[at]!, next[at + 1]!, next[at + 2]!]), at);
  new DataView(next.buffer).setUint32(HEAD - 4, checksum(next.subarray(PALETTE_AT - 4, HEAD - 4)));
  return next;
}

/** En développement les images sont des fichiers, dans la page publiée elles sont déjà dans le texte. */
async function textOf(url: string): Promise<string> {
  if (url.startsWith(PREFIX)) return url;
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let text = "";
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return PREFIX + btoa(text);
}
export async function recolor(url: string, match: (rgb: Rgb) => Rgb): Promise<string> {
  const text = await textOf(url);
  const cut = PREFIX.length + (HEAD / 3) * 4;
  const head = Uint8Array.from(atob(text.slice(PREFIX.length, cut)), (letter) => letter.charCodeAt(0));
  return PREFIX + btoa(String.fromCharCode(...recolorHead(head, match))) + text.slice(cut);
}

/** Les images du jeu, ouvertes seulement quand un dessin les demande. `null` tant qu'elles ne sont pas prêtes. */
export class Pictures {
  readonly #open = new Map<string, HTMLImageElement | null>();
  readonly #match: ((rgb: Rgb) => Rgb) | null;
  failed = false;

  constructor(style: Style | null) {
    this.#match = style && matcherOf(style);
  }
  #get(url: string): HTMLImageElement | null {
    const known = this.#open.get(url);
    if (known !== undefined) return known;
    this.#open.set(url, null);
    void this.#load(url).catch(() => (this.failed = true));
    return null;
  }
  async #load(url: string): Promise<void> {
    const image = new Image();
    image.src = this.#match ? await recolor(url, this.#match) : url;
    await image.decode();
    this.#open.set(url, image);
  }
  ground = (): HTMLImageElement | null => this.#get(PICTURE_URLS.ground);
  sheet = (index: number): HTMLImageElement | null => this.#get(PICTURE_URLS.sheets[index]!);
  /** Les deux faces du socle de terre. Dans une palette réduite, le côté à l'ombre est la même teinte assombrie. */
  earth(): readonly [string, string] {
    if (!this.#match) return ["#a9713f", "#7d5030"];
    const rgb = this.#match(rgbOf("a9713f"));
    return [`rgb(${rgb.join(" ")})`, `rgb(${rgb.map((value) => Math.round(value * 0.74)).join(" ")})`];
  }
}
