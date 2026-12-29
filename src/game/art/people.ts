import { PERSON, type Pose } from "../looks.ts";
import { blend, newPicture, noise, type Picture } from "./baker.ts";

/**
 * Petits personnages en pixels, éclairés par la gauche. h cheveux, H cheveux à l'ombre, s peau, d peau à l'ombre, e yeux,
 * t haut, T haut à l'ombre, c maillot, C maillot à l'ombre, f claquettes.
 */
const HEAD_FRONT = ["..hhhH..", ".hhhhhH.", ".hssssH.", ".sesedd.", ".sssssd.", "..sssd.."];
const HEAD_BACK = ["..hhhH..", ".hhhhhH.", ".hhhhHH.", ".hhhhHH.", ".shhHHd.", "..sssd.."];
const LONG_FRONT = ["..hhhH..", ".hhhhhH.", ".hssssH.", "hhesedHH", "hhsssdHH", "h.sssd.H"];
const LONG_BACK = ["..hhhH..", ".hhhhhH.", ".hhhhHH.", "hhhhhHHH", "hhhhhHHH", ".hhhHHH."];
const BODY = ["..tttT..", ".sttttTd", ".sttttTd", ".sttttTd", ".dttttTd", "..cccC..", "..cccC.."];
const SWING_LEFT = ["..tttT..", ".sttttTd", ".sttttTd", "s.ttttTd", "s.tttT.d", "..cccC..", "..cccC.."];
const SWING_RIGHT = ["..tttT..", ".sttttTd", ".sttttTd", ".sttttTd", "s.tttT.d", "..cccC.d", "..cccC.."];
const LEGS = [
  ["..s.dd..", "..s..d..", "..s..d..", "..s..d..", "..f..f.."],
  ["..s..d..", ".ss..d..", ".s...dd.", ".f....d.", "......f."],
  ["..s.dd..", "..s.d...", "...sd...", "...sd...", "...ff..."],
  ["..s..d..", "..s..dd.", ".ss...d.", ".s....f.", ".f......"],
];
const RING = ["...rrrRRR...", ".rrwwrrwwRR.", "rrwr....rwRR", "rrr......RRR", ".rrwwrrwwRR.", "..rrrRRRRR.."];
const LYING = ["..hh............", ".hhsd...........", "hhsssttttccc....", ".hssttttTcccssss", "...sddTTTCCCdddf"];

const SKINS = [0xffdcb8, 0xf5c396, 0xdf9f6c, 0xad6f45, 0x7b4b30];
const HAIR = [0x40281a, 0x75461f, 0xd79c3c, 0x23202c, 0xc05a2c, 0xf0dda0, 0xb9b4b4];
const SUITS = [0xe2433b, 0x2f7fd6, 0xffc929, 0x4fae3f, 0xf0569c, 0x8d58c9, 0xff8a2b, 0x19b0b5, 0xf6f1e4];
const NIGHT = 0x24183c;

type Colors = Record<string, number>;
type Style = { colors: Colors; child: boolean; long: boolean; hat: "none" | "straw" | "cap" | "band"; glasses: boolean; carry: "none" | "towel" | "bag" | "ring" | "balloon" | "cone" | "camera" };

function styleOf(look: number): Style {
  const luck = (salt: number) => noise(look + 1, salt);
  const choose = <T>(list: readonly T[], salt: number): T => list[Math.floor(luck(salt) * list.length)]!;
  const skin = choose(SKINS, 1);
  const suit = choose(SUITS, 3);
  const hair = choose(HAIR, 2);
  // Torse nu, maillot une pièce ou tee-shirt.
  const kind = luck(9);
  const top = kind < 0.34 ? skin : kind < 0.7 ? suit : choose(SUITS, 5);
  const [accent, ring] = [choose(SUITS, 7), choose(SUITS.slice(0, 8), 6)];
  const dim = (color: number) => blend(color, NIGHT, 0.32);
  const child = luck(12) > 0.72;
  return {
    colors: {
      h: hair, H: dim(hair), s: skin, d: blend(skin, 0x7a2f3a, 0.3), e: 0x2a1d2a, t: top, T: top === skin ? blend(skin, 0x7a2f3a, 0.3) : dim(top), c: suit, C: dim(suit), f: accent,
      r: ring, R: dim(ring), w: 0xffffff, a: accent, A: dim(accent), y: 0xf0cf7a, Y: 0xc79a4a, k: 0x23263a, g: 0xe9b058, p: 0xff8fbd, o: 0xffffff,
    },
    child,
    long: luck(13) > 0.55,
    hat: choose(["none", "none", "none", "straw", "cap", "cap", "band"], 14),
    glasses: luck(15) > 0.72,
    carry: child ? choose(["none", "ring", "balloon", "cone", "ring"], 16) : choose(["none", "none", "towel", "bag", "camera", "bag", "towel", "cone"], 16),
  };
}

