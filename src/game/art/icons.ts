import type { AnimationId } from "../../core/animations.ts";
import type { BuffId } from "../../core/buffs.ts";
import type { WeatherId } from "../../core/weather.ts";
import { blend, contains, oval, type Baker, type Flat, type Paint, type Vec } from "./baker.ts";
import { chuteShort } from "./attractions.ts";
import { BLUE, DARK, GREEN, ORANGE, parasol, PINK, RED, ring, stripes, TAU, TEAL, WHITE, WOOD, YELLOW } from "./furniture.ts";

const GOLD = 0xffb91f;
const SKIN = 0xf5c396;

function star(cx: number, cz: number, r: number, inner = 0.48): Flat[] {
  return Array.from({ length: 10 }, (_, i): Flat => {
    const [a, d] = [Math.PI / 2 + (i / 10) * TAU, i % 2 ? r * inner : r];
    return [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
  });
}
function cloud(b: Baker, color: number, z = 0.6): void {
  for (const [x, y, dz, r] of [[0.15, 0.85, 0, 0.26], [0.5, 0.5, 0.12, 0.38], [0.85, 0.15, 0, 0.27], [0.36, 0.72, -0.1, 0.27], [0.7, 0.36, -0.08, 0.28]] as const) b.ball(x, y, z + dz, r, color, 0.8);
}
function sun(b: Baker, color: number, z = 0.65): void {
  b.glow = 0.55;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    // Rayons dans le plan de l'écran
    const at = (r: number, turn = 0): Vec => [0.5 + Math.cos(a + turn) * r * 0.7, 0.5 - Math.cos(a + turn) * r * 0.7, z + Math.sin(a + turn) * r * 1.05];
    b.triangle(at(0.36, -0.2), at(0.36, 0.2), at(0.62), blend(color, ORANGE, 0.45), false);
  }
  b.ball(0.5, 0.5, z, 0.36, color);
  b.glow = 0;
}
function person(b: Baker, x: number, y: number, color: number, hair: number, scale = 1): void {
  b.cone(x, y, 0, 0.27 * scale, 0.17 * scale, 0.46 * scale, color);
  b.ball(x, y, 0.46 * scale, 0.17 * scale, color, 0.7);
  b.ball(x, y, 0.76 * scale, 0.22 * scale, SKIN);
  b.ball(x - 0.02, y - 0.03, 0.83 * scale, 0.225 * scale, (_x, _y, z) => (z > 0.78 * scale ? hair : null), 0.95);
}
const wave: Paint = (x, y) => (Math.sin((x - y) * 13 + Math.sin((x + y) * 6)) > 0.72 ? 0xe9ffff : 0x3fc0e2);

export type IconId =
  | "coin" | "gain" | "ticket" | "people" | "star" | WeatherId
  | "pools" | "slides" | "family" | "services"
  | "manage" | "show" | "staff" | "goals" | "buffs" | "achievements" | "history" | "save" | `launch-${AnimationId}` | `buff-${BuffId | "modelPark"}`;

