import type { ModelId } from "../../core/catalog.ts";
import { Baker, contains, curve, oval, type Flat, type Paint, type Vec } from "./baker.ts";

/** Ce que font les visiteurs une fois entrés. Tout est en cases, à partir du coin de l'emplacement. */
export type Fun =
  /** Ils nagent, ou marchent dans l'eau peu profonde. */
  | { kind: "swim"; area: (x: number, y: number) => boolean; wade: boolean }
  /** Ils glissent le long d'un des chemins. Dans un tube, on ne les voit pas avant `visibleFrom`. */
  | { kind: "ride"; paths: Vec[][]; seconds: number; visibleFrom: number; ring: boolean }
  /** Ils s'installent à des places fixes. */
  | { kind: "sit"; spots: Vec[]; lying: boolean }
  /** Ils entrent dans un bâtiment. */
  | { kind: "inside" };

export type Drawing = {
  /** Hauteur maximale, en cases. */
  height: number;
  fun: Fun;
  /** `t` va de 0 à 1 sur un cycle d'animation de l'eau. */
  draw: (b: Baker, t: number) => void;
};

const WHITE = 0xf7f3e8;
const RED = 0xe2433b;
const YELLOW = 0xffc929;
const BLUE = 0x2f7fd6;
const ORANGE = 0xff8a2b;
const PINK = 0xf0569c;
const GREEN = 0x4fae3f;
const PURPLE = 0x8d58c9;
const WOOD = 0xb97a45;
const STEEL = 0xb9c4cf;
const TAU = 2 * Math.PI;

/** Eau d'un bassin : reflets qui dansent, quelques tons seulement. */
function water(t: number, base = 0x2fb9dc, light = 0x7fe3ee, dark = 0x1f9fcb): Paint {
  return (x, y) => {
    const a = Math.sin(x * 5.1 + Math.sin(y * 3.7 + t * TAU) * 1.3) + Math.sin(y * 6.3 + Math.sin(x * 4.1 - t * TAU) * 1.4);
    return a > 1.45 ? light : a < -1.3 ? dark : base;
  };
}
/** Dalles autour des bassins, avec leurs joints. */
const paving = (color: number, joint: number, holes: readonly (readonly Flat[])[] = []): Paint => (x, y) =>
  holes.some((shape) => contains(shape, x, y)) ? null : ((x * 2) % 1 + 1) % 1 < 0.07 || ((y * 2) % 1 + 1) % 1 < 0.07 ? joint : color;
const stripes = (a: number, b: number, width: number, axis: 0 | 1 | 2 = 0): Paint => (...at) => (Math.floor(at[axis] / width + 1e-4) % 2 === 0 ? a : b);
const planks: Paint = (x) => (((x * 6) % 1 + 1) % 1 < 0.12 ? 0x9a6034 : 0xcf9358);
/** Bassin avec une margelle claire. */
function basin(b: Baker, shape: readonly Flat[], wide: readonly Flat[], paint: Paint, rim: number = WHITE): void {
  const xs = wide.map(([x]) => x);
  const ys = wide.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  b.floor(x, y, Math.max(...xs) - x, Math.max(...ys) - y, (px, py) => (contains(wide, px, py) && !contains(shape, px, py) ? rim : null), 0.03);
  b.pool(shape, paint);
}

export function parasol(b: Baker, x: number, y: number, color: number, height = 0.95): void {
  b.line([x, y, 0], [x, y, height], WHITE, 2);
  b.cone(x, y, height - 0.12, 0.5, 0.02, 0.26, (px, py) => (Math.floor(((Math.atan2(py - y, px - x) / TAU + 1) * 8) % 8) % 2 ? color : WHITE), null);
}

export function palm(b: Baker, x: number, y: number, height = 1.9, turn = 0): void {
  const lean = 0.2;
  for (let i = 0; i < 7; i++) {
    const t = i / 7;
    b.cone(x + lean * t * t, y, t * height, 0.085 - t * 0.02, 0.07 - t * 0.02, height / 7 + 0.02, i % 2 ? 0x9b6b3f : 0xb98350);
  }
  const top: Vec = [x + lean, y, height];
  for (let i = 0; i < 8; i++) {
    const angle = turn + (i / 8) * TAU;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const at = (r: number, z: number, side: number): Vec => [top[0] + c * r - s * side, top[1] + s * r + c * side, top[2] + z];
    const ribs = [at(0, 0.02, 0), at(0.35, 0.2, 0), at(0.7, 0.08, 0), at(0.95, -0.28, 0)];
    for (let k = 1; k < ribs.length; k++) {
      const [r, R] = [(k - 1) * 0.33, k * 0.32];
      const [w, W] = [k === 1 ? 0.03 : 0.17, k === 3 ? 0.02 : 0.17];
      const dip = (z: number) => z - 0.08;
      const [z, Z] = [ribs[k - 1]![2] - top[2], ribs[k]![2] - top[2]];
      b.quad(ribs[k - 1]!, ribs[k]!, at(R, dip(Z), W), at(r, dip(z), w), 0x4dae3a);
      b.quad(ribs[k - 1]!, ribs[k]!, at(R, dip(Z), -W), at(r, dip(z), -w), 0x3b9433);
    }
  }
  b.ball(top[0] + 0.07, top[1] + 0.07, top[2] - 0.04, 0.07, 0x7a4a26);
}

