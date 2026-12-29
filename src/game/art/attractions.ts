import type { ModelId } from "../../core/catalog.ts";
import { COASTER, COASTER_POOL, FALL, FALL_POOL, HELIX, LANES, LARGE, LOUNGERS, PLAY, RACE_POOL, RIVER_IN, RIVER_OUT, SPORT, STRAIGHT, STRAIGHT_POOL, TUBE_POOL, paddle, small } from "../fun.ts";
import { blend, contains, curve, edgeDistance, noise, oval, type Baker, type Flat, type Paint, type Vec } from "./baker.ts";
import {
  bag, basin, bin, BLUE, cladding, DARK, flowers, foliage, GREEN, ladder, lawn, lifebuoy, lifeguardChair, lounger, ORANGE, palm, parasol, paving, PINK, planks, planter, PURPLE, railing, RED, ring, rock,
  sand, shingles, sign, spot, STEEL, stripes, table, TAU, TEAL, towel, water, WHITE, WOOD, YELLOW,
} from "./furniture.ts";

/** Dessine une attraction. `t` va de 0 à 1 sur un cycle d'animation de l'eau. */
export type Draw = (b: Baker, t: number) => void;
type At = (x: number, y: number, z: number) => number;

/** Le profil d'un toboggan ouvert, avec son rebord. */
function chute(r: number): Flat[] {
  const h = r * 0.62;
  const arc = Array.from({ length: 9 }, (_, i): Flat => {
    const a = Math.PI + (i / 8) * Math.PI;
    return [Math.cos(a) * r, h + Math.sin(a) * (h + 0.04)];
  });
  return [[-r - 0.07, h - 0.02], [-r - 0.07, h + 0.025], ...arc, [r + 0.07, h + 0.025], [r + 0.07, h - 0.02]];
}
const tube = (r: number): Flat[] => Array.from({ length: 17 }, (_, i): Flat => [Math.cos((i / 16) * TAU) * r, r + Math.sin((i / 16) * TAU) * r]);

/** Toboggan ouvert : coque brillante, brides boulonnées et filet d'eau. */
function slide(b: Baker, path: readonly Vec[], r: number, color: number, t: number, every = 9): void {
  b.gloss = 0.75;
  b.sweep(path, chute(r), color);
  for (let i = every; i < path.length - 2; i += every) b.sweep([path[i]!, path[i + 1]!], chute(r + 0.022), blend(color, 0x1c1840, 0.3));
  b.gloss = 0.5;
  for (let i = 1; i < path.length; i++) {
    const phase = (((i - t * 4) % 4) + 4) % 4;
    const flow: Flat[] = [[-r * 0.5, 0.02], [0, 0.005], [r * 0.5, 0.02]];
    b.sweep([path[i - 1]!, path[i]!], flow, phase < 1 ? 0xf4ffff : phase < 2 ? 0xb8f0f8 : 0x7fdcf0);
  }
  b.gloss = 0;
}

/** Un petit toboggan entier, pour l'icône du menu. */
export function chuteShort(b: Baker, color: number): void {
  const path = curve([[0.1, 0.3, 1], [0.35, 0.3, 0.95], [0.75, 0.35, 0.55], [0.9, 0.7, 0.3], [0.6, 1, 0.12], [0.35, 1.05, 0.06]], 7);
  for (const [x, y] of [[0, 0.1], [0, 0.5]] as Flat[]) b.line([x, y, 0], [x, y, 1.15], RED, 3);
  for (let z = 0.15; z < 1; z += 0.2) b.line([0, 0.1, z], [0, 0.5, z], WHITE, 2);
  b.line([0.75, 0.35, 0], [0.75, 0.35, 0.55], WHITE, 3);
  slide(b, path, 0.2, color, 0, 60);
  splash(b, 0.3, 1.05, 0.4, 0.2);
}

/** Pieds d'un toboggan : poteau, collier et socle en béton. */
function posts(b: Baker, path: readonly Vec[], every: number, color: number = STEEL): void {
  for (let i = Math.floor(every / 2); i < path.length; i += every) {
    const [x, y, z] = path[i]!;
    if (z < 0.4) continue;
    b.cone(x, y, 0, 0.13, 0.1, 0.08, 0xcfc8ba);
    b.line([x, y, 0], [x, y, z - 0.03], color, 3);
    b.line([x, y, z - 0.35], [x - 0.24, y, z + 0.02], color, 1.4);
    b.line([x, y, z - 0.35], [x + 0.24, y, z + 0.02], color, 1.4);
  }
}

/** Écume et gouttes à l'arrivée. */
function splash(b: Baker, x: number, y: number, t: number, size = 0.42): void {
  b.glow = 0.35;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399;
    const life = (t + noise(i, 3)) % 1;
    const r = size * (0.25 + life * 0.8);
    b.ball(x + Math.cos(a) * r, y + Math.sin(a) * r, -0.13 + Math.sin(life * Math.PI) * 0.3 * noise(i, 8), 0.05 * (1.2 - life), i % 3 ? 0xffffff : 0xc9f6fb);
  }
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const r = size * (1 + 0.12 * Math.sin(a * 5 + t * TAU));
    b.ball(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, -0.15, 0.045, 0xeafdff, 0.5);
  }
  b.glow = 0;
}

/** Tour d'accès : charpente croisée, escalier à paliers sur le côté, garde-corps, toit à tuiles et fanion. */
function tower(b: Baker, x: number, y: number, w: number, d: number, h: number, color: number, roof: number, t = 0): void {
  const [X, Y] = [x + w, y + d];
  for (const [px, py] of [[x, y], [X, y], [X, Y], [x, Y]] as Flat[]) {
    b.box(px - 0.1, py - 0.1, 0, 0.2, 0.2, 0.08, 0xcfc8ba);
    b.box(px - 0.05, py - 0.05, 0.08, 0.1, 0.1, h + 0.72, WHITE);
  }
  const floors = Math.max(1, Math.round(h / 0.95));
  for (let i = 0; i < floors; i++) {
    const [z, Z] = [(i * h) / floors + 0.06, ((i + 1) * h) / floors - 0.04];
    for (const [a, c] of [[[x, Y], [X, Y]], [[X, y], [X, Y]]] as [Flat, Flat][]) {
      b.line([a[0], a[1], z], [c[0], c[1], Z], STEEL, 1.1);
      b.line([a[0], a[1], Z], [c[0], c[1], z], STEEL, 1.1);
      b.line([a[0], a[1], Z], [c[0], c[1], Z], blend(color, 0xffffff, 0.15), 2);
    }
    // Volées d'escalier en zigzag, à l'intérieur de la charpente
    const steps = 9;
    for (let s = 0; s < steps; s++) {
      const along = (i % 2 ? steps - 1 - s : s) / steps;
      b.box(x + 0.08 + along * (w - 0.3), y + 0.15 + (i % 2) * 0.3, z + ((Z - z) * s) / steps, 0.16, 0.34, 0.045, 0xd9a468);
    }
  }
  b.box(x - 0.12, y - 0.12, h - 0.06, w + 0.24, d + 0.24, 0.1, color, planks(0xd9a468));
  // Garde-corps à barreaux, ouvert devant le toboggan
  const rail = (a: Flat, c: Flat) => {
    for (const z of [h + 0.18, h + 0.36]) b.line([a[0], a[1], z], [c[0], c[1], z], blend(color, 0xffffff, 0.2), 1.5);
    for (let k = 0; k <= 5; k++) b.line([a[0] + ((c[0] - a[0]) * k) / 5, a[1] + ((c[1] - a[1]) * k) / 5, h], [a[0] + ((c[0] - a[0]) * k) / 5, a[1] + ((c[1] - a[1]) * k) / 5, h + 0.36], color, 0.9);
  };
  rail([X + 0.08, y], [X + 0.08, Y]);
  rail([x - 0.08, y], [x - 0.08, Y]);
  rail([x, y - 0.08], [X, y - 0.08]);
  const [cx, cy, top] = [x + w / 2, y + d / 2, h + 0.8];
  // Toit à quatre pans
  const [l, r, f, g] = [x - 0.24, X + 0.24, y - 0.24, Y + 0.24];
  const peak: Vec = [cx, cy, top + 0.62];
  const tiles = shingles(roof);
  b.triangle([l, g, top], [r, g, top], peak, tiles);
  b.triangle([r, f, top], [r, g, top], peak, tiles);
  b.triangle([l, f, top], [r, f, top], peak, tiles);
  b.triangle([l, f, top], [l, g, top], peak, tiles);
  b.line([l, g, top], [r, g, top], WHITE, 2);
  b.line([r, f, top], [r, g, top], WHITE, 2);
  b.line([r, g, top], peak, blend(roof, 0xffffff, 0.45), 1.3);
  b.line(peak, [cx, cy, top + 1.02], WHITE, 1.4);
  pennant(b, cx, cy, top + 1.02, YELLOW, t);
}