export function drawPerson(look: number, pose: Pose): Picture {
  const image = newPicture(PERSON.width, PERSON.height);
  const { colors, child, long, hat, glasses, carry } = styleOf(look);
  const dot = (key: string, x: number, y: number) => {
    const color = colors[key];
    if (color === undefined || x < 0 || x >= PERSON.width || y < 0 || y >= PERSON.height) return;
    image.data.set([(color >> 16) & 255, (color >> 8) & 255, color & 255, 255], (y * PERSON.width + x) * 4);
  };
  const stamp = (rows: readonly string[], left: number, top: number) => rows.forEach((row, y) => [...row].forEach((key, x) => dot(key, x + left, y + top)));
  const floor = PERSON.height - 1;
  const head = (back: boolean, top: number) => {
    stamp(back ? (long ? LONG_BACK : HEAD_BACK) : long ? LONG_FRONT : HEAD_FRONT, 5, top);
    if (glasses && !back) stamp([".kkkkk"], 5, top + 3);
    if (hat === "straw") stamp(["..yyyY..", ".aaaaAA.", "yyyyyyYY"], 5, top - 1);
    if (hat === "cap") stamp(back ? ["..aaaA..", ".aaaaAA."] : ["..aaaA..", ".aaaaAA.", "aaaa...."], 5, top);
    if (hat === "band") stamp([".aaaaAA."], 5, top + 1);
  };
  if (pose === "lie") stamp(LYING, 1, floor - 5);
  else if (pose === "swim" || pose === "ring") {
    if (pose === "ring") {
      stamp(RING, 3, floor - 6);
      stamp(["..tttT..", ".sttttTd"], 5, floor - 5);
      head(false, floor - 11);
      stamp(["rr", "wr"], 4, floor - 2);
    } else {
      stamp(["..ssdd..", ".ssssdd.", "s......d"], 5, floor - 3);
      head(false, floor - 9);
      stamp(["oo....oo"], 5, floor);
    }
  } else {
    const back = pose.startsWith("back");
    const wading = pose === "wade";
    const step = wading ? 0 : Number(pose.at(-1));
    const body = (step === 1 ? SWING_LEFT : step === 3 ? SWING_RIGHT : BODY).filter((_, i) => !child || (i !== 2 && i !== 5));
    const legs = wading ? [] : LEGS[step]!.filter((_, i) => !child || (i !== 1 && i !== 2));
    // Un petit rebond à chaque pas
    const bob = step % 2;
    const top = floor + 1 - legs.length - body.length - 6 + bob;
    const front = () => {
      if (carry === "towel") stamp(["aaa", "wAA", "aaa", "wAA", "aaa"], 5, top + 6);
      if (carry === "bag") stamp(back ? [".aaaA.", ".aaaA.", ".AAAA."] : ["a", "a"], back ? 6 : 6, top + 7);
      if (carry === "ring") stamp([".rwR.", "r...R", "w...w", "R...R", ".RwR."], 0, floor - legs.length - 4);
      if (carry === "camera" && !back) stamp(["kkk", "kok"], 8, top + 8);
      if (carry === "cone") stamp(["pp", "pp", "gg", ".g"], 3, top + 7);
    };
    if (carry === "balloon") {
      stamp([".rrR.", "rwrrR", "rrrrR", "rrrRR", ".rRR.", "..k..", "...k.", "...k.", "..k..", "..k.."], 13, top - 5);
      for (let y = top + 5; y < top + 9; y++) dot("k", 14, y);
    }
    stamp(legs, 5, floor + 1 - legs.length);
    stamp(body, 5, top + 6);
    head(back, top);
    front();
  }
  outline(image);
  return image;
}

/** Contour foncé et transparent, pour se détacher des dalles sans trait noir. */
function outline({ width, height, data }: Picture): void {
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] === 255;
  const dark: number[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (!solid(x, y) && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y - 1) || solid(x, y + 1))) dark.push((y * width + x) * 4);
  for (const at of dark) data.set([24, 26, 66, 92], at);
}