function lounger(b: Baker, x: number, y: number, color: number): void {
  b.box(x, y, 0.08, 0.32, 0.62, 0.07, color);
  b.quad([x, y, 0.15], [x + 0.32, y, 0.15], [x + 0.32, y - 0.26, 0.42], [x, y - 0.26, 0.42], color);
  b.line([x + 0.02, y + 0.58, 0], [x + 0.02, y + 0.58, 0.1], WHITE);
  b.line([x + 0.3, y + 0.58, 0], [x + 0.3, y + 0.58, 0.1], WHITE);
}

/** Demi-tube ouvert vers le haut, vu de l'intérieur comme de l'extérieur. */
const chute = (radius: number): Flat[] =>
  Array.from({ length: 9 }, (_, i): Flat => {
    const angle = Math.PI + (i / 8) * Math.PI;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.8 + radius * 0.6];
  });
const tube = (radius: number): Flat[] => Array.from({ length: 13 }, (_, i): Flat => [Math.cos((i / 12) * TAU) * radius, Math.sin((i / 12) * TAU) * radius]);

/** Filet d'eau qui coule au fond d'un toboggan. */
function stream(b: Baker, path: readonly Vec[], width: number, t: number): void {
  let length = 0;
  path.slice(1).forEach((to, i) => {
    const from = path[i]!;
    const foam = Math.sin(length * 9 - t * TAU) > 0.45;
    length += Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    b.sweep([from, to], [[-width, 0.035], [width, 0.035]], foam ? 0xd8fbff : 0x62d3ee);
  });
}

/** Tour d'accès : poteaux, croisillons, escalier vu de face et plateforme. */
function tower(b: Baker, x: number, y: number, w: number, d: number, h: number, color: number, roof: number | null): void {
  for (const px of [x + 0.05, x + w - 0.05]) for (const py of [y + 0.05, y + d - 0.05]) b.line([px, py, 0], [px, py, h], STEEL, 3);
  for (let z = 0; z + 0.7 <= h; z += 0.7) {
    b.line([x, y + d, z], [x + w, y + d, z + 0.7], 0x8996a5);
    b.line([x + w, y + d, z], [x + w, y, z + 0.7], 0x8996a5);
    // Une volée de marches par étage, à l'intérieur.
    for (let i = 0; i < 6; i++) b.box(x + 0.12 + (i / 6) * (w - 0.3), y + d * 0.35, z + (i / 6) * 0.7, 0.12, d * 0.35, 0.05, 0xd9dee4);
    b.box(x, y, z + 0.66, w, d * 0.32, 0.05, 0xc3ccd6);
  }
  b.box(x, y, h - 0.06, w, d, 0.1, color, 0xe7d9b4);
  for (const [a, c] of [[[x, y], [x + w, y]], [[x, y], [x, y + d]], [[x + w, y], [x + w, y + d]]] as [Flat, Flat][]) {
    b.line([a[0], a[1], h + 0.35], [c[0], c[1], h + 0.35], WHITE);
    b.line([a[0], a[1], h + 0.2], [c[0], c[1], h + 0.2], WHITE);
  }
  if (roof === null) return;
  for (const px of [x + 0.05, x + w - 0.05]) for (const py of [y + 0.05, y + d - 0.05]) b.line([px, py, h], [px, py, h + 0.75], WHITE, 2);
  const peak: Vec = [x + w / 2, y + d / 2, h + 1.25];
  const corners: Vec[] = [[x - 0.12, y - 0.12, h + 0.75], [x + w + 0.12, y - 0.12, h + 0.75], [x + w + 0.12, y + d + 0.12, h + 0.75], [x - 0.12, y + d + 0.12, h + 0.75]];
  corners.forEach((corner, i) => b.triangle(corner, corners[(i + 1) % 4]!, peak, roof));
  b.line(peak, [peak[0], peak[1], peak[2] + 0.35], WHITE);
  b.triangle([peak[0], peak[1], peak[2] + 0.35], [peak[0], peak[1], peak[2] + 0.17], [peak[0] + 0.3, peak[1], peak[2] + 0.26], YELLOW, false);
}

const posts = (b: Baker, path: readonly Vec[], every: number, color = STEEL) => {
  for (let i = every; i < path.length - 1; i += every) if (path[i]![2] > 0.35) b.line([path[i]![0], path[i]![1], 0], path[i]!, color, 2);
};

const splash = (b: Baker, x: number, y: number, t: number, size = 0.4) => {
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.4 + t * TAU;
    const r = size * (0.3 + 0.7 * ((i * 0.37 + t) % 1));
    b.ball(x + Math.cos(angle) * r, y + Math.sin(angle) * r, 0.02 + 0.12 * Math.sin(((i * 0.37 + t) % 1) * Math.PI), 0.06, 0xf4ffff);
  }
};

const paddle = oval(1.95, 2.05, 1.55, 1.5, 2);
const small = oval(2.35, 2.05, 1.75, 1.25, 7);
const LARGE = oval(3.55, 2.55, 2.75, 1.65, 3);
const LAGOON = (x: number, y: number) => contains(LARGE, x, y);
const SPORT = oval(3.5, 2.05, 3, 1.35, 20);
const PLAY = oval(2.5, 2.5, 2.15, 2.15, 6);

