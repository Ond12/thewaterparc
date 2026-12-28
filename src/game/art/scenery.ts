import { isPath, lotAt, MAP } from "../layout.ts";
import { palm } from "./attractions.ts";
import { Baker, project, TILE_H, TILE_W, unproject } from "./baker.ts";

export const BORDER = 2;
const EARTH = 46;

/** Hasard fixe : le parc a toujours le même décor. */
export function noise(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

type Prop = { height: number; draw: (b: Baker) => void };
const leaves = (a: number, b: number) => (x: number, y: number, z: number) => (noise(Math.round(x * 14), Math.round(y * 14 + z * 90)) > 0.62 ? b : a);

export const PROPS = {
  palm: { height: 3, draw: (b) => palm(b, 0.45, 0.5, 1.9, 0.4) },
  tree: {
    height: 2.4,
    draw: (b) => {
      b.cone(0.5, 0.5, 0, 0.09, 0.07, 0.6, 0x8a5a33);
      b.ball(0.5, 0.5, 0.95, 0.5, leaves(0x4c9c37, 0x68b944));
      b.ball(0.62, 0.42, 1.35, 0.34, leaves(0x58aa3d, 0x7cc850));
    },
  },
  pine: {
    height: 2.6,
    draw: (b) => {
      b.cone(0.5, 0.5, 0, 0.08, 0.08, 0.3, 0x7a4c2b);
      for (let i = 0; i < 4; i++) b.cone(0.5, 0.5, 0.25 + i * 0.4, 0.48 - i * 0.1, 0.05, 0.6, leaves(0x2f7f4a, 0x3f9656), null);
    },
  },
  bush: {
    height: 1,
    draw: (b) => {
      b.ball(0.4, 0.5, 0.18, 0.28, leaves(0x4c9c37, 0x68b944));
      b.ball(0.68, 0.58, 0.14, 0.22, leaves(0x58aa3d, 0x7cc850));
    },
  },
  flowers: {
    height: 0.6,
    draw: (b) => {
      b.cone(0.5, 0.5, 0, 0.42, 0.38, 0.1, 0xe8dcc0, 0x7a5230);
      for (let i = 0; i < 26; i++) {
        const [r, a] = [0.33 * Math.sqrt(i / 26), i * 2.4];
        const [x, y] = [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r];
        b.line([x, y, 0.1], [x, y, 0.2], 0x4fae3f);
        b.ball(x, y, 0.23, 0.05, [0xff5d7e, 0xffd23f, 0xffffff, 0xf0569c][i % 4]!);
      }
    },
  },
  bench: {
    height: 0.8,
    draw: (b) => {
      b.box(0.15, 0.4, 0.14, 0.7, 0.24, 0.05, 0xb97a45);
      b.box(0.15, 0.36, 0.24, 0.7, 0.05, 0.16, 0xcf9358);
      for (const x of [0.2, 0.8]) b.line([x, 0.5, 0], [x, 0.5, 0.16], 0x4a5560, 2);
    },
  },
  lamp: {
    height: 1.8,
    draw: (b) => {
      b.line([0.5, 0.5, 0], [0.5, 0.5, 1.25], 0x2f6f73, 2);
      b.ball(0.5, 0.5, 1.33, 0.12, 0xfff2b0);
      b.cone(0.5, 0.5, 1.42, 0.12, 0.02, 0.1, 0x2f6f73, null);
    },
  },
  /** Portique d'entrée, à cheval sur l'allée. */
  gate: {
    height: 3.4,
    draw: (b) => {
      for (const x of [-0.45, 2.1]) {
        b.box(x, 0.2, 0, 0.5, 0.6, 1.7, (_x, _y, z) => (Math.floor(z * 3.5) % 2 ? 0xf7f3e8 : 0x23a6b8), 0xf7f3e8);
        b.ball(x + 0.25, 0.5, 1.98, 0.28, 0xff8a2b);
      }
      b.box(-0.45, 0.35, 1.45, 3.05, 0.3, 0.5, 0xe2433b, 0xf7f3e8);
      for (let i = 0; i < 9; i++) {
        const x = 0.2 + i * 0.22;
        b.triangle([x, 0.66, 1.45], [x + 0.2, 0.66, 1.45], [x + 0.1, 0.66, 1.2], [0xffc929, 0x4fae3f, 0x2f7fd6][i % 3]!, false);
      }
      // Une vague blanche sur le bandeau : le jeu n'a pas encore de nom.
      for (let i = 0; i < 40; i++) {
        const x = 0.15 + i * 0.048;
        b.line([x, 0.66, 1.68 + Math.sin(i * 0.62) * 0.09], [x + 0.05, 0.66, 1.68 + Math.sin(i * 0.62 + 0.62) * 0.09], 0xf7f3e8, 3, 0.85);
      }
    },
  },
} satisfies Record<string, Prop>;
export type PropId = keyof typeof PROPS;

/** Où poser chaque élément de décor. */
export function sceneryPlan(): { id: PropId; x: number; y: number }[] {
  const plan: { id: PropId; x: number; y: number }[] = [{ id: "gate", x: 18, y: 31 }];
  for (let y = 0; y < MAP.d; y++) {
    for (let x = 0; x < MAP.w; x++) {
      if (isPath(x, y) || lotAt(x, y)) continue;
      const luck = noise(x + 0.5, y + 7.3);
      const edge = x < 2 || y < 2 || x > 30 || y > 30;
      // Rien de haut devant une attraction : on doit la voir.
      const hides = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2], [3, 3]].some(([dx = 0, dy = 0]) => lotAt(x - dx, y - dy));
      const nearPath = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx = 0, dy = 0]) => isPath(x + dx, y + dy));
      const front = y > 30;
      if (front) {
        if (Math.abs(x - 18.5) > 2.5) plan.push({ id: luck > 0.5 ? "flowers" : "bush", x, y });
      } else if (hides) {
        if (luck > 0.8 && nearPath) plan.push({ id: "bench", x, y });
        else if (luck > 0.3) plan.push({ id: luck > 0.55 ? "bush" : "flowers", x, y });
      } else if (edge) {
        if (luck > 0.42) plan.push({ id: luck > 0.8 ? "pine" : luck > 0.58 ? "tree" : "palm", x, y });
        else if (luck > 0.25) plan.push({ id: "bush", x, y });
      } else if (nearPath && luck > 0.78) plan.push({ id: "lamp", x, y });
      else if (nearPath && luck > 0.55) plan.push({ id: "bench", x, y });
      else if (luck > 0.33) plan.push({ id: luck > 0.45 ? "flowers" : "bush", x, y });
      else if (luck > 0.16) plan.push({ id: "palm", x, y });
    }
  }
  return plan;
}