/** Petit drapeau qui ondule. */
export function pennant(b: Baker, x: number, y: number, z: number, color: number, t: number, size = 0.4): void {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const at = (k: number, high: boolean): Vec => {
      const s = k / n;
      const sway = Math.sin(s * 5 - t * TAU) * 0.06 * s;
      return [x + s * size, y - s * size * 0.3 + sway, z + (high ? -s * 0.08 : -0.24 + s * 0.08) + sway * 0.5];
    };
    b.quad(at(i, true), at(i + 1, true), at(i + 1, false), at(i, false), i % 2 ? color : blend(color, 0xffffff, 0.18), false);
  }
}

/** Jet d'eau en cloche. */
function jet(b: Baker, from: Vec, to: Vec, high: number, t: number, drops = 12): void {
  b.glow = 0.3;
  for (let i = 0; i < drops; i++) {
    const s = (i + t) / drops;
    const at: Vec = [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s, from[2] + (to[2] - from[2]) * s + Math.sin(s * Math.PI) * high];
    b.ball(...at, 0.035 + s * 0.015, i % 2 ? 0xffffff : 0xb5effa);
  }
  b.glow = 0;
}

function duck(b: Baker, x: number, y: number, r = 0.15): void {
  b.gloss = 0.6;
  b.ball(x, y, -0.07, r, YELLOW, 0.7, 1.2);
  b.ball(x - r * 1.1, y, 0.0, r * 0.4, 0xffdd63, 1);
  b.ball(x + r * 0.45, y + r * 0.2, r * 0.75, r * 0.58, YELLOW);
  b.ball(x + r * 1.05, y + r * 0.35, r * 0.66, r * 0.24, ORANGE, 0.6);
  b.gloss = 0;
  b.ball(x + r * 0.75, y + r * 0.66, r * 0.95, r * 0.12, 0x201830);
}
function beachBall(b: Baker, x: number, y: number, z: number, r: number): void {
  b.gloss = 0.7;
  b.ball(x, y, z, r, (px, py) => [RED, WHITE, YELLOW, WHITE, BLUE, WHITE][Math.floor(((Math.atan2(py - y, px - x) / TAU + 1) * 6) % 6)]!);
  b.gloss = 0;
}

/** Fenêtre vitrée avec son cadre, posée sur un mur face à l'allée. */
function pane(b: Baker, x: number, y: number, z: number, w: number, h: number, frame: number = WHITE): void {
  b.box(x - 0.04, y - 0.04, z - 0.04, w + 0.08, 0.06, h + 0.08, frame);
  b.gloss = 0.4;
  b.quad([x, y + 0.03, z], [x + w, y + 0.03, z], [x + w, y + 0.03, z + h], [x, y + 0.03, z + h], (px, _y, pz) => {
    const slant = (px - x) / w + (pz - z) / h;
    return slant > 0.75 && slant < 0.98 ? 0xe9fbff : slant > 1.06 && slant < 1.15 ? 0xd2f3fb : 0x5fb2d6;
  }, false);
  b.gloss = 0;
  b.line([x + w / 2, y + 0.04, z], [x + w / 2, y + 0.04, z + h], frame, 1);
}
function door(b: Baker, x: number, y: number, color: number, w = 0.45, h = 0.74): void {
  b.box(x - 0.05, y - 0.04, 0, w + 0.1, 0.06, h + 0.05, blend(color, 0xffffff, 0.7));
  const face: Paint = (px, _y, pz) => {
    const [u, v] = [(px - x) / w, pz / h];
    const inset = (low: number, high: number) => u > 0.16 && u < 0.84 && v > low && v < high;
    return inset(0.1, 0.42) || inset(0.52, 0.9) ? blend(color, 0x1c1840, 0.16) : color;
  };
  b.quad([x, y + 0.03, 0], [x + w, y + 0.03, 0], [x + w, y + 0.03, h], [x, y + 0.03, h], face, false);
  b.ball(x + w * 0.88, y + 0.05, h * 0.46, 0.028, YELLOW);
}