const STRAIGHT = curve([[1.5, 1.2, 2.75], [1.5, 1.7, 2.7], [1.5, 2.6, 2.05], [1.5, 3.5, 1.35], [1.5, 4.4, 0.6], [1.5, 5, 0.16], [1.5, 5.7, 0.02]]);
const STRAIGHT_POOL = oval(1.5, 5.75, 0.95, 0.85, 6);
const LANES = [0.9, 1.63, 2.36, 3.09].map((x) => curve([[x, 1.1, 2.3], [x, 1.7, 2.2], [x, 2.5, 1.5], [x, 3.1, 1.42], [x, 3.9, 0.7], [x, 4.4, 0.62], [x, 5.1, 0.12], [x, 5.8, 0.02]]));
const RACE_POOL = oval(2, 5.85, 1.65, 0.75, 8);
const HELIX = curve(
  [[2.1, 2.1, 3.3], ...Array.from({ length: 22 }, (_, i): Vec => {
    const angle = -1.2 + i * 0.58;
    return [2.3 + Math.cos(angle) * 1.35, 2.2 + Math.sin(angle) * 1.3, 3.15 - i * 0.133];
  }), [2.7, 3.6, 0.2], [3.3, 3.95, 0.04]],
  5,
);
const TUBE_POOL = oval(3.6, 3.95, 1.05, 0.72, 4);
const FALL = curve([[1.5, 1.35, 4.3], [1.5, 1.75, 4.22], [1.5, 2.05, 3.5], [1.5, 2.3, 2.2], [1.5, 2.65, 1], [1.5, 3.3, 0.26], [1.5, 4.3, 0.1], [1.5, 5.1, 0.03]]);
const FALL_POOL = oval(1.5, 4.7, 0.75, 1.05, 6);
const RIVER_OUT = oval(4, 3, 3.65, 2.65, 2.6);
const RIVER_IN = oval(4, 3, 2.45, 1.5, 2.4);
const RIVER = Array.from({ length: 61 }, (_, i): Vec => {
  const angle = Math.PI / 2 + (i / 60) * TAU;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [4 + 3.05 * Math.sign(c) * Math.abs(c) ** 0.8, 3 + 2.07 * Math.sign(s) * Math.abs(s) ** 0.8, -0.14];
});
const inWaves = (x: number, y: number) => x > 0.75 && x < 6.3 && y > 0.75 && y < 4.4 + Math.sin(x * 1.7) * 0.12;
const COASTER = curve([
  [1.2, 4.6, 0.35], [1.1, 3.4, 0.9], [1.1, 1.9, 2.2], [1.5, 0.95, 3.1], [2.6, 0.8, 3.35], [3.7, 0.85, 2.6], [4.7, 0.95, 1.1], [5.6, 1, 1],
  [6.6, 1.05, 2.1], [7.6, 1.4, 2.4], [8.05, 2.4, 2], [7.7, 3.3, 1.5], [6.7, 3.55, 1.25], [5.4, 3.3, 1.5], [4.3, 3.3, 1.3], [3.3, 3.8, 0.6], [3.4, 4.6, 0.12], [4.6, 4.85, 0.02], [6.4, 4.85, 0.02],
]);
const COASTER_POOL = oval(5.4, 4.85, 2.5, 0.7, 6);
const LOUNGERS: Flat[] = [0.35, 0.95, 1.95, 2.55].flatMap((x): Flat[] => [[x, 0.65], [x, 1.95]]);