/** Le terrain entier en une image : pelouse tondue, allées, et la tranche de terre comme sur un plateau de jeu. */
export function drawGround(): { image: ImageData; x: number; y: number } {
  const [left] = project(-BORDER, MAP.d + BORDER);
  const [right] = project(MAP.w + BORDER, -BORDER);
  const [, top] = project(-BORDER, -BORDER);
  const [, bottom] = project(MAP.w + BORDER, MAP.d + BORDER);
  const image = new ImageData(right - left, bottom - top + EARTH);
  const { data, width, height } = image;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const [x, y] = unproject(px + left + 0.5, py + top + 0.5);
      const color = x <= MAP.w + BORDER && y <= MAP.d + BORDER ? (x >= -BORDER && y >= -BORDER ? groundAt(x, y) : null) : earthAt(px, py, px + left, py + top);
      if (color === null) continue;
      data.set([(color >> 16) & 255, (color >> 8) & 255, color & 255, 255], (py * width + px) * 4);
    }
  }
  return { image, x: left, y: top };
}

function groundAt(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const grain = noise(Math.floor(x * 32), Math.floor(y * 32));
  // L'allée d'entrée continue jusqu'au bord du plateau.
  const outside = (i === 18 || i === 19) && j >= MAP.d;
  if (!outside && !isPath(i, j)) {
    const mown = (i + j) % 2 === 0;
    return grain > 0.93 ? 0x8ed052 : grain < 0.08 ? 0x4f9a33 : mown ? 0x6cb73f : 0x64ae3a;
  }
  const free = (a: number, b: number) => !isPath(a, b) && !((a === 18 || a === 19) && b >= MAP.d);
  const [fx, fy] = [x - i, y - j];
  if ((fx < 0.08 && free(i - 1, j)) || (fx > 0.92 && free(i + 1, j)) || (fy < 0.08 && free(i, j - 1)) || (fy > 0.92 && free(i, j + 1))) return 0xf6ead0;
  const shift = Math.floor(y * 3) % 2 ? 0.25 : 0;
  const joint = (y * 3) % 1 < 0.12 || ((x + shift) * 2) % 1 < 0.08;
  return joint ? 0xd0a083 : noise(Math.floor((x + shift) * 2), Math.floor(y * 3)) > 0.7 ? 0xecc3a2 : 0xe3b594;
}

function earthAt(_px: number, _py: number, sx: number, sy: number): number | null {
  const [cx, cy] = project(MAP.w + BORDER, MAP.d + BORDER);
  // Bord du plateau au-dessus de ce pixel
  const edge = cy - (Math.abs(sx - cx) * TILE_H) / TILE_W;
  const [minX] = project(-BORDER, MAP.d + BORDER);
  const [maxX] = project(MAP.w + BORDER, -BORDER);
  const deep = sy - edge;
  if (deep < 0 || deep > EARTH - 2 || sx < minX || sx > maxX) return null;
  if (deep < 5 + noise(Math.floor(sx / 3), 3) * 5) return sx < cx ? 0x58a035 : 0x437f2c;
  const layer = noise(Math.floor(sx / 7), Math.floor(deep / 6));
  const lit = sx < cx;
  return layer > 0.86 ? (lit ? 0xc59a6a : 0x8d6a4a) : layer < 0.2 ? (lit ? 0x94653c : 0x64432a) : lit ? 0xa87547 : 0x74502f;
}