export const DRAWINGS: Record<ModelId, Draw> = {
  paddlingPool(b, t) {
    b.floor(0, 0, 4, 4, paving(0xffe2ab, 0xdfba78, [paddle]));
    basin(b, paddle, oval(1.95, 2.05, 1.78, 1.73), water(paddle, t, 0xa4f1f0, 0x58d3e8), 0xff8fbd, PINK);
    // Champignon qui fait la pluie
    b.cone(1.9, 1.9, -0.16, 0.16, 0.11, 0.82, stripes(WHITE, 0xffd9e4, 0.11, 2));
    b.gloss = 0.6;
    b.ball(1.9, 1.9, 0.62, 0.62, (x, y, z) => ([[0, 0], [0.33, 0.12], [-0.12, 0.35], [0.12, -0.36], [-0.36, -0.1], [0.42, -0.22], [0.27, 0.44], [-0.32, 0.4], [0.5, 0.24]].some(([dx = 0, dy = 0]) => Math.hypot(x - 1.9 - dx, y - 1.9 - dy) < 0.1) && z > 0.64 ? WHITE : z < 0.6 ? 0xffd9c4 : RED), 0.66);
    b.gloss = 0;
    b.glow = 0.3;
    for (let i = 0; i < 22; i++) {
      const [c, s] = [Math.cos((i / 22) * TAU) * 0.6, Math.sin((i / 22) * TAU) * 0.6];
      for (let k = 0; k < 3; k++) {
        const z = 0.5 - (((t + noise(i, 1) + k) % 3) / 3) * 0.62;
        b.line([1.9 + c, 1.9 + s, z], [1.9 + c, 1.9 + s, z - 0.1], 0xe8fdff, 0.9);
      }
    }
    b.glow = 0;
    duck(b, 0.95, 2.95);
    duck(b, 3.05, 1.3, 0.12);
    // Baleine cracheuse
    b.gloss = 0.5;
    b.ball(2.75, 2.85, -0.05, 0.3, (_x, _y, z) => (z < 0 ? 0xdff2fa : 0x3f93da), 0.75, 1.25);
    b.quad([2.42, 2.85, 0.05], [2.2, 2.72, 0.24], [2.14, 2.85, 0.16], [2.3, 2.9, 0.02], 0x3f93da);
    b.quad([2.42, 2.85, 0.05], [2.2, 2.98, 0.24], [2.14, 2.87, 0.16], [2.3, 2.84, 0.02], 0x3f93da);
    b.gloss = 0;
    b.ball(3.0, 3.02, 0.06, 0.03, 0x201830);
    for (const s of [-0.25, 0, 0.25]) jet(b, [2.75, 2.85, 0.17], [2.75 + s, 2.85 - s, -0.1], 0.38, t, 7);
    beachBall(b, 3.6, 3.55, 0.13, 0.13);
    parasol(b, 3.55, 0.5, PINK, 0.9);
    // Jouets de plage
    b.cone(0.45, 3.5, 0, 0.07, 0.1, 0.14, BLUE, 0xf0d28f);
    b.cone(0.68, 3.66, 0, 0.09, 0.02, 0.13, 0xf0d28f, null);
    b.line([0.3, 3.7, 0.03], [0.5, 3.78, 0.03], RED, 1.6);
    railing(b, [[0.1, 1.3], [0.1, 0.1], [2.6, 0.1]], TEAL, 0.3);
    sign(b, 0.5, 0.6, TEAL, "drop");
    towel(b, 2.35, 3.68, YELLOW, true);
  },

  smallPool(b, t) {
    b.floor(0, 0, 5, 4, paving(0xf5dfb6, 0xd2b27c, [small]));
    basin(b, small, oval(2.35, 2.05, 1.95, 1.45, 7), water(small, t));
    ladder(b, 4.02, 1.55);
    parasol(b, 4.6, 0.55, ORANGE);
    lounger(b, 4.45, 1.1, 0x49a6e8);
    lounger(b, 4.45, 2.75, 0x49a6e8);
    towel(b, 0.5, 3.63, RED, true);
    towel(b, 1.35, 3.63, TEAL, true);
    beachBall(b, 1.4, 2.5, -0.05, 0.15);
    ring(b, 2.9, 1.35, -0.12, 0.18, PINK, 0.06);
    lifebuoy(b, 0.2, 0.75);
    planter(b, 1.1, 0.08, 1.5, 0.3);
    bin(b, 4.72, 3.7);
    bag(b, 2.2, 3.68, ORANGE);
  },

  largePool(b, t) {
    b.floor(0, 0, 7, 5, paving(0xf2d9ae, 0xcdab76, [LARGE]));
    basin(b, LARGE, oval(3.55, 2.55, 2.98, 1.88, 3), water(LARGE, t, 0x55cde6, 0x1884c6));
    // Plongeoir
    for (const y of [2.25, 2.78]) {
      b.line([0.3, y, 0], [0.3, y, 1.1], 0xe4ebf2, 1.6);
      b.line([0.62, y, 0], [0.62, y, 1.1], 0xe4ebf2, 1.6);
      b.line([0.3, y, 1.1], [0.95, y, 1.0], 0xe4ebf2, 1.3);
    }
    for (let z = 0.12; z < 0.72; z += 0.13) b.line([0.3, 2.25, z], [0.3, 2.78, z], 0xc3ced9, 1.2);
    b.box(0.2, 2.3, 0.72, 1.45, 0.42, 0.06, BLUE, (x) => (x > 1.5 ? RED : Math.floor(x * 11) % 2 ? 0xf6fafc : 0xdfe9f0));
    // Île fleurie et cascade
    rock(b, 4.7, 1.95, 0.34, 2);
    rock(b, 4.35, 2.2, 0.2, 5);
    flowers(b, 4.85, 2.2, 0.02, 0.17, [PINK, WHITE], 3);
    for (let i = 0; i < 3; i++) jet(b, [4.65, 2, 0.26], [4.35 + i * 0.3, 2.62, -0.14], 0.2, (t + i / 3) % 1, 8);
    // Ligne de flotteurs
    for (let i = 0; i < 13; i++) b.ball(2.55 + Math.sin(i * 0.5 + t * TAU) * 0.03, 1.02 + i * 0.255, -0.12, 0.05, i % 2 ? RED : WHITE);
    ladder(b, 6.3, 2.35);
    ring(b, 3.4, 3.5, -0.12, 0.2, YELLOW, 0.07);
    ring(b, 5.35, 3.15, -0.12, 0.18, GREEN, 0.06);
    lifeguardChair(b, 3.1, 0.12);
    parasol(b, 6.55, 0.5, RED);
    lounger(b, 5.8, 0.4, 0xf46d5e);
    lounger(b, 6.15, 0.95, 0xf46d5e);
    parasol(b, 6.5, 4.5, YELLOW);
    lounger(b, 5.75, 4.25, 0xf0b429);
    parasol(b, 0.55, 0.55, GREEN);
    towel(b, 0.95, 0.35, GREEN);
    towel(b, 1.6, 4.62, PINK, true);
    towel(b, 3, 4.62, BLUE, true);
    lifebuoy(b, 0.25, 4.2);
    planter(b, 4.3, 0.06, 1.1, 0.26, [ORANGE, YELLOW, WHITE]);
    bin(b, 4.4, 4.78);
  },

  sportsPool(b, t) {
    b.floor(0, 0, 7, 4, paving(0xdfe8ec, 0xa8bac6, [SPORT]));
    const surface = water(SPORT, t, 0x6ecdf3, 0x2a92de) as At;
    basin(b, SPORT, oval(3.5, 2.05, 3.16, 1.5, 20), (x, y, z) => {
      const lane = Math.abs(((y - 0.7) % 0.675) - 0.34);
      const wobble = Math.sin(x * 8 + t * TAU) * 0.012;
      const mark = (lane + wobble < 0.05 && x > 0.95 && x < 6.05) || (lane < 0.16 && (Math.abs(x - 0.95) < 0.04 || Math.abs(x - 6.05) < 0.04));
      return mark ? 0x1a5796 : surface(x, y, z);
    }, 0xf4f8fa, BLUE);
    for (let i = 1; i < 4; i++) {
      const y = 0.7 + i * 0.675;
      for (let k = 0; k < 60; k++) b.ball(0.55 + k * 0.1, y, -0.13 + Math.sin(k * 0.6 + t * TAU) * 0.008, 0.042, k < 10 || k > 49 ? RED : k % 6 < 3 ? YELLOW : WHITE, 0.8);
    }
    for (let i = 0; i < 4; i++) {
      const y = 0.86 + i * 0.675;
      b.box(0.1, y, 0, 0.3, 0.36, 0.2, 0xf4f8fa);
      b.box(0.06, y - 0.02, 0.2, 0.38, 0.4, 0.06, BLUE, (x) => (Math.floor(x * 16) % 2 ? 0x3f8be0 : BLUE));
      b.box(0.17, y + 0.362, 0.05, 0.05 + (i % 2) * 0.07, 0.004, 0.11, RED);
    }
    // Drapeaux de dos
    for (const x of [1.35, 5.65]) {
      b.line([x, 0.35, 0], [x, 0.35, 0.85], 0xe4ebf2, 1.5);
      b.line([x, 3.72, 0], [x, 3.72, 0.85], 0xe4ebf2, 1.5);
      b.line([x, 0.35, 0.84], [x, 3.72, 0.84], WHITE, 0.7);
      for (let k = 0; k < 13; k++) b.triangle([x, 0.45 + k * 0.25, 0.83], [x, 0.65 + k * 0.25, 0.83], [x, 0.55 + k * 0.25, 0.66], [RED, YELLOW, BLUE][k % 3]!, false);
    }
    // Tableau d'affichage
    b.line([2.7, 0.2, 0], [2.7, 0.2, 0.6], DARK, 2);
    b.line([4.3, 0.2, 0], [4.3, 0.2, 0.6], DARK, 2);
    b.box(2.45, 0.12, 0.5, 2.1, 0.12, 0.42, (x, _y, z) => {
      const [u, v] = [x - 2.55, z - 0.56];
      const digit = u > 0 && u < 1.9 && v > 0 && v < 0.3 && Math.floor(v / 0.1) !== 3 && v % 0.1 < 0.065 && (u % 0.095) < 0.06 && noise(Math.floor(u / 0.095), Math.floor(v / 0.1)) > 0.32;
      return digit ? 0xffb52e : 0x1c2c44;
    }, DARK);
    lifeguardChair(b, 6.35, 0.15);
    ladder(b, 6.5, 2.85);
    lifebuoy(b, 0.4, 3.75);
    b.box(2.2, 3.72, 0, 1.6, 0.18, 0.17, cladding(BLUE), planks(0xd9a468, 0.09, 1));
    towel(b, 2.35, 3.68, RED, true);
    bag(b, 4.05, 3.75, YELLOW);
  },

  jacuzzi(b, t) {
    b.floor(0, 0, 3, 3, planks(0xc08a55, 0.15));
    for (const [x, y, k] of [[0.95, 1, 0], [2.05, 2.1, 1]] as [number, number, number][]) {
      b.cone(x, y, 0, 0.78, 0.8, 0.3, (px, py, z) => {
        const at = (Math.atan2(py - y, px - x) / TAU + 1) * 30;
        if ((z > 0.05 && z < 0.09) || (z > 0.21 && z < 0.25)) return 0x7d6a58;
        return at % 1 < 0.13 ? 0x6b3d20 : Math.floor(at) % 2 ? 0xa9683a : 0xbb7845;
      }, (px, py) => (Math.hypot(px - x, py - y) < 0.62 ? null : 0xe0aa72));
      const foam: Paint = (px, py) => {
        const far = Math.hypot(px - x, py - y);
        if (far > 0.63) return null;
        const v = Math.sin(px * 17 + t * TAU + k * 2) + Math.sin(py * 19 - t * TAU) + Math.sin((px + py) * 9);
        return v > 0.7 || far > 0.57 ? 0xf6ffff : v > 0 ? 0xb5eff6 : 0x66d3e8;
      };
      b.gloss = 0.3;
      b.floor(x - 0.65, y - 0.65, 1.3, 1.3, foam, 0.22);
      b.gloss = 0;
      b.glow = 0.2;
      for (let i = 0; i < 16; i++) {
        const [r, a] = [0.5 * Math.sqrt(noise(i, k)), i * 2.4];
        if ((i + Math.round(t * 4)) % 3) b.ball(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.23, 0.045, 0xffffff);
      }
      b.glow = 0;
      for (let i = 0; i < 2; i++) b.box(x + 0.05, y + 0.8 + i * 0.13, 0, 0.42, 0.13, 0.18 - i * 0.09, planks(0xd9a468));
    }
    // Pergola avec sa vigne et ses lampions
    for (const [x, y] of [[0.12, 0.12], [2.88, 0.12]] as Flat[]) b.box(x - 0.05, y - 0.05, 0, 0.1, 0.1, 1.3, 0x9a6238);
    b.box(0, 0.07, 1.28, 3, 0.1, 0.09, 0x9a6238, 0xc58b55);
    for (let i = 0; i < 9; i++) {
      b.box(0.08 + i * 0.35, 0, 1.37, 0.07, 0.5, 0.06, 0xb0763f);
      if (i % 2) foliage(b, 0.12 + i * 0.35, 0.14, 1.36, 0.13, 0x5aa83c, i);
    }
    b.glow = 0.6;
    for (let i = 0; i < 6; i++) b.ball(0.4 + i * 0.44, 0.2, 1.12 - (i % 2) * 0.08, 0.055, [0xffd76a, 0xff9d5c][i % 2]!);
    b.glow = 0;
    // Bambou en pot, serviettes roulées
    b.cone(2.55, 0.65, 0, 0.17, 0.23, 0.32, 0xc65b3a, 0x5b3d25);
    for (let i = 0; i < 7; i++) {
      const [px, py] = [2.55 + Math.cos(i * 1.9) * 0.1, 0.65 + Math.sin(i * 1.9) * 0.1];
      b.line([px, py, 0.3], [px * 1.02 - 0.05, py, 0.95 + (i % 3) * 0.12], 0x7dbb45, 1.6);
      for (let k = 0; k < 3; k++) b.triangle([px, py, 0.6 + k * 0.17], [px + Math.cos(i + k) * 0.25, py + Math.sin(i + k) * 0.25, 0.66 + k * 0.17], [px, py, 0.67 + k * 0.17], k % 2 ? 0x8fd04f : 0x5da23a);
    }
    b.box(0.2, 2.3, 0, 0.55, 0.36, 0.2, planks(0x9a6238));
    for (let i = 0; i < 3; i++) b.ball(0.33 + i * 0.14, 2.48, 0.26, 0.075, [WHITE, 0x9fdce0, WHITE][i]!, 0.9, 0.8);
    spot(b, 0.2, 1.95, 0.35);
    spot(b, 2.85, 1.2, 0.35);
  },

  playStructure(b, t) {
    b.floor(0, 0, 5, 5, paving(0xffe2ab, 0xdfba78, [PLAY]));
    basin(b, PLAY, oval(2.5, 2.5, 2.37, 2.37, 6), water(PLAY, t, 0xa4f1f0, 0x58d3e8), YELLOW, ORANGE);
    const deck = (x: number, y: number, w: number, d: number, h: number, rail: number, roof: number) => {
      for (const px of [x + 0.06, x + w - 0.06]) {
        for (const py of [y + 0.06, y + d - 0.06]) {
          b.line([px, py, -0.15], [px, py, h + 0.8], roof, 3.4);
          b.ball(px, py, h * 0.5, 0.075, YELLOW);
        }
      }
      b.box(x, y, h - 0.08, w, d, 0.1, rail, planks(0xe0ac6e));
      const panel = (at: (s: number, z: number) => Vec, length: number) => {
        for (let k = 0; k * 0.14 < length - 0.05; k++) {
          const [s, S] = [k * 0.14 + 0.02, Math.min(length, k * 0.14 + 0.12)];
          b.quad(at(s, h + 0.04), at(S, h + 0.04), at(S, h + 0.32), at(s, h + 0.32), k % 2 ? WHITE : rail);
        }
        b.line(at(0, h + 0.35), at(length, h + 0.35), roof, 2);
      };
      panel((s, z) => [x + s, y + d, z], w);
      panel((s, z) => [x + w, y + s, z], d);
      b.roof(x - 0.12, y - 0.12, h + 0.78, w + 0.24, d + 0.24, 0.46, shingles(roof), WHITE);
      b.ball(x + w + 0.12, y + d / 2, h + 1.27, 0.07, YELLOW);
    };
    deck(0.75, 0.75, 1.2, 1.2, 1.5, BLUE, RED);
    deck(2.5, 0.8, 1.1, 1.1, 0.95, ORANGE, GREEN);
    deck(0.8, 2.55, 1.1, 1.05, 0.85, PINK, PURPLE);
    // Ponts suspendus
    for (let i = 0; i < 6; i++) {
      const dip = -Math.sin(((i + 0.5) / 6) * Math.PI) * 0.09;
      b.box(1.95 + i * 0.095, 1.1, 1.05 + dip, 0.075, 0.45, 0.05, i % 2 ? WOOD : 0xd9a468);
      b.box(1.1, 1.95 + i * 0.1, 0.98 + dip, 0.45, 0.08, 0.05, i % 2 ? WOOD : 0xd9a468);
    }
    for (const x of [1.1, 1.55]) b.line([x, 1.95, 1.3], [x, 2.55, 1.2], YELLOW, 1.2);
    // Filet à grimper
    for (let i = 0; i <= 6; i++) {
      b.line([0.8 + i * 0.16, 1.97, 1.45], [0.8 + i * 0.16, 2.2, -0.1], 0xf2e2b8, 0.9);
      if (i) b.line([0.8, 1.97 + i * 0.033, 1.45 - i * 0.22], [1.76, 1.97 + i * 0.033, 1.45 - i * 0.22], 0xf2e2b8, 0.9);
    }
    const long = curve([[3.55, 1.35, 1], [3.95, 1.4, 0.8], [4.15, 1.9, 0.45], [4.05, 2.6, 0.05], [3.95, 3, -0.08]], 6);
    slide(b, long, 0.24, YELLOW, t, 6);
    slide(b, curve([[1.35, 3.5, 0.9], [1.4, 3.85, 0.7], [1.75, 4.1, 0.35], [2.4, 4.1, -0.06]], 6), 0.24, GREEN, t, 6);
    // Le seau géant, qui se renverse
    b.line([2.35, 2.35, -0.1], [2.35, 2.35, 2.5], RED, 4.6);
    for (let z = 0.2; z < 2.4; z += 0.45) b.cone(2.35, 2.35, z, 0.1, 0.1, 0.09, WHITE);
    const tilt = Math.max(0, Math.sin(t * TAU)) * 0.35;
    b.gloss = 0.6;
    b.cone(2.35 + tilt * 0.4, 2.35 + tilt * 0.4, 2.4, 0.34, 0.52, 0.7, (x, y, z) => (z > 2.98 || z < 2.48 ? WHITE : Math.sin(Math.atan2(y - 2.35, x - 2.35) * 6) * 0.08 + 2.72 > z ? BLUE : 0x4fb4ec), 0x7fe0f2);
    b.gloss = 0;
    ring(b, 2.35 + tilt * 0.4, 2.35 + tilt * 0.4, 3.1, 0.52, YELLOW, 0.045);
    if (tilt > 0) {
      b.glow = 0.75;
      for (let i = 0; i < 18; i++) b.line([2.8 + (i % 6) * 0.04, 2.65 + Math.floor(i / 6) * 0.07, 2.7], [2.88 + (i % 6) * 0.06, 2.74 + Math.floor(i / 6) * 0.1, -0.1], i % 3 ? 0xffffff : 0xa5e9f8, 1.8);
      splash(b, 3.05, 2.9, t, 0.5);
      b.glow = 0;
    }
    // Tuyaux, volants et canons à eau
    b.line([3.6, 1.95, 0], [3.6, 1.95, 0.7], TEAL, 3);
    ring(b, 3.6, 2.02, 0.5, 0.12, RED, 0.03, true);
    jet(b, [3.6, 1.95, 0.72], [4.3, 3.5, -0.1], 0.5, t, 13);
    b.line([1.2, 4.2, -0.1], [1.2, 4.2, 0.42], ORANGE, 3);
    jet(b, [1.2, 4.2, 0.45], [2.9, 4.5, -0.1], 0.42, t, 13);
    for (const [x, y] of [[3.3, 4.2], [4.35, 3.95]] as Flat[]) jet(b, [x, y, -0.1], [x + 0.05, y + 0.05, -0.1], 0.6, t, 9);
    duck(b, 3.4, 3.4, 0.13);
    beachBall(b, 4.75, 4.75, 0.12, 0.12);
    towel(b, 0.15, 4.66, BLUE, true);
    bin(b, 4.8, 0.2);
  },

  straightSlide(b, t) {
    b.floor(0, 0, 3, 7, paving(0xe3dfbd, 0xb3b189, [STRAIGHT_POOL]));
    basin(b, STRAIGHT_POOL, oval(1.5, 5.75, 1.14, 1.04, 6), water(STRAIGHT_POOL, t));
    tower(b, 0.85, 0.35, 1.3, 1.1, 2.7, BLUE, RED, t);
    posts(b, STRAIGHT, 10);
    slide(b, STRAIGHT, 0.4, YELLOW, t);
    splash(b, 1.5, 5.75, t);
    ladder(b, 2.46, 5.5);
    // Massif sous la glissière
    for (const [x, y] of [[0.5, 2.4], [2.4, 3], [0.55, 3.8]] as Flat[]) foliage(b, x, y, 0.14, 0.26, 0x55a53a, x + y);
    flowers(b, 2.45, 2.3, 0, 0.3, [RED, YELLOW, WHITE], 1);
    flowers(b, 0.5, 3.1, 0, 0.26, [PINK, WHITE], 2);
    rock(b, 2.4, 3.65, 0.2, 1);
    sign(b, 0.3, 1.75, BLUE, "arrow");
    lifebuoy(b, 0.2, 4.7);
    towel(b, 2.55, 6.2, ORANGE);
    bin(b, 0.2, 6.75);
  },

  racingSlide(b, t) {
    b.floor(0, 0, 4, 7, paving(0xe3dfbd, 0xb3b189, [RACE_POOL]));
    basin(b, RACE_POOL, oval(2, 5.85, 1.83, 0.95, 8), water(RACE_POOL, t));
    tower(b, 0.5, 0.25, 3, 1, 2.2, ORANGE, PURPLE, t);
    LANES.forEach((lane, i) => {
      if (i % 3 === 0) posts(b, lane, 13);
      slide(b, lane, 0.31, [RED, YELLOW, GREEN, BLUE][i]!, (t + i / 4) % 1, 8);
    });
    for (let i = 0; i < 4; i++) splash(b, 0.9 + i * 0.73, 5.6, (t + i / 4) % 1, 0.26);
    // Arche d'arrivée à damier
    for (const x of [0.12, 3.88]) {
      b.line([x, 5, 0], [x, 5, 1.05], RED, 3);
      b.ball(x, 5, 1.1, 0.085, YELLOW);
    }
    b.box(0.1, 4.96, 0.78, 3.8, 0.06, 0.26, (x, _y, z) => ((Math.floor(x / 0.13) + Math.floor(z / 0.13)) % 2 ? WHITE : 0x25304a));
    flowers(b, 0.3, 3.2, 0, 0.2, [YELLOW, WHITE], 1);
    flowers(b, 3.72, 3.4, 0, 0.2, [PINK, WHITE], 2);
    foliage(b, 3.72, 2.6, 0.12, 0.24, 0x55a53a, 2);
    sign(b, 0.35, 1.7, PURPLE, "arrow");
    lifebuoy(b, 0.14, 6.7);
    bin(b, 3.8, 6.8, ORANGE);
  },

  lazyRiver(b, t) {
    const ground = paving(0xf2d9ae, 0xcdab76) as At;
    b.floor(0, 0, 8, 6, (x, y, z) => (contains(RIVER_OUT, x, y) ? null : edgeDistance(RIVER_OUT, x, y) < 0.13 ? 0xfaf0d6 : ground(x, y, z)));
    // La rivière tourne : l'écume suit le courant.
    const flow = water(RIVER_OUT, t, 0x62dcdc, 0x25aecb, false) as At;
    b.pool(RIVER_OUT, (x, y, z) => {
      if (contains(RIVER_IN, x, y)) return null;
      const edge = edgeDistance(RIVER_IN, x, y);
      if (edge < 0.05) return 0xe6ffff;
      const turn = (Math.atan2((y - 3) * 1.4, x - 4) / TAU) * 28 - t;
      const lane = Math.floor(edge * 9);
      // Le motif se répète d'une case à l'autre : l'animation boucle sans saut.
      return ((turn + noise(lane, 2)) % 1 + 1) % 1 < 0.2 && noise(lane, 5) > 0.45 ? 0xd8fbfb : flow(x, y, z);
    }, (_x, _y, z) => (z > -0.05 ? 0xfaf0d6 : 0xc79c62));
    const grass = lawn(0x74c044) as At;
    b.floor(1.5, 1.5, 5, 3, (x, y, z) => (!contains(RIVER_IN, x, y) ? null : edgeDistance(RIVER_IN, x, y) < 0.22 ? (sand as At)(x, y, z) : grass(x, y, z)));
    RIVER_IN.forEach((a, i) => {
      const c = RIVER_IN[(i + 1) % RIVER_IN.length]!;
      b.quad([a[0], a[1], -0.16], [c[0], c[1], -0.16], [c[0], c[1], 0], [a[0], a[1], 0], 0xd9b77f, false);
    });
    for (let i = 0; i < RIVER_IN.length; i += 3) if (i % 12) rock(b, ...RIVER_IN[i]!, 0.1 + noise(i, 3) * 0.08, i);
    rock(b, 2.45, 2.55, 0.42, 1);
    rock(b, 5.55, 3.65, 0.36, 4);
    // Cascade sur les rochers
    b.glow = 0.3;
    for (let i = 0; i < 9; i++) {
      const drop = (t + i * 0.27) % 1;
      b.line([2.25 + i * 0.045, 2.95, 0.38 - drop * 0.25], [2.2 + i * 0.045, 3.1, 0.15 - drop * 0.25], i % 2 ? 0xffffff : 0xa5e9f8, 1.6);
    }
    b.glow = 0;
    palm(b, 3.2, 3.1, 1.8, 0.3);
    palm(b, 4.75, 2.2, 2.1, 1, -0.2);
    palm(b, 5.5, 3.1, 1.5, 0.6);
    // Paillote sur l'île
    for (const [x, y] of [[3.72, 3.05], [4.5, 3.05], [3.72, 3.75], [4.5, 3.75]] as Flat[]) b.line([x, y, 0], [x, y, 0.72], 0x8d5a33, 2);
    b.box(3.78, 3.55, 0, 0.66, 0.18, 0.32, cladding(0xc98e54, 0, 0.08), 0xe0aa72);
    const straw: Paint = (x, y, z) => (z % 0.11 < 0.03 ? 0x9c7230 : noise(Math.floor(x * 22), Math.floor(y * 22)) > 0.55 ? 0xe9c468 : 0xd2a748);
    b.cone(4.11, 3.4, 0.66, 0.72, 0.4, 0.24, straw, null);
    b.cone(4.11, 3.4, 0.88, 0.46, 0.04, 0.36, straw, null);
    flowers(b, 3.0, 2.2, 0, 0.26, [RED, ORANGE, YELLOW], 1);
    flowers(b, 5.1, 2.8, 0, 0.22, [PINK, WHITE], 4);
    foliage(b, 3.75, 2.15, 0.14, 0.26, 0x4c9c37, 5);
    // Passerelle vers l'île
    const arch = (s: number): Vec => [5.85 + s * 2.05, 2.6, 0.05 + Math.sin(s * Math.PI) * 0.45];
    for (let i = 0; i < 16; i++) {
      const [p, q] = [arch(i / 16), arch((i + 0.86) / 16)];
      b.quad([p[0], 2.58, p[2]], [q[0], 2.58, q[2]], [q[0], 3.18, q[2]], [p[0], 3.18, p[2]], i % 2 ? 0xc68a50 : 0xd9a468);
      b.quad([p[0], 3.18, p[2]], [q[0], 3.18, q[2]], [q[0], 3.18, q[2] - 0.07], [p[0], 3.18, p[2] - 0.07], 0x8d5a33);
      for (const y of [2.6, 3.17]) {
        const n = arch((i + 1) / 16);
        b.line([p[0], y, p[2] + 0.32], [n[0], y, n[2] + 0.32], RED, 1.7);
        if (i % 3 === 0) b.line([p[0], y, p[2]], [p[0], y, p[2] + 0.34], RED, 1.7);
      }
    }
    // Quai d'embarquement et pile de bouées
    b.box(2.7, 5.35, 0, 1.7, 0.5, 0.08, WOOD, planks(0xc98e54));
    for (let i = 0; i < 4; i++) ring(b, 4.85, 5.72, 0.06 + i * 0.12, 0.17, [YELLOW, PINK, GREEN, BLUE][i]!, 0.06);
    sign(b, 2.4, 5.75, TEAL, "wave");
    lifeguardChair(b, 0.15, 0.2);
    parasol(b, 7.5, 0.5, TEAL);
    lounger(b, 6.75, 0.3, TEAL);
    planter(b, 6.4, 5.62, 1.2, 0.28);
    foliage(b, 0.35, 5.6, 0.16, 0.28, 0x4c9c37, 1);
    flowers(b, 0.8, 5.65, 0, 0.24, [ORANGE, YELLOW], 1);
    bin(b, 1.5, 5.75, GREEN);
  },

  tubeSlide(b, t) {
    b.floor(0, 0, 5, 5, paving(0xe3dfbd, 0xb3b189, [TUBE_POOL]));
    basin(b, TUBE_POOL, oval(3.6, 3.95, 1.22, 0.89, 4), water(TUBE_POOL, t));
    tower(b, 1.7, 1.6, 1.1, 1.1, 3.2, PINK, YELLOW, t);
    posts(b, HELIX, 12);
    const path = HELIX.slice(0, -5);
    b.gloss = 0.9;
    path.slice(1).forEach((to, i) => {
      // Tronçons opaques et tronçons translucides, séparés par des brides boulonnées
      const part = Math.floor(i / 7);
      b.sweep([path[i]!, to], tube(0.3), part % 3 === 1 ? 0x7fe0ee : part % 3 === 0 ? PURPLE : 0x9b68d8);
      if (i % 7 === 0) b.sweep([path[i]!, to], tube(0.335).map(([a, c]): Flat => [a, c - 0.035]), WHITE);
    });
    b.gloss = 0;
    splash(b, 3.6, 3.95, t);
    ladder(b, 4.68, 3.7);
    ring(b, 4.35, 4.1, -0.12, 0.17, YELLOW, 0.06);
    for (let i = 0; i < 5; i++) ring(b, 0.45, 4.4, 0.06 + i * 0.12, 0.19, [PINK, YELLOW, GREEN, BLUE, ORANGE][i]!, 0.06);
    for (let i = 0; i < 3; i++) ring(b, 0.95, 4.55, 0.06 + i * 0.12, 0.19, [BLUE, RED, YELLOW][i]!, 0.06);
    foliage(b, 0.45, 0.6, 0.16, 0.3, 0x4c9c37, 2);
    foliage(b, 4.5, 1.2, 0.16, 0.28, 0x5fae3f, 3);
    flowers(b, 4.5, 1.85, 0, 0.25, [WHITE, PINK], 3);
    rock(b, 4.55, 0.6, 0.22, 3);
    sign(b, 1.5, 4.6, PINK, "arrow");
    bin(b, 4.8, 4.8, PURPLE);
  },

  freeFall(b, t) {
    b.floor(0, 0, 3, 6, paving(0xe3dfbd, 0xb3b189, [FALL_POOL]));
    basin(b, FALL_POOL, oval(1.5, 4.7, 0.92, 1.22, 6), water(FALL_POOL, t));
    tower(b, 0.95, 0.4, 1.1, 1.05, 4.25, RED, BLUE, t);
    posts(b, FALL, 11, WHITE);
    slide(b, FALL, 0.36, ORANGE, t, 7);
    splash(b, 1.5, 4.5, t, 0.5);
    ladder(b, 2.26, 4.7);
    // Panneau « éclair » du grand frisson
    b.plate([[2.42, 0.55], [2.92, 0.55], [2.92, 1.12], [2.42, 1.12]], 2.2, 0.05, (x, _y, z) => (contains([[2.72, 1.06], [2.5, 0.82], [2.66, 0.82], [2.6, 0.6], [2.84, 0.87], [2.68, 0.87]], x, z) ? YELLOW : 0x8e2430), WHITE);
    b.line([2.67, 2.2, 0], [2.67, 2.2, 0.55], STEEL, 2);
    flowers(b, 0.45, 2.4, 0, 0.26, [RED, YELLOW], 1);
    foliage(b, 0.45, 3, 0.15, 0.26, 0x55a53a, 4);
    rock(b, 2.5, 3, 0.2, 2);
    lifebuoy(b, 0.25, 5.6);
    towel(b, 2.5, 5.2, TEAL);
    bin(b, 0.25, 1.9, RED);
  },

  wavePool(b, t) {
    const shoreAt = (x: number) => 4.4 + Math.sin(x * 1.7) * 0.12;
    b.floor(0, 0, 7, 6, (x, y, z) => {
      if (x > 0.55 && x < 6.5 && y > 0.75 && y < shoreAt(x)) return null;
      // Sable mouillé, laisse de mer
      const wet = y - shoreAt(x);
      const base = (sand as At)(x, y, z);
      return wet > 0 && wet < 0.3 + Math.sin(x * 5) * 0.03 ? blend(base, 0xa9763e, 0.4) : wet > 0 && wet < 0.36 && noise(Math.floor(x * 30), 1) > 0.7 ? WHITE : base;
    });
    const sea = oval(3.5, 2, 3.4, 2.2, 20);
    const surface = water(sea, t, 0x6fdbe6, 0x1d8cc8, false) as At;
    // La houle part du mur du fond et vient mourir sur la plage.
    const swell = (y: number) => Math.sin(y * 3.4 - t * TAU) * 0.12 * Math.max(0, 1 - y / 5);
    const n = 64;
    b.gloss = 0.4;
    for (let i = 0; i < n; i++) {
      const [y, Y] = [0.75 + (i / n) * 3.8, 0.75 + ((i + 1) / n) * 3.8];
      b.quad([0.55, y, swell(y) - 0.06], [6.5, y, swell(y) - 0.06], [6.5, Y, swell(Y) - 0.06], [0.55, Y, swell(Y) - 0.06], (x, py, z) => {
        const shore = shoreAt(x);
        if (py > shore) return null;
        const rim = shore - py - 0.1 - Math.sin(t * TAU) * 0.07;
        if (rim < 0.03 + Math.sin(x * 11) * 0.02) return 0xffffff;
        if (rim < 0.2 && Math.sin(x * 13 + py * 21) > 0.3) return 0xdffafa;
        const crest = Math.sin(py * 3.4 - t * TAU + Math.sin(x * 2.2) * 0.25);
        if (crest > 0.93 && py < 4) return 0xf6ffff;
        if (crest > 0.7 && py < 4 && noise(Math.floor(x * 16), Math.floor(py * 16)) > 0.6) return 0xc9f4f8;
        return blend(surface(x, py, z), 0x8eeae6, Math.min(0.75, Math.max(0, (py - 2.7) / 1.8)));
      }, false);
    }
    b.gloss = 0;
    // Mur des machines, avec sa fresque de vagues
    b.box(0.4, 0.25, 0, 6.25, 0.5, 0.95, (x, _y, z) => {
      if (z > 0.86) return WHITE;
      const crest = 0.5 + Math.sin(x * 3.2) * 0.11;
      return Math.abs(z - crest) < 0.03 ? WHITE : z < crest ? BLUE : Math.hypot(x - 5.4, z - 0.72) < 0.1 ? YELLOW : 0x8fd8ee;
    }, 0xf6f1e4);
    for (let i = 0; i < 5; i++) {
      const x = 0.95 + i * 1.15;
      b.box(x - 0.04, 0.74, 0.02, 0.78, 0.04, 0.32, STEEL);
      b.quad([x, 0.79, 0.05], [x + 0.7, 0.79, 0.05], [x + 0.7, 0.79, 0.3], [x, 0.79, 0.3], (_x, _y, z) => (z % 0.075 < 0.025 ? 0x6c87a0 : 0x14304c), false);
    }
    for (let i = 0; i < 4; i++) {
      b.line([1.2 + i * 1.6, 0.5, 0.95], [1.2 + i * 1.6, 0.5, 1.4], WHITE, 1.5);
      pennant(b, 1.2 + i * 1.6, 0.5, 1.4, [RED, YELLOW, GREEN, ORANGE][i]!, (t + i / 4) % 1);
    }
    for (const x of [0.25, 6.5]) b.box(x, 0.75, 0, 0.3, 3.6, 0.16, 0xe8dcc0, (_x, y) => (y % 0.45 < 0.03 ? 0xc9b98f : WHITE));
    lifeguardChair(b, 3.2, 4.75);
    parasol(b, 1.1, 5.25, YELLOW);
    parasol(b, 5.7, 5.2, PINK);
    lounger(b, 1.6, 5.15, 0x49a6e8);
    lounger(b, 0.35, 5.15, 0x49a6e8);
    lounger(b, 4.95, 5.15, 0xf46d5e);
    towel(b, 2.35, 5.2, ORANGE);
    towel(b, 4.3, 5.3, GREEN);
    // Château de sable, planche de surf
    b.cone(2.55, 4.85, 0, 0.17, 0.14, 0.13, 0xe2bd75);
    for (let i = 0; i < 4; i++) b.cone(2.55 + Math.cos(i * 1.57 + 0.8) * 0.17, 4.85 + Math.sin(i * 1.57 + 0.8) * 0.17, 0, 0.065, 0.05, 0.2, 0xeeca82);
    b.line([2.55, 4.85, 0.13], [2.55, 4.85, 0.33], WOOD, 0.9);
    b.triangle([2.55, 4.85, 0.33], [2.55, 4.85, 0.23], [2.7, 4.85, 0.28], RED, false);
    b.gloss = 0.6;
    b.plate(oval(4.55, 0.5, 0.13, 0.5), 5.75, 0.04, (x, _y, z) => (Math.abs(x - 4.55) < 0.025 ? WHITE : z > 0.6 ? YELLOW : TEAL), WHITE);
    b.gloss = 0;
    palm(b, 6.6, 5.45, 1.5, 0.4);
    beachBall(b, 3.95, 5.55, 0.11, 0.11);
    ring(b, 2.3, 2.6, 0.02 + swell(2.6), 0.18, RED, 0.06);
    ring(b, 5.3, 3.3, 0.02 + swell(3.3), 0.18, YELLOW, 0.06);
  },

  waterCoaster(b, t) {
    b.floor(0, 0, 9, 6, (x, y, z) => ((y < 4.1 && y > 0.25 && x > 0.25 && x < 8.75 ? lawn(0x74bd45) : paving(0xe3dfbd, 0xb3b189, [COASTER_POOL])) as At)(x, y, z));
    basin(b, COASTER_POOL, oval(5.4, 4.85, 2.68, 0.88, 6), water(COASTER_POOL, t));
    // Charpente : chevalets, traverses et croix
    COASTER.forEach(([x, y, z], i) => {
      if (i % 5 !== 0 || z < 0.5) return;
      const next = COASTER[Math.min(i + 1, COASTER.length - 1)]!;
      const length = Math.hypot(next[0] - x, next[1] - y) || 1;
      const [nx, ny] = [-(next[1] - y) / length, (next[0] - x) / length];
      const foot = (s: number, k: number): Vec => [x + nx * s * (0.52 - 0.2 * (k / z)), y + ny * s * (0.52 - 0.2 * (k / z)), k];
      for (const s of [-1, 1]) {
        b.box(foot(s, 0)[0] - 0.07, foot(s, 0)[1] - 0.07, 0, 0.14, 0.14, 0.06, 0xcfc8ba);
        b.line(foot(s, 0), foot(s, z), WHITE, 2.2);
      }
      const bays = Math.max(1, Math.round(z / 0.6));
      for (let k = 0; k < bays; k++) {
        const [low, high] = [(k * z) / bays, ((k + 1) * z) / bays];
        b.line(foot(-1, high), foot(1, high), WHITE, 1.4);
        b.line(k % 2 ? foot(-1, low) : foot(1, low), k % 2 ? foot(1, high) : foot(-1, high), 0xdcd3bf, 1);
      }
    });
    slide(b, COASTER, 0.34, BLUE, t, 8);
    b.gloss = 0.7;
    for (const side of [-0.37, 0.37]) b.sweep(COASTER, [[side - 0.04, 0.2], [side - 0.04, 0.28], [side + 0.04, 0.28], [side + 0.04, 0.2]], RED);
    b.gloss = 0;
    // Gare de départ
    b.box(0.35, 4.75, 0, 1.6, 0.95, 0.22, cladding(0xa8683a, 0, 0.1), planks(0xd9a468));
    for (const [x, y] of [[0.45, 4.85], [1.85, 4.85], [0.45, 5.6], [1.85, 5.6]] as Flat[]) b.box(x - 0.04, y - 0.04, 0.22, 0.08, 0.08, 0.9, WHITE);
    b.roof(0.2, 4.6, 1.1, 1.9, 1.25, 0.5, shingles(RED), stripes(WHITE, YELLOW, 0.1, 2));
    b.box(0.55, 5.66, 0.86, 1.2, 0.05, 0.24, (x, _y, z) => (Math.abs(z - 0.98 - Math.sin(x * 11) * 0.05) < 0.028 ? WHITE : BLUE), WHITE);
    railing(b, [[2.1, 5.7], [3, 5.7]], RED, 0.4);
    // Montagne avec cascade, forêt au milieu du circuit
    rock(b, 6.7, 2.2, 0.85, 1);
    rock(b, 5.9, 2.5, 0.55, 3);
    b.ball(6.7, 2.2, 0.66, 0.36, 0xf4fafc, 0.5);
    b.glow = 0.25;
    for (let i = 0; i < 10; i++) for (let k = 0; k < 4; k++) {
      const drop = (t + i * 0.31 + k) / 4 % 1;
      b.line([6.42 + i * 0.05, 2.85 + drop * 0.25, 0.62 - drop * 0.55], [6.42 + i * 0.05, 2.9 + drop * 0.25, 0.5 - drop * 0.5], i % 2 ? 0xffffff : 0xa5e9f8, 1.7);
    }
    b.glow = 0;
    palm(b, 2.6, 2.6, 1.5, 0.2);
    palm(b, 4.7, 2.2, 1.7, 1.2, -0.2);
    foliage(b, 3.3, 2.5, 0.2, 0.38, 0x4c9c37, 1);
    foliage(b, 2.1, 3.4, 0.16, 0.3, 0x67b340, 2);
    foliage(b, 5.2, 2.4, 0.15, 0.28, 0x4c9c37, 3);
    flowers(b, 3.9, 2.5, 0, 0.3, [RED, YELLOW, WHITE], 1);
    flowers(b, 4.9, 2.75, 0, 0.26, [PINK, WHITE], 2);
    splash(b, 3.6, 4.7, t, 0.5);
    ladder(b, 7.92, 4.7);
    lifebuoy(b, 8.6, 4.3);
    sign(b, 2.5, 5.75, RED, "wave");
    planter(b, 8.3, 5.4, 0.3, 0.5);
    parasol(b, 8.5, 5.0, BLUE, 0.9);
    bin(b, 7.9, 5.8, BLUE);
  },

  deckchairs(b) {
    b.floor(0, 0, 4, 3, sand);
    LOUNGERS.forEach(([x, y], i) => lounger(b, x, y, [0x49a6e8, 0x49a6e8, 0xf46d5e, 0xf46d5e, 0x5fbf5a, 0x5fbf5a, ORANGE, ORANGE][i]!));
    parasol(b, 0.8, 0.45, RED);
    parasol(b, 0.8, 1.75, BLUE);
    parasol(b, 2.4, 0.45, YELLOW);
    parasol(b, 2.4, 1.75, PINK);
    palm(b, 3.5, 0.6, 1.3, 0.5);
    for (const [x, y] of [[1.55, 0.8], [1.55, 2.1]] as Flat[]) {
      b.cone(x, y, 0, 0.1, 0.13, 0.2, WOOD, 0xe0aa72);
      b.cone(x, y, 0.2, 0.03, 0.04, 0.11, 0xffb52e, 0xfff3c4);
      b.line([x, y, 0.3], [x + 0.03, y, 0.38], RED, 0.8);
    }
    bag(b, 0.45, 2.75, PINK);
    beachBall(b, 3.5, 1.7, 0.13, 0.13);
    b.cone(3.6, 2.4, 0, 0.07, 0.1, 0.14, YELLOW, 0xe2bd75);
    rock(b, 3.8, 2.85, 0.1, 1);
    // Étoile de mer
    for (let i = 0; i < 5; i++) b.line([3.15, 2.72, 0.03], [3.15 + Math.cos(i * 1.257) * 0.11, 2.72 + Math.sin(i * 1.257) * 0.11, 0.02], ORANGE, 1.8);
  },

  toilets(b) {
    b.floor(0, 0, 3, 3, paving(0xdfe8ec, 0xa8bac6));
    const wall: Paint = (x, y, z) => {
      if (z > 0.36) return (cladding(0xfbf5e6, y > 2.19 ? 0 : 1, 0.13) as At)(x, y, z);
      const side = y > 2.19 ? x : y;
      return side % 0.12 < 0.018 || z % 0.12 < 0.018 ? 0xe8f6fb : 0x3a9bd4;
    };
    b.box(0.3, 0.5, 0, 2.4, 1.7, 0.95, wall);
    b.roof(0.12, 0.32, 0.95, 2.76, 2.06, 0.6, shingles(0x2f86c9), cladding(0xfbf5e6, 1, 0.13));
    b.line([0.12, 2.38, 0.94], [2.88, 2.38, 0.94], WHITE, 2);
    // Lanterneau
    b.box(1.2, 1.1, 1.4, 0.6, 0.5, 0.28, 0xfbf5e6);
    b.roof(1.1, 1, 1.68, 0.8, 0.7, 0.25, shingles(0x2f86c9), WHITE);
    door(b, 0.55, 2.21, BLUE);
    door(b, 1.95, 2.21, PINK);
    // Silhouettes au-dessus des portes
    for (const [x, color, skirt] of [[0.62, BLUE, false], [2.02, PINK, true]] as [number, number, boolean][]) {
      b.plate([[x, 0.79], [x + 0.32, 0.79], [x + 0.32, 1.09], [x, 1.09]], 2.4, 0.03, (px, _y, z) => {
        const [u, v] = [Math.abs(px - x - 0.16), z - 0.79];
        return Math.hypot(u, v - 0.23) < 0.038 || (v > 0.05 && v < 0.18 && u < (skirt ? 0.12 - v * 0.45 : 0.045)) ? WHITE : color;
      }, WHITE);
    }
    pane(b, 1.27, 2.21, 0.5, 0.42, 0.24);
    // Lavabo extérieur
    b.box(1.22, 2.3, 0, 0.52, 0.2, 0.3, 0xdfe8ec, (x, y) => (Math.hypot(x - 1.48, (y - 2.4) * 1.6) < 0.13 ? 0x7fdcee : 0xffffff));
    planter(b, 2.62, 2.5, 0.3, 0.42, [PINK, WHITE]);
    planter(b, 0.08, 2.5, 0.3, 0.42, [YELLOW, WHITE]);
    bin(b, 2.86, 0.6, BLUE);
    foliage(b, 0.15, 0.3, 0.16, 0.22, 0x4c9c37, 1);
  },

  changingRooms(b) {
    b.floor(0, 0, 5, 3, planks(0xc99660, 0.16));
    [RED, BLUE, YELLOW, GREEN, PINK].forEach((color, i) => {
      const x = 0.12 + i * 0.97;
      const [X, m] = [x + 0.86, x + 0.43];
      b.box(x, 0.6, 0.06, 0.86, 1.3, 0.94, (px, py) => {
        const s = py > 1.89 ? px - x : py;
        return s % 0.215 < 0.012 ? 0x9a8f86 : Math.floor(s / 0.1075) % 2 ? WHITE : color;
      });
      b.triangle([x, 1.9, 1], [X, 1.9, 1], [m, 1.9, 1.45], color);
      // Hublot du pignon
      b.plate(oval(m, 1.13, 0.085, 0.085, 2, 18), 1.9, 0.03, 0x9fdcef, WHITE);
      for (const [from, to] of [[x - 0.07, m], [m, X + 0.07]] as Flat[]) {
        const z = (at: number) => 1.5 - Math.abs(at - m) * 1.12;
        b.quad([from, 2, z(from)], [to, 2, z(to)], [to, 0.5, z(to)], [from, 0.5, z(from)], (_x, y) => (y % 0.17 < 0.025 ? blend(color, 0x1c1840, 0.45) : blend(color, 0xffffff, 0.12)));
        b.line([from, 2.01, z(from)], [to, 2.01, z(to)], WHITE, 2);
      }
      door(b, x + 0.23, 1.91, blend(color, 0x1c1840, 0.22), 0.4, 0.72);
      b.box(x + 0.18, 1.98, 0, 0.5, 0.2, 0.06, 0xe0aa72);
    });
    for (const x of [0.5, 3]) {
      for (const dx of [0.1, 1.2]) b.box(x + dx, 2.45, 0, 0.07, 0.24, 0.17, 0x6b4a30);
      b.box(x, 2.42, 0.17, 1.4, 0.3, 0.05, planks(0xd9a468, 0.1, 1));
    }
    bag(b, 0.7, 2.5, TEAL);
    b.ball(3.5, 2.56, 0.26, 0.09, WHITE, 0.5, 1.6);
    // Douche de plage
    b.line([2.42, 2.6, 0], [2.42, 2.6, 0.98], 0xe4ebf2, 1.8);
    b.line([2.42, 2.6, 0.98], [2.62, 2.6, 0.98], 0xe4ebf2, 1.8);
    b.cone(2.62, 2.6, 0.9, 0.08, 0.03, 0.07, STEEL);
    b.floor(2.25, 2.35, 0.55, 0.5, (x, y) => ((x * 14) % 1 < 0.35 || (y * 14) % 1 < 0.35 ? 0x9fb6c2 : 0x4f7f96), 0.02);
    planter(b, 0.05, 2.35, 0.26, 0.5, [RED, WHITE]);
    planter(b, 4.7, 2.35, 0.26, 0.5, [YELLOW, WHITE]);
  },

  snackBar(b) {
    b.floor(0, 0, 3, 3, paving(0xf8d3a6, 0xd49f66));
    b.box(0.4, 0.4, 0, 2.2, 1.4, 1.05, (x, y, z) => {
      const s = y > 1.79 ? x : y;
      return z < 0.08 ? 0x8d4a22 : z < 0.5 ? (s % 0.13 < 0.018 ? 0xc85a17 : ORANGE) : z < 0.55 ? WHITE : 0xffeebf;
    }, 0xf6cfa0);
    // Comptoir : intérieur sombre, étagères et vitrine
    b.quad([0.6, 1.81, 0.55], [2.4, 1.81, 0.55], [2.4, 1.81, 0.98], [0.6, 1.81, 0.98], (x, _y, z) => {
      const cell = Math.floor(x / 0.11);
      return z > 0.75 && z < 0.78 ? 0xa8683a : z > 0.78 && z < 0.9 && x % 0.11 < 0.075 ? [RED, YELLOW, GREEN, WHITE, BLUE][cell % 5]! : 0x4a2c1c;
    }, false);
    b.box(0.5, 1.8, 0.47, 2, 0.26, 0.07, WHITE);
    b.cone(0.75, 1.95, 0.54, 0.05, 0.07, 0.13, stripes(RED, WHITE, 0.03), 0xffd76a);
    b.cone(0.95, 1.96, 0.54, 0.04, 0.05, 0.1, BLUE, 0x7a3b1c);
    b.box(1.95, 1.86, 0.54, 0.3, 0.14, 0.05, 0xd9a468, 0xffd34d);
    // Store à rayures avec volant festonné
    const cloth = stripes(RED, WHITE, 0.2);
    b.quad([0.3, 1.8, 1.2], [2.7, 1.8, 1.2], [2.7, 2.38, 0.94], [0.3, 2.38, 0.94], cloth);
    b.quad([0.3, 2.38, 0.94], [2.7, 2.38, 0.94], [2.7, 2.38, 0.8], [0.3, 2.38, 0.8], (x, y, z) => (z < 0.87 - Math.sqrt(Math.max(0, 0.01 - ((((x - 0.3) % 0.2) + 0.2) % 0.2 - 0.1) ** 2)) * 0.7 ? null : (cloth as At)(x, y, z)));
    b.box(0.3, 0.3, 1.05, 2.4, 1.55, 0.13, RED, 0xf4e3c4);
    // Cornet géant sur le toit
    b.cone(1.5, 1, 1.18, 0.07, 0.38, 0.7, (x, y, z) => {
      const a = Math.atan2(y - 1, x - 1.5) * 4;
      return Math.sin(a + z * 15) > 0.82 || Math.sin(a - z * 15) > 0.82 ? 0xb06f2c : 0xe9b058;
    });
    b.gloss = 0.4;
    b.ball(1.5, 1, 2.0, 0.42, 0xff7fae);
    for (let i = 0; i < 9; i++) b.ball(1.5 + Math.cos(i * 0.7) * 0.36, 1 + Math.sin(i * 0.7) * 0.36, 1.9 - (i % 2) * 0.05, 0.1, 0xff7fae);
    b.ball(1.5, 1, 2.38, 0.31, 0xfff3d6);
    b.ball(1.5, 1, 2.72, 0.1, RED);
    b.gloss = 0;
    b.line([1.5, 1, 2.8], [1.56, 1, 2.93], 0x3f8f35, 1);
    for (let i = 0; i < 16; i++) b.ball(1.5 + Math.cos(i * 2.4) * 0.28, 1 + Math.sin(i * 2.4) * 0.28, 2.45 + (i % 4) * 0.05, 0.028, [BLUE, YELLOW, GREEN][i % 3]!);
    // Ardoise du menu
    b.plate([[0.08, 0.02], [0.4, 0.02], [0.4, 0.5], [0.08, 0.5]], 2.5, 0.04, (x, _y, z) => (x < 0.115 || x > 0.365 || z < 0.06 || z > 0.46 ? WOOD : z % 0.09 < 0.03 && noise(Math.floor(x * 32), Math.floor(z / 0.09)) > 0.3 ? 0xf4f4e8 : 0x2c3b3a), WOOD);
    table(b, 0.85, 2.68, TEAL);
    table(b, 2.3, 2.62, ORANGE);
    b.box(2.62, 0.7, 0, 0.3, 0.5, 0.36, 0xe8f0f4, STEEL);
    bin(b, 2.85, 1.75, GREEN);
  },
};