export const DRAWINGS: Record<ModelId, Drawing> = {
  paddlingPool: {
    height: 1.4,
    fun: { kind: "swim", wade: true, area: (x, y) => contains(paddle, x, y) && Math.hypot(x - 1.9, y - 1.9) > 0.5 },
    draw(b, t) {
      b.floor(0, 0, 4, 4, paving(0xffe3a3, 0xeccb84, [paddle]));
      basin(b, paddle, oval(1.95, 2.05, 1.75, 1.7), water(t, 0x5ed6e8, 0xb4f4f4, 0x46c5df), PINK);
      b.cone(1.9, 1.9, -0.16, 0.12, 0.1, 0.85, WHITE);
      b.ball(1.9, 1.9, 0.66, 0.58, (x, y) => (Math.sin(x * 11) * Math.sin(y * 11) > 0.45 ? WHITE : RED), 0.62);
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * TAU;
        const [x, y] = [1.9 + Math.cos(angle) * 0.57, 1.9 + Math.sin(angle) * 0.57];
        b.line([x, y, 0.6 - ((t + i / 3) % 1) * 0.3], [x, y, 0.3 - ((t + i / 3) % 1) * 0.3], 0xe6fdff, 1, 0.9);
      }
      for (const [x, y] of [[0.95, 2.9], [3, 1.3]] as Flat[]) {
        b.ball(x, y, -0.06, 0.15, YELLOW, 0.7);
        b.ball(x + 0.07, y + 0.05, 0.08, 0.08, YELLOW);
        b.ball(x + 0.14, y + 0.1, 0.06, 0.03, ORANGE);
      }
    },
  },
  smallPool: {
    height: 1.4,
    fun: { kind: "swim", wade: false, area: (x, y) => contains(small, x, y) },
    draw(b, t) {
      b.floor(0, 0, 5, 4, paving(0xf3dcb0, 0xdcc190, [small]));
      basin(b, small, oval(2.35, 2.05, 1.92, 1.42, 7), water(t));
      for (const y of [1.6, 1.85]) {
        b.line([4.25, y, 0], [4.25, y, 0.35], WHITE);
        b.line([4.25, y, 0.35], [4, y, 0.3], WHITE);
        b.line([4, y, 0.3], [4, y, -0.1], WHITE);
      }
      parasol(b, 4.6, 0.6, ORANGE);
      lounger(b, 4.45, 2.6, BLUE);
      b.ball(1.4, 2.5, -0.05, 0.16, (x, y) => (Math.floor(Math.atan2(y - 2.5, x - 1.4) * 1.3) % 2 ? RED : WHITE));
    },
  },
  largePool: {
    height: 1.7,
    fun: { kind: "swim", wade: false, area: LAGOON },
    draw(b, t) {
      b.floor(0, 0, 7, 5, paving(0xf0d5a8, 0xd9bb88, [LARGE]));
      basin(b, LARGE, oval(3.55, 2.55, 2.95, 1.85, 3), water(t, 0x27a9d8, 0x74dced, 0x1b8dc4));
      // Plongeoir
      b.line([0.45, 2.3, 0], [0.45, 2.3, 0.75], STEEL, 2);
      b.line([0.45, 2.75, 0], [0.45, 2.75, 0.75], STEEL, 2);
      b.box(0.25, 2.3, 0.72, 1.35, 0.42, 0.06, 0x3a78c8, 0xf4f7fa);
      parasol(b, 6.6, 0.5, RED);
      parasol(b, 0.55, 0.55, GREEN);
      parasol(b, 6.6, 4.5, YELLOW);
      lounger(b, 5.95, 0.45, WHITE);
      b.cone(4.6, 2.2, -0.08, 0.26, 0.26, 0.1, 0xffe14d, (x, y) => (Math.hypot(x - 4.6, y - 2.2) < 0.14 ? null : 0xffe14d));
    },
  },
  sportsPool: {
    height: 1,
    fun: { kind: "swim", wade: false, area: (x, y) => contains(SPORT, x, y) },
    draw(b, t) {
      b.floor(0, 0, 7, 4, paving(0xd8e3ea, 0xb7c7d2, [SPORT]));
      const waves = water(t, 0x2f9fe0, 0x7ccdf2, 0x2388cc);
      basin(b, SPORT, oval(3.5, 2.05, 3.16, 1.5, 20), (x, y, z) => (Math.abs(((y - 0.7) % 0.675) - 0.34) < 0.045 && x > 0.9 && x < 6.1 ? 0x1c5f9e : (waves as (x: number, y: number, z: number) => number)(x, y, z)), BLUE);
      for (let i = 1; i < 4; i++) {
        const y = 0.7 + i * 0.675;
        for (let x = 0.52; x < 6.48; x += 0.06) b.line([x, y, -0.12], [x + 0.05, y, -0.12], Math.floor(x / 0.24) % 2 ? RED : WHITE, 2, 0.8);
      }
      for (let i = 0; i < 4; i++) b.box(0.08, 0.85 + i * 0.675, 0, 0.26, 0.36, 0.26, 0xf4f7fa, YELLOW);
      b.box(6.55, 0.3, 0, 0.3, 0.3, 0.95, 0x24415f, 0x38618a);
    },
  },
  jacuzzi: {
    height: 1.6,
    fun: { kind: "sit", lying: false, spots: [[0.55, 0.9, 0.14], [1.2, 0.75, 0.14], [0.85, 1.45, 0.14], [1.75, 1.85, 0.14], [2.4, 1.9, 0.14], [2, 2.45, 0.14], [1.35, 1.2, 0.14], [2.45, 2.35, 0.14]] },
    draw(b, t) {
      b.floor(0, 0, 3, 3, planks);
      for (const [x, y, k] of [[0.95, 1, 0], [2.05, 2.1, 1]] as [number, number, number][]) {
        b.cone(x, y, 0, 0.78, 0.8, 0.3, (px, py) => (Math.floor(Math.atan2(py - y, px - x) * 6) % 2 ? 0x9c5a30 : 0xb56e3e), (px, py) => (Math.hypot(px - x, py - y) < 0.62 ? null : 0xd99a63));
        const foam: Paint = (px, py) => (Math.sin(px * 17 + t * TAU + k) + Math.sin(py * 19 - t * TAU) + Math.sin((px + py) * 9) > 0.5 ? 0xf2ffff : 0x6fdcea);
        b.floor(x - 0.65, y - 0.65, 1.3, 1.3, (px, py, z) => (Math.hypot(px - x, py - y) < 0.63 ? (foam as (x: number, y: number, z: number) => number)(px, py, z) : null), 0.22);
      }
      b.box(2.3, 0.3, 0, 0.4, 0.4, 0.3, 0xc65b3a, 0x6b4a2c);
      for (let i = 0; i < 5; i++) b.line([2.5, 0.5, 0.3], [2.5 + Math.cos(i * 1.3) * 0.18, 0.5 + Math.sin(i * 1.3) * 0.18, 1], 0x6fbf3f, 2);
      parasol(b, 0.45, 2.45, PURPLE, 1.05);
    },
  },
  playStructure: {
    height: 3.6,
    fun: { kind: "swim", wade: true, area: (x, y) => contains(PLAY, x, y) && (x > 3.85 || y > 3.7) },
    draw(b, t) {
      b.floor(0, 0, 5, 5, paving(0xffe3a3, 0xeccb84, [PLAY]));
      basin(b, PLAY, oval(2.5, 2.5, 2.35, 2.35, 6), water(t, 0x5ed6e8, 0xb4f4f4, 0x46c5df), YELLOW);
      const deck = (x: number, y: number, w: number, d: number, h: number, rail: number, roof: number) => {
        for (const px of [x + 0.06, x + w - 0.06]) for (const py of [y + 0.06, y + d - 0.06]) b.line([px, py, -0.15], [px, py, h + 0.8], roof, 3);
        b.box(x, y, h - 0.08, w, d, 0.1, rail, planks);
        b.quad([x, y + d, h + 0.05], [x + w, y + d, h + 0.05], [x + w, y + d, h + 0.3], [x, y + d, h + 0.3], stripes(rail, WHITE, 0.12, 0));
        b.quad([x + w, y, h + 0.05], [x + w, y + d, h + 0.05], [x + w, y + d, h + 0.3], [x + w, y, h + 0.3], stripes(rail, WHITE, 0.12, 1));
        b.roof(x - 0.1, y - 0.1, h + 0.8, w + 0.2, d + 0.2, 0.4, roof, WHITE);
      };
      deck(0.75, 0.75, 1.2, 1.2, 1.5, BLUE, RED);
      deck(2.5, 0.8, 1.1, 1.1, 0.95, ORANGE, GREEN);
      deck(0.8, 2.55, 1.1, 1.05, 0.85, PINK, PURPLE);
      b.box(1.95, 1.1, 0.95, 0.6, 0.45, 0.06, WOOD);
      b.box(1.1, 1.95, 0.95, 0.45, 0.6, 0.06, WOOD);
      const slide = curve([[3.55, 1.35, 1], [3.95, 1.4, 0.8], [4.15, 1.9, 0.45], [4.05, 2.6, 0.05], [3.95, 3, -0.08]], 6);
      b.sweep(slide, chute(0.24), YELLOW);
      stream(b, slide, 0.12, t);
      const other = curve([[1.35, 3.5, 0.9], [1.4, 3.85, 0.7], [1.75, 4.1, 0.35], [2.4, 4.1, -0.06]], 6);
      b.sweep(other, chute(0.24), GREEN);
      stream(b, other, 0.12, t);
      // Le seau géant, qui se renverse
      b.line([2.35, 2.35, -0.1], [2.35, 2.35, 2.45], STEEL, 4);
      const tilt = Math.max(0, Math.sin(t * TAU)) * 0.35;
      b.cone(2.35 + tilt * 0.4, 2.35 + tilt * 0.4, 2.4, 0.34, 0.5, 0.7, (_x, _y, z) => (z > 2.95 ? WHITE : RED), 0x62d3ee);
      if (tilt > 0) for (let i = 0; i < 12; i++) b.line([2.8 + (i % 4) * 0.05, 2.65 + Math.floor(i / 4) * 0.06, 2.6], [2.9 + (i % 4) * 0.06, 2.75 + Math.floor(i / 4) * 0.08, -0.1], i % 2 ? 0xd8fbff : 0x8be6f5, 2, 0.8);
    },
  },
  straightSlide: {
    height: 4.6,
    fun: { kind: "ride", paths: [STRAIGHT], seconds: 2.6, visibleFrom: 0, ring: false },
    draw(b, t) {
      b.floor(0, 0, 3, 7, paving(0xd9e7bd, 0xc2d3a2, [STRAIGHT_POOL]));
      basin(b, STRAIGHT_POOL, oval(1.5, 5.75, 1.12, 1.02, 6), water(t));
      tower(b, 0.85, 0.35, 1.3, 1.1, 2.7, BLUE, RED);
      posts(b, STRAIGHT, 11);
      b.sweep(STRAIGHT, chute(0.42), YELLOW);
      stream(b, STRAIGHT, 0.24, t);
      splash(b, 1.5, 5.75, t);
    },
  },
  racingSlide: {
    height: 4.2,
    fun: { kind: "ride", paths: LANES, seconds: 2.4, visibleFrom: 0, ring: false },
    draw(b, t) {
      b.floor(0, 0, 4, 7, paving(0xd9e7bd, 0xc2d3a2, [RACE_POOL]));
      basin(b, RACE_POOL, oval(2, 5.85, 1.8, 0.92, 8), water(t));
      tower(b, 0.5, 0.25, 3, 1, 2.2, ORANGE, PURPLE);
      LANES.forEach((lane, i) => {
        posts(b, lane, i % 3 === 0 ? 14 : 99);
        b.sweep(lane, chute(0.36), [RED, YELLOW, GREEN, BLUE][i]!);
        stream(b, lane, 0.2, (t + i / 4) % 1);
      });
      splash(b, 1.3, 5.85, t, 0.3);
      splash(b, 2.7, 5.85, (t + 0.5) % 1, 0.3);
    },
  },
  lazyRiver: {
    height: 2.8,
    fun: { kind: "ride", paths: [RIVER], seconds: 17, visibleFrom: 0, ring: true },
    draw(b, t) {
      const wet = (x: number, y: number) => contains(RIVER_OUT, x, y) && !contains(RIVER_IN, x, y);
      const pave = paving(0xf0d5a8, 0xd9bb88) as (x: number, y: number, z: number) => number;
      b.floor(0, 0, 8, 6, (x, y, z) => (contains(RIVER_OUT, x, y) ? null : pave(x, y, z)));
      const flow = water(t, 0x2cb5c9, 0x8aeae6, 0x1f9bb8) as (x: number, y: number, z: number) => number;
      b.pool(RIVER_OUT, (x, y, z) => (wet(x, y) ? flow(x, y, z) : null), 0xe6c79a);
      b.floor(1.5, 1.5, 5, 3, (x, y) => (contains(RIVER_IN, x, y) ? (contains(oval(4, 3, 2.25, 1.32, 2.4), x, y) ? (Math.sin(x * 23) * Math.sin(y * 19) > 0.5 ? 0x64b944 : 0x78c850) : 0xf4e0ac) : null));
      RIVER_IN.forEach((a, i) => {
        const c = RIVER_IN[(i + 1) % RIVER_IN.length]!;
        b.quad([a[0], a[1], -0.16], [c[0], c[1], -0.16], [c[0], c[1], 0], [a[0], a[1], 0], 0xd9b77f, false);
      });
      for (const [x, y, r] of [[2.4, 2.5, 0.28], [2.75, 2.35, 0.2], [5.6, 3.6, 0.26], [5.3, 3.8, 0.18], [4.2, 2, 0.2]] as [number, number, number][]) b.ball(x, y, 0.05, r, 0x9aa0a8, 0.8);
      palm(b, 3.2, 3.1, 1.8, 0.3);
      palm(b, 4.7, 2.5, 2.1, 1);
      palm(b, 5.5, 3.1, 1.5, 0.6);
      b.box(3.7, 3.1, 0, 0.7, 0.6, 0.5, planks, WOOD);
      b.roof(3.55, 2.95, 0.5, 1, 0.9, 0.42, 0xd8a845, 0xb98350);
      // Passerelle vers l'île
      for (let i = 0; i < 12; i++) {
        const [s, S] = [i / 12, (i + 1) / 12];
        const z = (k: number) => 0.05 + Math.sin(k * Math.PI) * 0.42;
        b.quad([5.9 + s * 2, 2.6, z(s)], [5.9 + S * 2, 2.6, z(S)], [5.9 + S * 2, 3.15, z(S)], [5.9 + s * 2, 3.15, z(s)], i % 2 ? WOOD : 0xcf9358);
        for (const y of [2.6, 3.15]) b.line([5.9 + s * 2, y, z(s) + 0.3], [5.9 + S * 2, y, z(S) + 0.3], RED, 2);
      }
    },
  },
  tubeSlide: {
    height: 5.2,
    fun: { kind: "ride", paths: [HELIX], seconds: 5, visibleFrom: 0.93, ring: true },
    draw(b, t) {
      b.floor(0, 0, 5, 5, paving(0xd9e7bd, 0xc2d3a2, [TUBE_POOL]));
      basin(b, TUBE_POOL, oval(3.6, 3.95, 1.2, 0.87, 4), water(t));
      tower(b, 1.7, 1.6, 1.1, 1.1, 3.2, PINK, YELLOW);
      posts(b, HELIX, 14);
      b.sweep(HELIX.slice(0, -5), tube(0.31), (x, y, z) => (Math.floor((Math.atan2(y - 2.2, x - 2.3) / TAU) * 12 + 24) % 4 === 0 && z > 0.2 ? 0xbff3ff : PURPLE));
      splash(b, 3.6, 3.95, t);
    },
  },
  freeFall: {
    height: 6.2,
    fun: { kind: "ride", paths: [FALL], seconds: 1.5, visibleFrom: 0, ring: false },
    draw(b, t) {
      b.floor(0, 0, 3, 6, paving(0xd9e7bd, 0xc2d3a2, [FALL_POOL]));
      basin(b, FALL_POOL, oval(1.5, 4.7, 0.9, 1.2, 6), water(t));
      tower(b, 0.95, 0.4, 1.1, 1.05, 4.25, RED, BLUE);
      posts(b, FALL, 13);
      b.sweep(FALL, chute(0.38), ORANGE);
      stream(b, FALL, 0.2, t);
      splash(b, 1.5, 4.5, t);
    },
  },
  wavePool: {
    height: 1.7,
    fun: { kind: "swim", wade: false, area: (x, y) => inWaves(x, y) && y > 1.2 },
    draw(b, t) {
      const sand: Paint = (x, y) => (x > 0.55 && x < 6.5 && y > 0.75 && y < 4.4 + Math.sin(x * 1.7) * 0.12 ? null : Math.sin(x * 37) * Math.sin(y * 31) > 0.7 ? 0xe9c987 : 0xf7dfa4);
      b.floor(0, 0, 7, 6, sand);
      const surface = water(t, 0x2aa7d6, 0x6fd9ec, 0x1c8cc2) as (x: number, y: number, z: number) => number;
      // La houle part du mur du fond et vient mourir sur la plage.
      const swell = (y: number) => Math.sin(y * 3.4 - t * TAU) * 0.11 * Math.max(0, 1 - y / 5);
      const n = 60;
      for (let i = 0; i < n; i++) {
        const [y, Y] = [0.75 + (i / n) * 3.8, 0.75 + ((i + 1) / n) * 3.8];
        b.quad([0.55, y, swell(y) - 0.06], [6.5, y, swell(y) - 0.06], [6.5, Y, swell(Y) - 0.06], [0.55, Y, swell(Y) - 0.06], (x, py, z) => {
          const shore = 4.4 + Math.sin(x * 1.7) * 0.12;
          if (py > shore) return null;
          if (py > shore - 0.16 - Math.sin(t * TAU) * 0.07) return 0xf4ffff;
          const crest = Math.sin(py * 3.4 - t * TAU + Math.sin(x * 2.2) * 0.25);
          return crest > 0.9 && py < 4 ? 0xeafcff : py > 3.6 ? 0x6fdbe6 : surface(x, py, z);
        }, false);
      }
      b.box(0.4, 0.3, 0, 6.25, 0.45, 0.85, (x, _y, z) => (z > 0.65 ? WHITE : Math.floor(x * 2.4) % 2 ? 0x2b7fc4 : 0x3f98dc), WHITE);
      for (let i = 0; i < 5; i++) b.quad([1 + i * 1.15, 0.76, 0.05], [1.7 + i * 1.15, 0.76, 0.05], [1.7 + i * 1.15, 0.76, 0.38], [1 + i * 1.15, 0.76, 0.38], 0x173e63, false);
      b.box(0.25, 0.75, 0, 0.3, 3.6, 0.16, WHITE);
      b.box(6.5, 0.75, 0, 0.3, 3.6, 0.16, WHITE);
      parasol(b, 1.1, 5.25, YELLOW);
      parasol(b, 5.7, 5.2, PINK);
      lounger(b, 1.6, 5.15, BLUE);
      lounger(b, 4.9, 5.15, RED);
      palm(b, 6.65, 5.5, 1.5, 0.4);
    },
  },
  waterCoaster: {
    height: 5,
    fun: { kind: "ride", paths: [COASTER], seconds: 7, visibleFrom: 0, ring: true },
    draw(b, t) {
      b.floor(0, 0, 9, 6, paving(0xd9e7bd, 0xc2d3a2, [COASTER_POOL]));
      basin(b, COASTER_POOL, oval(5.4, 4.85, 2.66, 0.86, 6), water(t));
      COASTER.forEach(([x, y, z], i) => {
        if (i % 6 !== 0 || z < 0.5) return;
        b.line([x - 0.22, y, 0], [x, y, z], WHITE, 2);
        b.line([x + 0.22, y, 0], [x, y, z], WHITE, 2);
        for (let k = 0.6; k < z; k += 0.6) b.line([x - 0.22 * (1 - k / z), y, k], [x + 0.22 * (1 - k / z), y, k], STEEL);
      });
      b.sweep(COASTER, chute(0.36), BLUE);
      for (const side of [-0.36, 0.36]) b.sweep(COASTER, [[side - 0.05, 0.24], [side + 0.05, 0.24]], RED);
      stream(b, COASTER, 0.22, t);
      // Gare de départ
      b.box(0.35, 4.75, 0, 1.6, 0.85, 0.25, WOOD, planks);
      for (const [x, y] of [[0.45, 4.85], [1.85, 4.85], [0.45, 5.5], [1.85, 5.5]] as Flat[]) b.line([x, y, 0.25], [x, y, 1.1], WHITE, 2);
      b.roof(0.2, 4.6, 1.1, 1.9, 1.15, 0.45, stripes(RED, WHITE, 0.24), RED);
      b.ball(6.9, 2.3, 0.1, 0.7, 0x9aa0a8, 0.9);
      b.ball(6.2, 2.6, 0.05, 0.5, 0xaab0b6, 0.9);
      palm(b, 2.6, 2.5, 1.5, 0.2);
      splash(b, 3.6, 4.7, t, 0.45);
    },
  },
  deckchairs: {
    height: 1.5,
    fun: { kind: "sit", lying: true, spots: LOUNGERS.map(([x, y]): Vec => [x + 0.16, y + 0.25, 0.17]) },
    draw(b) {
      b.floor(0, 0, 4, 3, (x, y) => (Math.sin(x * 37) * Math.sin(y * 31) > 0.7 ? 0xe9c987 : 0xf7dfa4));
      LOUNGERS.forEach(([x, y], i) => lounger(b, x, y, [BLUE, BLUE, RED, RED, GREEN, GREEN, ORANGE, ORANGE][i]!));
      parasol(b, 0.8, 0.45, RED);
      parasol(b, 0.8, 1.75, BLUE);
      parasol(b, 2.4, 0.45, YELLOW);
      parasol(b, 2.4, 1.75, PINK);
      palm(b, 3.55, 0.6, 1.2, 0.5);
    },
  },
  toilets: {
    height: 1.7,
    fun: { kind: "inside" },
    draw(b) {
      b.floor(0, 0, 3, 3, paving(0xd8e3ea, 0xb7c7d2));
      b.box(0.3, 0.5, 0, 2.4, 1.7, 0.95, (_x, _y, z) => (z < 0.3 ? 0x3f9fd8 : WHITE));
      b.roof(0.15, 0.35, 0.95, 2.7, 2, 0.55, stripes(0x2f86c9, 0x2978b6, 0.2), WHITE);
      for (const [x, color] of [[0.6, BLUE], [1.9, PINK]] as [number, number][]) {
        b.quad([x, 2.21, 0], [x + 0.45, 2.21, 0], [x + 0.45, 2.21, 0.72], [x, 2.21, 0.72], color, false);
        b.quad([x + 0.15, 2.22, 0.36], [x + 0.3, 2.22, 0.36], [x + 0.3, 2.22, 0.6], [x + 0.15, 2.22, 0.6], WHITE, false);
      }
      b.box(2.45, 2.45, 0, 0.35, 0.35, 0.25, 0xc65b3a, GREEN);
    },
  },
  changingRooms: {
    height: 1.9,
    fun: { kind: "inside" },
    draw(b) {
      b.floor(0, 0, 5, 3, planks);
      [RED, BLUE, YELLOW, GREEN, PINK].forEach((color, i) => {
        const x = 0.12 + i * 0.97;
        b.box(x, 0.6, 0, 0.86, 1.3, 1, stripes(color, WHITE, 0.143));
        // Pignon face à l'allée
        const [X, m] = [x + 0.86, x + 0.43];
        b.triangle([x, 1.9, 1], [X, 1.9, 1], [m, 1.9, 1.45], color);
        b.quad([x - 0.06, 2, 0.95], [m, 2, 1.5], [m, 0.5, 1.5], [x - 0.06, 0.5, 0.95], WHITE);
        b.quad([X + 0.06, 2, 0.95], [m, 2, 1.5], [m, 0.5, 1.5], [X + 0.06, 0.5, 0.95], WHITE);
        b.quad([x + 0.24, 1.91, 0], [x + 0.62, 1.91, 0], [x + 0.62, 1.91, 0.75], [x + 0.24, 1.91, 0.75], 0x5b3b22, false);
      });
      b.box(0.5, 2.4, 0.16, 1.3, 0.25, 0.06, WOOD);
      b.box(3, 2.4, 0.16, 1.3, 0.25, 0.06, WOOD);
    },
  },
  snackBar: {
    height: 2.8,
    fun: { kind: "inside" },
    draw(b) {
      b.floor(0, 0, 3, 3, paving(0xf6cfa0, 0xe2b480));
      b.box(0.4, 0.4, 0, 2.2, 1.4, 1.05, (_x, _y, z) => (z < 0.5 ? ORANGE : 0xffe9b8), 0xf6cfa0);
      b.quad([0.6, 1.81, 0.5], [2.4, 1.81, 0.5], [2.4, 1.81, 0.95], [0.6, 1.81, 0.95], 0x5b3b22, false);
      b.box(0.5, 1.8, 0.45, 2, 0.22, 0.06, WHITE);
      b.quad([0.3, 1.8, 1.18], [2.7, 1.8, 1.18], [2.7, 2.35, 0.9], [0.3, 2.35, 0.9], stripes(RED, WHITE, 0.24));
      b.box(0.3, 0.3, 1.05, 2.4, 1.55, 0.13, RED, 0xf4e3c4);
      // Cornet géant sur le toit
      b.cone(1.5, 1, 1.18, 0.06, 0.36, 0.7, (x, y, z) => (Math.sin((x - y) * 20) > 0.6 || Math.sin(z * 22) > 0.7 ? 0xb97a35 : 0xe5a950));
      b.ball(1.5, 1, 2, 0.4, PINK);
      b.ball(1.5, 1, 2.35, 0.3, 0xfff3d6);
      b.ball(1.5, 1, 2.65, 0.09, RED);
      for (const [x, y] of [[0.6, 2.6], [2.3, 2.6]] as Flat[]) {
        b.line([x, y, 0], [x, y, 0.3], STEEL, 2);
        b.cone(x, y, 0.3, 0.24, 0.24, 0.05, WHITE);
      }
    },
  },
};

