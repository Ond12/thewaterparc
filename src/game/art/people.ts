import { noise } from "./scenery.ts";

/** Petits personnages en pixels. h cheveux, s peau, e yeux, t haut, c maillot, d ombre. */
const HEAD_FRONT = ["..hhhh..", ".hhhhhh.", ".hsssss.", ".hesse..", "..ssss.."];
const HEAD_BACK = ["..hhhh..", ".hhhhhh.", ".hhhhhh.", ".hhhhhh.", "..hhhh.."];
const BODY = ["..tttt..", ".sttttd.", ".sttttd.", ".sttttd.", "..cccc..", "..cccc.."];
const BODY_SWING = ["..tttt..", ".sttttd.", "s.tttt.d", "..tttt..", "..cccc..", "..cccc.."];
const LEGS = [
  ["..s..d..", "..s..d..", "..s..d..", "..s..d.."],
  ["..s..d..", ".ss..dd.", ".s....d.", ".s......"],
  ["..s..d..", "...sd...", "...sd...", "...sd..."],
  ["..s..d..", ".ss..dd.", ".s....d.", "......d."],
];
const RING = ["..rrrrrr..", ".rwwrrwwr.", "rrr....rrr", ".rrrrrrrr.", "..rwwrwr.."];
const LYING = ["hh........", "hssttttcc..", "hsstttccsss", "..dtttccdss"];

export const LOOKS = 28;
export const POSES = ["front0", "front1", "front2", "front3", "back0", "back1", "back2", "back3", "swim", "ring", "lie", "wade"] as const;
export type Pose = (typeof POSES)[number];
/** Le bas du personnage est toujours au milieu, en bas de l'image. */
export const PERSON = { width: 12, height: 18 } as const;

const SKINS = [0xffd9b0, 0xf2bd8c, 0xd99a66, 0xa86b41, 0x74462b];
const HAIR = [0x3a2418, 0x6b3f1f, 0xc98f3a, 0x1d1a22, 0xb5502a, 0xe8d39a];
const SUITS = [0xe2433b, 0x2f7fd6, 0xffc929, 0x4fae3f, 0xf0569c, 0x8d58c9, 0xff8a2b, 0x19b0b5, 0xffffff];

function lookOf(look: number): Record<string, number> {
  const choose = (list: readonly number[], salt: number) => list[Math.floor(noise(look + 1, salt) * list.length)]!;
  const skin = choose(SKINS, 1);
  const suit = choose(SUITS, 3);
  const dark = ((skin >> 1) & 0x7f7f7f) + ((skin >> 2) & 0x3f3f3f);
  // Torse nu, maillot une pièce ou tee-shirt.
  const kind = noise(look + 1, 9);
  const top = kind < 0.4 ? skin : kind < 0.8 ? suit : choose(SUITS, 5);
  return { h: choose(HAIR, 2), s: skin, d: dark, e: 0x2a1d1a, t: top, c: suit, r: choose(SUITS, 6), w: 0xffffff };
}

export function drawPerson(look: number, pose: Pose): ImageData {
  const image = new ImageData(PERSON.width, PERSON.height);
  const colors = lookOf(look);
  const child = noise(look + 1, 12) > 0.75;
  const stamp = (rows: readonly string[], left: number, top: number) =>
    rows.forEach((row, y) =>
      [...row].forEach((key, x) => {
        const color = colors[key];
        if (color === undefined || x + left >= PERSON.width || y + top < 0 || y + top >= PERSON.height) return;
        image.data.set([(color >> 16) & 255, (color >> 8) & 255, color & 255, 255], ((y + top) * PERSON.width + x + left) * 4);
      }),
    );
  if (pose === "lie") stamp(LYING, 0, PERSON.height - 4);
  else if (pose === "swim" || pose === "ring") {
    stamp(HEAD_FRONT, 2, PERSON.height - 7);
    stamp(["..ssss..", ".s....d."], 2, PERSON.height - 2);
    if (pose === "ring") {
      stamp(RING, 1, PERSON.height - 5);
      stamp(["..ssss.."], 2, PERSON.height - 3);
    }
  } else {
    const back = pose.startsWith("back");
    const step = pose === "wade" ? 0 : Number(pose.at(-1));
    const body = (step % 2 ? BODY_SWING : BODY).filter((_, i) => !child || (i !== 2 && i !== 4));
    const legs = pose === "wade" ? [] : LEGS[step]!.slice(child ? 1 : 0);
    const top = PERSON.height - legs.length - body.length - 5;
    stamp(legs, 2, PERSON.height - legs.length);
    stamp(body, 2, top + 5);
    stamp(back ? HEAD_BACK : HEAD_FRONT, 2, top);
  }
  return image;
}