/** Emplacement libre : terre retournée, chantier et pancarte « + ». */
export function drawEmptyLot(b: Baker, w: number, d: number): void {
  b.floor(0.1, 0.1, w - 0.2, d - 0.2, (x, y) => {
    const edge = Math.min(x - 0.1, y - 0.1, w - 0.1 - x, d - 0.1 - y);
    if (edge < 0.08 + noise(Math.floor(x * 9), Math.floor(y * 9)) * 0.1) return null;
    const tracks = Math.abs(((y + Math.sin(x * 1.3) * 0.12) % 1.6) - 0.6) < 0.06 || Math.abs(((y + Math.sin(x * 1.3) * 0.12) % 1.6) - 0.95) < 0.06;
    const grain = noise(Math.floor(x * 24), Math.floor(y * 24));
    const soft = Math.sin(x * 2.7 + y * 1.1) * Math.sin(y * 3.3 - x * 0.7);
    const base = blend(0xc79a63, soft > 0 ? 0xe2bd86 : 0x9d6f42, Math.abs(soft) * 0.5);
    if (grain > 0.975) return 0x8f8a80;
    return tracks ? blend(base, 0x7d5533, 0.45) : grain < 0.1 ? blend(base, 0x7d5533, 0.35) : base;
  });
  const corners: Flat[] = [[0.2, 0.2], [w - 0.2, 0.2], [w - 0.2, d - 0.2], [0.2, d - 0.2]];
  corners.forEach((a, i) => {
    const c = corners[(i + 1) % 4]!;
    const n = Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]));
    for (let k = 0; k < n; k++) {
      const at = (s: number): Flat => [a[0] + ((c[0] - a[0]) * s) / n, a[1] + ((c[1] - a[1]) * s) / n];
      const p = at(k);
      b.line([p[0], p[1], 0], [p[0], p[1], 0.4], 0xc68a50, 2);
      b.ball(p[0], p[1], 0.42, 0.045, ORANGE);
      for (let s = 0; s < 8; s++) {
        const [u, v] = [at(k + s / 8), at(k + (s + 1) / 8)];
        const sag = (q: number) => 0.34 - Math.sin((q / 8) * Math.PI) * 0.05;
        b.line([u[0], u[1], sag(s)], [v[0], v[1], sag(s + 1)], s % 2 ? WHITE : RED, 1.3);
      }
    }
  });
  // Matériel de chantier : tas de terre, sacs, planches, cônes, brouette
  b.ball(0.85, 0.85, 0, 0.42, (x, y, z) => (noise(Math.floor(x * 20), Math.floor((y + z) * 20)) > 0.6 ? 0xa9774a : 0x8d5f38), 0.75);
  for (let i = 0; i < 5; i++) b.box(w - 1.35 + (i % 2) * 0.04, 0.5 + (i % 3) * 0.13, 0.02 + Math.floor(i / 3) * 0.06, 0.95, 0.11, 0.05, i % 2 ? 0xd9a468 : 0xc68a50);
  for (const [x, y] of [[0.55, d - 0.65], [w - 0.55, d - 0.55]] as Flat[]) {
    b.box(x - 0.09, y - 0.09, 0, 0.18, 0.18, 0.025, DARK);
    b.cone(x, y, 0.02, 0.07, 0.015, 0.27, (_x, _y, z) => (z > 0.1 && z < 0.17 ? WHITE : ORANGE));
  }
  const [x, y] = [w / 2, d / 2];
  for (const dx of [-0.33, 0.33]) b.line([x + dx, y, 0], [x + dx, y, 0.75], 0x8d5a33, 2.4);
  b.plate([[x - 0.52, 0.55], [x + 0.52, 0.55], [x + 0.52, 1.2], [x - 0.52, 1.2]], y, 0.08, (px, _y, pz) => {
    const [u, v] = [Math.abs(px - x), Math.abs(pz - 0.875)];
    if (u > 0.47 || v > 0.28) return 0x8d5a33;
    // Un « + » : ici, on peut construire.
    if ((u < 0.055 && v < 0.19) || (v < 0.055 && u < 0.19)) return WHITE;
    return u < 0.27 && v < 0.24 ? 0x3c9b3a : pz % 0.16 < 0.018 ? 0xb98350 : 0xeabf7d;
  }, 0x8d5a33);
}