/** Emplacement libre : terre battue, piquets, ruban et pancarte. */
export function drawEmptyLot(b: Baker, w: number, d: number): void {
  b.floor(0.12, 0.12, w - 0.24, d - 0.24, (x, y) => {
    const grain = Math.sin(x * 13.7 + y * 5.1) * Math.sin(y * 17.3 - x * 3.3);
    return grain > 0.62 ? 0xa9774a : grain < -0.7 ? 0xd6a972 : 0xc4935c;
  });
  const corners: Flat[] = [[0.2, 0.2], [w - 0.2, 0.2], [w - 0.2, d - 0.2], [0.2, d - 0.2]];
  corners.forEach((a, i) => {
    const c = corners[(i + 1) % 4]!;
    const n = Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]));
    for (let k = 0; k < n; k++) {
      const at = (s: number): Flat => [a[0] + ((c[0] - a[0]) * s) / n, a[1] + ((c[1] - a[1]) * s) / n];
      const p = at(k);
      b.line([p[0], p[1], 0], [p[0], p[1], 0.42], 0xf4efe0, 2);
      for (let s = 0; s < 4; s++) {
        const [u, v] = [at(k + s / 4), at(k + (s + 1) / 4)];
        b.line([u[0], u[1], 0.34], [v[0], v[1], 0.34], s % 2 ? WHITE : RED);
      }
    }
  });
  const [x, y] = [w / 2, d / 2];
  b.line([x - 0.3, y, 0], [x - 0.3, y, 0.7], WOOD, 2);
  b.line([x + 0.3, y, 0], [x + 0.3, y, 0.7], WOOD, 2);
  b.box(x - 0.5, y, 0.6, 1, 0.08, 0.55, 0xe6b56e);
  // Un « + » : ici, on peut construire.
  b.quad([x - 0.05, y + 0.1, 0.7], [x + 0.05, y + 0.1, 0.7], [x + 0.05, y + 0.1, 1.05], [x - 0.05, y + 0.1, 1.05], 0x2c7a34, false);
  b.quad([x - 0.2, y + 0.1, 0.83], [x + 0.2, y + 0.1, 0.83], [x + 0.2, y + 0.1, 0.92], [x - 0.2, y + 0.1, 0.92], 0x2c7a34, false);
}