/** Icônes de l'interface, faites comme le reste du parc. Chacune tient dans une case. */
export const UI_ICONS: Record<IconId, (b: Baker) => void> = {
  coin(b) {
    b.gloss = 1;
    // Une pièce debout, face à nous
    const face = (r: number) => oval(0.5, 0.55, r, r * 1.08, 2, 40);
    b.plate(face(0.5), 0.4, 0.16, (x, _y, z) => {
      const far = Math.hypot(x - 0.5, (z - 0.55) / 1.08);
      if (far > 0.4) return GOLD;
      return Math.abs(z - 0.55 - Math.sin((x - 0.5) * 11) * 0.07) < 0.055 ? 0xfff1b0 : 0xe89a12;
    }, 0xd98a10);
    b.gloss = 0;
  },
  gain(b) {
    b.gloss = 0.8;
    for (let i = 0; i < 4; i++) b.cone(0.25, 0.8, i * 0.13, 0.31, 0.31, 0.105, i % 2 ? 0xe89a12 : GOLD, 0xffd35c);
    b.gloss = 0.4;
    b.plate([[0.42, 0.1], [0.68, 0.1], [0.68, 0.6], [0.92, 0.6], [0.55, 1.08], [0.18, 0.6], [0.42, 0.6]], 0.1, 0.16, 0x4fc04a, 0x2b7f33);
    b.gloss = 0;
  },
  ticket(b) {
    const shape: Flat[] = [[-0.1, 0.28], [1.1, 0.28], [1.1, 0.46], [1.02, 0.55], [1.1, 0.64], [1.1, 0.84], [-0.1, 0.84], [-0.1, 0.64], [-0.02, 0.55], [-0.1, 0.46]];
    b.plate(shape, 0.4, 0.1, (x, _y, z) => (Math.abs(x - 0.8) < 0.025 && (z * 12) % 1 < 0.55 ? 0xb4245f : contains(star(0.36, 0.56, 0.2), x, z) ? 0xfff1b0 : z < 0.35 || z > 0.77 ? 0xffa6cb : PINK), 0xb4245f);
  },
  people(b) {
    person(b, 0.15, 0.55, TEAL, 0x6b3f1f, 0.9);
    person(b, 0.85, 0.25, ORANGE, 0x2b2230, 0.9);
    person(b, 0.62, 0.78, RED, 0xe0a040);
  },
  star(b) {
    b.gloss = 0.7;
    b.plate(star(0.5, 0.55, 0.62), 0.4, 0.17, (x, _y, z) => (contains(star(0.5, 0.55, 0.42), x, z) ? 0xffe066 : 0xffc02a), 0xd98a10);
    b.gloss = 0;
  },
  sun: (b) => sun(b, 0xffd23f),
  heatwave(b) {
    sun(b, 0xff8a2b, 0.75);
    b.glow = 0.3;
    for (const s of [-0.28, 0, 0.28]) for (let i = 0; i < 12; i++) b.ball(0.9 + s * 0.7 + Math.sin(i * 0.9) * 0.05, 0.9 - s * 0.7, 0.05 + i * 0.03, 0.04, RED);
    b.glow = 0;
  },
  clouds(b) {
    b.glow = 0.1;
    cloud(b, 0xf4f8ff);
  },
  rain(b) {
    b.glow = 0.1;
    cloud(b, 0xa9b9d2, 0.85);
    b.glow = 0.3;
    for (let i = 0; i < 7; i++) b.line([0.02 + i * 0.16, 0.98 - i * 0.16, 0.42 - (i % 2) * 0.12], [0.08 + i * 0.16, 1.0 - i * 0.16, 0.2 - (i % 2) * 0.12], 0x3f9ff0, 3);
  },

  pools(b) {
    const shape = oval(0.5, 0.5, 0.56, 0.56, 4);
    b.floor(-0.2, -0.2, 1.4, 1.4, (x, y) => (contains(oval(0.5, 0.5, 0.68, 0.68, 4), x, y) && !contains(shape, x, y) ? WHITE : null), 0.06);
    b.pool(shape, wave, 0x9fdcec, 0.1);
    ring(b, 0.5, 0.5, 0.05, 0.27, RED, 0.12);
  },
  slides(b) {
    chuteShort(b, YELLOW);
  },
  family(b) {
    b.gloss = 0.5;
    b.cone(0.5, 0.5, 0, 0.17, 0.13, 0.5, WHITE);
    b.ball(0.5, 0.5, 0.48, 0.56, (x, y, z) => ([[0, 0], [0.34, 0.1], [0.08, 0.36], [0.3, -0.3], [-0.3, 0.32]].some(([dx = 0, dy = 0]) => Math.hypot(x - 0.5 - dx, y - 0.5 - dy) < 0.12) && z > 0.5 ? WHITE : z < 0.46 ? 0xffd9c4 : RED), 0.85);
    b.gloss = 0;
    for (let i = 0; i < 10; i++) b.line([0.5 + Math.cos(i * 0.63) * 0.53, 0.5 + Math.sin(i * 0.63) * 0.53, 0.38], [0.5 + Math.cos(i * 0.63) * 0.53, 0.5 + Math.sin(i * 0.63) * 0.53, 0.16], 0x7fdcf0, 1.6);
  },
  services(b) {
    // Un cornet de glace et un parasol
    parasol(b, 0.25, 0.3, TEAL, 0.95);
    b.cone(0.85, 0.7, 0.05, 0.03, 0.19, 0.42, (x, y, z) => (Math.sin(Math.atan2(y - 0.7, x - 0.85) * 4 + z * 26) > 0.75 ? 0xb06f2c : 0xe9b058));
    b.ball(0.85, 0.7, 0.55, 0.22, 0xff7fae);
    b.ball(0.85, 0.7, 0.78, 0.09, RED);
  },

  manage(b) {
    // Une planchette et sa liste cochée
    b.box(0.02, 0.36, 0, 0.96, 0.12, 1.2, WOOD, 0xd9a468);
    b.quad([0.1, 0.49, 0.08], [0.9, 0.49, 0.08], [0.9, 0.49, 1.08], [0.1, 0.49, 1.08], (x, _y, z) => {
      const line = Math.floor((z - 0.12) / 0.27);
      const [u, v] = [x, (z - 0.12) % 0.27];
      if (line < 0 || line > 2) return 0xfffdf4;
      if (u > 0.18 && u < 0.34 && v > 0.05 && v < 0.2) return [YELLOW, 0x43ae49, 0x43ae49][line]!;
      return u > 0.42 && u < 0.82 && v > 0.09 && v < 0.16 ? 0x7a8aa3 : 0xfffdf4;
    }, false);
    b.gloss = 0.8;
    b.box(0.3, 0.42, 1.06, 0.4, 0.12, 0.15, 0xc3ced9);
    b.gloss = 0;
  },
  show(b) {
    b.glow = 0.5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const color = [RED, YELLOW, 0x5cc8ff, PINK][i % 4]!;
      for (let k = 2; k < 7; k++) b.ball(0.5 + Math.cos(a) * k * 0.075, 0.5 - Math.cos(a) * k * 0.075, 0.62 + Math.sin(a) * k * 0.1, 0.025 + k * 0.006, color);
    }
    b.ball(0.5, 0.5, 0.62, 0.09, 0xfff3b8);
    b.glow = 0;
  },
  staff(b) {
    // Une casquette et son sifflet
    b.ball(0.45, 0.45, 0.35, 0.46, (_x, _y, z) => (z < 0.35 ? null : RED), 0.95);
    b.cone(0.45, 0.45, 0.28, 0.46, 0.46, 0.1, WHITE);
    b.floor(0.45, 0.45, 0.75, 0.75, (x, y) => (Math.hypot(x - 0.45, y - 0.45) < 0.8 && Math.hypot(x - 0.45, y - 0.45) > 0.44 ? 0xb52c2c : null), 0.3);
    b.ball(0.45, 0.45, 0.8, 0.06, WHITE);
    b.glow = 0.2;
    b.ball(0.74, 0.74, 0.56, 0.1, YELLOW, 1);
    b.glow = 0;
  },
  goals(b) {
    for (const [r, color, z] of [[0.6, RED, 0], [0.45, WHITE, 0.03], [0.3, RED, 0.06], [0.14, WHITE, 0.09]] as const) b.plate(oval(0.5, 0.58, r * 0.92, r, 2, 40), 0.4 + z, 0.05, color, blend(color, DARK, 0.3));
    b.line([0.5, 0.55, 0.58], [0.78, 1.3, 0.98], WOOD, 3);
    b.triangle([0.78, 1.3, 0.98], [0.95, 1.3, 1.02], [0.82, 1.45, 1.12], YELLOW);
  },
  buffs(b) {
    b.gloss = 0.8;
    b.plate([[0.5, 1.15], [0.05, 0.98], [0.05, 0.5], [0.22, 0.22], [0.5, 0.02], [0.78, 0.22], [0.95, 0.5], [0.95, 0.98]], 0.4, 0.15, (x, _y, z) => {
      const [u, v] = [Math.abs(x - 0.5), z - 0.6];
      if (u > 0.36 || z > 0.98 - u * 0.3 || v < -0.44 + u) return 0xffd35c;
      return Math.max(u, Math.abs(v)) < 0.22 && Math.min(u, Math.abs(v)) < 0.075 ? WHITE : 0x43ae49;
    }, 0xd98a10);
    b.gloss = 0;
  },
  achievements(b) {
    b.box(0.22, 0.22, 0, 0.56, 0.56, 0.13, 0x6b4a30, 0x8d5f38);
    b.gloss = 1;
    b.cone(0.5, 0.5, 0.13, 0.17, 0.05, 0.24, GOLD);
    b.cone(0.5, 0.5, 0.36, 0.12, 0.36, 0.22, GOLD, null);
    b.cone(0.5, 0.5, 0.57, 0.36, 0.4, 0.36, GOLD, 0xb87410);
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) {
      const a = (i / 11) * Math.PI;
      b.ball(0.5 + s * (0.28 + Math.sin(a) * 0.17), 0.5 - s * (0.28 + Math.sin(a) * 0.17), 0.72 + Math.cos(a) * 0.17, 0.045, GOLD);
    }
    b.gloss = 0;
  },
  history(b) {
    b.box(-0.05, 0.3, 0, 1.1, 0.4, 0.07, WHITE);
    for (const [i, h] of [0.35, 0.6, 0.5, 0.95].entries()) b.box(0.02 + i * 0.26, 0.36, 0.07, 0.2, 0.28, h, [BLUE, TEAL, YELLOW, GREEN][i]!);
  },
  save(b) {
    b.plate([[0, 0.05], [1, 0.05], [1, 0.9], [0.86, 1.05], [0, 1.05]], 0.4, 0.12, (x, _y, z) => {
      if (z > 0.68 && x > 0.2 && x < 0.76) return x > 0.55 && x < 0.67 && z > 0.74 ? DARK : 0xd5dee8;
      if (z < 0.52 && x > 0.14 && x < 0.86) return z < 0.12 ? BLUE : z % 0.13 < 0.03 ? 0xb9c4d2 : WHITE;
      return BLUE;
    }, 0x1c4f92);
  },
  "launch-advertising"(b) {
    // Un porte-voix
    b.gloss = 0.4;
    const horn: Vec[] = Array.from({ length: 13 }, (_, i): Vec => [0.1 + i * 0.062, 0.75 - i * 0.02, 0.45 + i * 0.02]);
    horn.forEach(([x, y, z], i) => b.ball(x, y, z, 0.1 + i * 0.025, i > 9 ? WHITE : i < 3 ? WHITE : RED, 1, 0.4));
    b.ball(0.92, 0.55, 0.72, 0.3, 0xffd9c4, 1, 0.12);
    b.line([0.3, 0.8, 0.4], [0.26, 0.86, 0.05], DARK, 5);
    b.gloss = 0;
  },
  "launch-show": (b) => UI_ICONS.show(b),
  "launch-cleanup"(b) {
    // Balai et seau
    b.line([0.95, 0.1, 1.2], [0.3, 0.75, 0.32], WOOD, 3.4);
    for (let i = 0; i < 14; i++) b.line([0.3, 0.75, 0.36], [0.05 + i * 0.03, 1.05 - i * 0.03, 0.02], i % 3 ? 0xf0cf5a : 0xd09a30, 2.4);
    b.gloss = 0.5;
    b.cone(0.95, 0.65, 0, 0.2, 0.28, 0.42, stripes(BLUE, 0x4fa0ea, 0.14, 2), 0xe6fbff);
    b.gloss = 0;
    for (const [x, y, z] of [[0.9, 0.6, 0.46], [1.02, 0.7, 0.47], [0.95, 0.75, 0.5]] as Vec[]) b.ball(x, y, z, 0.09, WHITE);
  },

  // Les buffs : une seule forme simple chacun, pour rester lisibles en tout petit.
  "buff-oiledMachines"(b) {
    // Un engrenage et sa goutte d'huile
    const teeth = Array.from({ length: 32 }, (_, i): Flat => {
      const [a, r] = [((i + 0.5) / 32) * TAU, i % 4 < 2 ? 0.62 : 0.47];
      return [0.45 + Math.cos(a) * r, 0.6 + Math.sin(a) * r];
    });
    b.gloss = 0.6;
    b.plate(teeth, 0.35, 0.17, (x, _y, z) => {
      const far = Math.hypot(x - 0.45, z - 0.6);
      return far < 0.17 ? DARK : far < 0.25 ? 0x7f8ea3 : 0xb9c6d6;
    }, 0x66758c);
    b.gloss = 1;
    const drop = Array.from({ length: 24 }, (_, i): Flat => {
      const a = (i / 24) * TAU;
      return [0.93 + Math.sin(a) * 0.23 * Math.sin(a / 2), 0.3 + Math.cos(a) * 0.32];
    });
    b.plate(drop, 0.75, 0.12, (x, _y, z) => (Math.hypot(x - 0.87, z - 0.16) < 0.05 ? 0xfff1b0 : YELLOW), 0xc98a12);
    b.gloss = 0;
  },
  "buff-sparklingPark"(b) {
    b.glow = 0.35;
    for (const [x, z, r, color] of [[0.42, 0.55, 0.62, 0x5fd4f5], [1.02, 1.08, 0.3, YELLOW], [1.0, 0.18, 0.25, 0x9fe9ff]] as const) {
      const shape = Array.from({ length: 8 }, (_, i): Flat => [x + Math.cos((i / 8) * TAU) * r * (i % 2 ? 0.34 : 0.92), z + Math.sin((i / 8) * TAU) * r * (i % 2 ? 0.34 : 1)]);
      b.plate(shape, 0.4, 0.1, (px, _y, pz) => (Math.abs(px - x) + Math.abs(pz - z) < r * 0.3 ? 0xffffff : color), blend(color, BLUE, 0.6));
    }
    b.glow = 0;
  },
  "buff-wordOfMouth"(b) {
    // Une bulle avec une étoile
    b.glow = 0.4;
    const bubble = oval(0.5, 0.68, 0.64, 0.46, 3, 40).filter(([x, z]) => z > 0.3 || x > 0.42 || x < 0.12);
    const tail: Flat[] = [[0.1, 0.36], [0.06, -0.02], [0.46, 0.3]];
    b.plate(tail, 0.4, 0.12, 0xfffdf4, 0x9fb0c8);
    b.plate(bubble, 0.4, 0.13, (x, _y, z) => (contains(star(0.5, 0.67, 0.34), x, z) ? ORANGE : contains(oval(0.5, 0.68, 0.57, 0.39, 3, 40), x, z) ? 0xfffdf4 : TEAL), 0x0d6b70);
    b.glow = 0;
  },
  "buff-guardedSwim"(b) {
    // Une bouée debout
    b.gloss = 0.5;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      b.ball(0.5 + Math.cos(a) * 0.44, 0.45, 0.62 + Math.sin(a) * 0.46, 0.17, (i + 3) % 12 < 6 ? RED : WHITE);
    }
    b.gloss = 0;
  },
  "buff-expressQueue"(b) {
    // Un éclair
    b.glow = 0.6;
    b.plate([[0.62, 1.3], [0.08, 0.56], [0.42, 0.56], [0.26, -0.06], [0.94, 0.76], [0.58, 0.76], [0.92, 1.3]], 0.4, 0.17, 0xffd02e, 0xd9760f);
    b.glow = 0;
  },
  "buff-unitedTeam"(b) {
    // Deux employés en casquette, un cœur au-dessus
    for (const [x, y, color] of [[0.08, 0.72, TEAL], [0.82, 0.0, ORANGE]] as const) {
      person(b, x, y, color, RED, 1);
    }
    b.glow = 0.4;
    const heart = Array.from({ length: 36 }, (_, i): Flat => {
      const a = (i / 36) * TAU;
      return [0.45 + 0.0185 * 16 * Math.sin(a) ** 3, 1.24 + 0.0185 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))];
    });
    b.plate(heart, 0.36, 0.12, 0xf0457f, 0xa3204f);
    b.glow = 0;
  },
  "buff-fullBellies"(b) {
    // Un hamburger
    b.gloss = 0.3;
    b.cone(0.5, 0.5, 0.02, 0.5, 0.56, 0.2, 0xe2a04a);
    b.cone(0.5, 0.5, 0.22, 0.6, 0.6, 0.13, 0x7a3f22);
    b.box(0.04, 0.04, 0.35, 0.92, 0.92, 0.06, YELLOW);
    b.cone(0.5, 0.5, 0.41, 0.64, 0.6, 0.09, 0x5cb83f);
    b.cone(0.5, 0.5, 0.5, 0.54, 0.54, 0.08, RED);
    b.ball(0.5, 0.5, 0.57, 0.57, (_x, _y, z) => (z < 0.57 ? null : 0xeaa84f), 0.75);
    b.gloss = 0;
    for (const [x, y] of [[0.5, 0.5], [0.75, 0.55], [0.55, 0.8], [0.8, 0.8], [0.25, 0.65], [0.65, 0.25]] as const) {
      const far = Math.hypot(x - 0.5, y - 0.5);
      b.ball(x, y, 0.57 + 0.75 * Math.sqrt(0.57 ** 2 - far ** 2), 0.045, 0xfff0c4);
    }
  },
  "buff-modelPark"(b) {
    // Une couronne
    b.gloss = 1;
    b.cone(0.5, 0.5, 0.05, 0.5, 0.52, 0.24, (_x, _y, z) => (z < 0.1 || z > 0.24 ? 0xffd35c : GOLD), null);
    for (let i = 0; i < 8; i++) {
      const at = (k: number): Vec => [0.5 + Math.cos((k / 8) * TAU) * 0.52, 0.5 + Math.sin((k / 8) * TAU) * 0.52, 0.29];
      const tip: Vec = [0.5 + Math.cos(((i + 0.5) / 8) * TAU) * 0.62, 0.5 + Math.sin(((i + 0.5) / 8) * TAU) * 0.62, 0.86];
      b.triangle(at(i), at(i + 1), tip, GOLD);
      b.ball(...tip, 0.075, [RED, 0x5cc8ff][i % 2]!);
      b.ball(0.5 + Math.cos((i / 8) * TAU) * 0.52, 0.5 + Math.sin((i / 8) * TAU) * 0.52, 0.17, 0.05, [PINK, 0x4fc04a][i % 2]!);
    }
    b.gloss = 0;
  },
};
