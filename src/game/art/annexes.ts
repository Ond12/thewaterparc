import type { ModelId } from "../../core/catalog.ts";
import { coasterOf, fallsOf, lanesOf, raceTower, straightOf, straightTower, tubeTower } from "../fun.ts";
import { door, duck, pane, pennant, posts, slide, splash, type Draw } from "./attractions.ts";
import { blend, curve, oval, type Baker, type Flat, type Paint, type Vec } from "./baker.ts";
import {
  balloonArch, balloons, beachBar, bleachers, cabana, clockTower, dolphin, dome, flamingo, floodlight, fountain, grove, hedge, hoop, lamp, lights, lit, octopus, PARTY, pinwheel, shiny, star, statue, strawParasol,
  topiary, torch, trophy,
} from "./extras.ts";
import {
  BLUE, cladding, DARK, flowers, foliage, GOLD, GREEN, lounger, ORANGE, palm, parasol, paving, PINK, planks, planter, PURPLE, RED, ring, rock, sand, shingles, STEEL, stripes, table, TAU, TEAL, towel,
  WHITE, WOOD, YELLOW,
} from "./furniture.ts";

const pavers = paving(0xf5dfb6, 0xd2b27c);
/** Point du chemin le plus proche d'une profondeur donnée. */
const at = (path: readonly Vec[], y: number): Vec => path.reduce((best, point) => (Math.abs(point[1] - y) < Math.abs(best[1] - y) ? point : best));
/** Bandeau lumineux en haut d'une tour de toboggan. */
const crown = (b: Baker, x: number, y: number, w: number, z: number, t: number) => {
  lights(b, [x, y, z], [x + w, y, z], t, 0.06);
  lights(b, [x + w, y, z], [x + w, y - 1.1, z], t, 0.06);
};
/** Tour fine portant une étoile : le signal des grands toboggans au niveau 20. */
const beacon = (b: Baker, x: number, y: number, h: number) => {
  shiny(b, 0.9, () => {
    b.cone(x, y, 0, 0.2, 0.14, 0.2, WHITE);
    b.cone(x, y, 0.2, 0.09, 0.05, h, stripes(GOLD, WHITE, 0.2, 2));
  });
  star(b, x, y - 0.03, h + 0.42, 0.32);
};

/** Ce que chaque bâtiment ajoute autour de lui, palier après palier. Le reste, tours et bassins, change dans attractions.ts et fun.ts. */
export const annexes: Record<ModelId, Draw> = {
  straightSlide(b, t, level) {
    const [h, shift] = straightTower(level);
    if (level >= 5) {
      palm(b, 3.45, 0.9, 1.6, 0.4);
      flowers(b, 3.35, 1.45, 0, 0.26, [ORANGE, YELLOW, WHITE], 3);
      hedge(b, 3.05, 6.7, 0.85, 0.2);
    }
    if (level >= 8) {
      b.floor(3, 2.2, 0.95, 2.1, pavers, 0.01);
      lounger(b, 3.1, 2.75, 0x49a6e8);
      lounger(b, 3.55, 2.75, 0xf46d5e);
      parasol(b, 3.45, 2.35, YELLOW);
      table(b, 3.45, 3.85, TEAL);
    }
    if (level >= 12) {
      beachBar(b, 3.02, 4.85, 0.85, TEAL);
      for (const y of [2.9]) hoop(b, ...lift(at(straightOf(level), y), 0.2), 0.62, RED);
    }
    if (level >= 14) {
      rock(b, 0.55, 0.3, 0.42, 1);
      grove(b, 0.4, 1.15, 0.36, 1);
      grove(b, 3.2, -0.5, 0.42, 2);
    }
    if (level >= 16) for (const y of [2.1, 3.7]) hoop(b, ...lift(at(straightOf(level), y), 0.2), 0.62, y < 3 ? ORANGE : PURPLE, 0.25);
    if (level >= 18) {
      crown(b, 0.85, 1.5 - shift, 1.3, h + 0.75, t);
      for (const y of [4.6, 6.4]) lamp(b, 0.25, y);
      lamp(b, 3.6, 4.5);
    }
    if (level >= 20) {
      beacon(b, 3.5, 0, 2.6);
      statue(b, 3.45, 6.25, 0.85, GOLD);
    }
  },

  racingSlide(b, t, level) {
    const [h, shift] = raceTower(level);
    const wide = level >= 14;
    if (level >= 5) {
      palm(b, 4.62, 0.7, 1.7, 0.4);
      planter(b, 4.5, 1.7, 0.3, 1.1, [RED, YELLOW, WHITE]);
    }
    if (level >= 8) {
      // Chronomètre géant au-dessus de l'arrivée
      const x = wide ? 1.75 : 1.3;
      for (const px of [x + 0.15, x + 1.25]) b.line([px, 4.98, 1.0], [px, 4.98, 1.3], STEEL, 2);
      b.box(x, 4.93, 1.22, 1.4, 0.12, 0.5, (px, _y, z) => {
        const [u, v] = [px - x - 0.12, z - 1.32];
        const cell = Math.floor(u / 0.3);
        const f = u - cell * 0.3;
        if (cell < 0 || cell > 3 || v < 0 || v > 0.3 || f > 0.2) return DARK;
        const on = f < 0.04 || f > 0.16 || v < 0.04 || v > 0.26 || Math.abs(v - 0.15) < 0.02;
        return on ? 0xffd34d : 0x1a2338;
      }, YELLOW);
    }
    if (level >= 12) {
      // Podium
      for (const [y, tall, color] of [[3.2, 0.2, ORANGE], [3.55, 0.32, GOLD], [3.9, 0.14, STEEL]] as const) b.box(4.42, y, 0, 0.46, 0.35, tall, color, WHITE);
      balloons(b, 4.65, 4.6, t);
    }
    if (level >= 14) {
      grove(b, 0.2, 0.55, 0.3, 1);
      lights(b, [0.12, 5, 1.05], [0.12, 1.6, 1.4], t);
      lights(b, [4.88, 5, 1.05], [4.88, 1.6, 1.4], t);
      for (const x of [0.12, 4.88]) b.line([x, 1.6, 0], [x, 1.6, 1.4], WHITE, 1.8);
    }
    if (level >= 16) {
      // Portique de feux au milieu de la descente
      const z = at(lanesOf(level)[0]!, 3)[2] + 0.75;
      for (const x of [0.4, 4.3]) b.line([x, 3, 0], [x, 3, z + 0.2], PURPLE, 3);
      b.box(0.35, 2.95, z, 4, 0.12, 0.26, stripes(DARK, 0x25304a, 0.36), PURPLE);
      lit(b, 0.9, () => {
        for (let i = 0; i < 11; i++) b.ball(0.6 + i * 0.35, 3.1, z + 0.13, 0.075, [RED, YELLOW, 0x6cf07a][i % 3]!);
      });
    }
    if (level >= 18) {
      crown(b, 0.5, 1.25 - shift, 3.72, h + 0.75, t);
      balloonArch(b, 0.1, 4.8, 6.9, 1.5);
    }
    if (level >= 20) {
      trophy(b, 4.62, 5.45, 0.95);
      beacon(b, 4.7, -0.5, 2.8);
    }
  },

  freeFall(b, t, level) {
    const falls = fallsOf(level);
    if (level >= 5) {
      palm(b, 3.55, 0.6, 1.7, 0.2);
      grove(b, 0.35, 0.6, 0.3, 1);
    }
    if (level >= 8) {
      planter(b, 0.1, 3.5, 0.3, 1.1, [RED, ORANGE, YELLOW]);
      b.box(3.6, 3.4, 0, 0.3, 1.3, 0.17, planks(0xd9a468, 0.1), planks(0xd9a468, 0.1));
      parasol(b, 3.7, 3, RED);
    }
    if (level >= 12) for (const y of [2.05, 2.45]) hoop(b, ...lift(at(falls[0]!, y), 0.18), 0.58, YELLOW);
    if (level >= 14) {
      rock(b, 3.5, -0.6, 0.4, 2);
    }
    if (level >= 16) for (const y of [2.05, 2.45]) hoop(b, ...lift(at(falls[1]!, y), 0.18), 0.58, TEAL, 0.25);
    if (level >= 18) {
      crown(b, 0.95, 0.05, 2.35, 7.9, t);
      for (const [x, y] of [[0.15, 4.9], [3.85, 5.9]] as Flat[]) torch(b, x, y, t);
      balloons(b, 3.75, 1.7, t, 1.5, 7);
    }
    if (level >= 20) beacon(b, 0.45, -1.4, 4.2);
  },

  tubeSlide(b, t, level) {
    const h = tubeTower(level);
    if (level >= 5) {
      palm(b, 5.5, 0.8, 1.8, 0.3);
      palm(b, 5.6, 2.4, 1.4, 1);
      flowers(b, 5.45, 1.6, 0, 0.28, [PINK, PURPLE, WHITE], 2);
    }
    if (level >= 8) {
      b.floor(5, 3, 0.95, 1.95, pavers, 0.01);
      lounger(b, 5.1, 3.45, PURPLE);
      lounger(b, 5.55, 3.45, PINK);
      parasol(b, 5.5, 3.1, PURPLE);
      table(b, 5.45, 4.55, PINK);
    }
    if (level >= 10) {
      grove(b, 0.6, -0.6, 0.45, 1);
      grove(b, 4.2, -0.7, 0.42, 2);
    }
    if (level >= 12) {
      // Rocher et sa cascade derrière la tour
      rock(b, 2.6, -1, 0.75, 3);
      rock(b, 1.8, -0.8, 0.5, 5);
      waterfall(b, 2.35, -0.3, 0.75, 0.5, t);
      for (let i = 0; i < 6; i++) ring(b, 0.45, 3.85, 0.06 + i * 0.12, 0.19, PARTY[i]!, 0.06);
    }
    if (level >= 14) lights(b, [2.8, 2.7, h + 0.8], [5.85, 4.8, 1.2], t, 0.5);
    if (level >= 16) balloonArch(b, 0.6, 2.2, 4.85, 1.35);
    if (level >= 18) {
      // Une deuxième piste, qui descend dans l'autre sens
      const second = curve([[2.75, 1.75, h * 0.62], [3.7, 0.9, h * 0.56], [4.7, 0.4, h * 0.47], [5.4, 0.9, h * 0.38], [5.45, 2, h * 0.29], [5.1, 3.1, h * 0.17], [4.75, 3.7, 0.45], [4.35, 4, 0.08]], 7);
      posts(b, second, 12);
      slide(b, second, 0.33, YELLOW, t, 7);
      splash(b, 4.3, 4.05, t, 0.35);
    }
    if (level >= 20) {
      crown(b, 1.7, 2.7, 1.1, h + 0.75, t);
      beacon(b, 0.5, -1.5, 3.4);
      statue(b, 5.45, -1.4, 1.2, GOLD);
    }
  },

  waterCoaster(b, t, level) {
    const path = coasterOf(level);
    if (level >= 5) {
      foliage(b, 2.4, 1.9, 0.2, 0.36, 0x5fae3f, 7);
      flowers(b, 2.9, 3.1, 0, 0.3, [ORANGE, PINK, WHITE], 5);
      planter(b, 3.1, 5.72, 1.2, 0.24, [RED, YELLOW]);
    }
    if (level >= 8) {
      parasol(b, 8.55, 3.85, YELLOW);
      balloons(b, 2.3, 4.55, t);
      topiary(b, 0.25, 4.35, RED);
    }
    if (level >= 12) {
      // Les rochers deviennent un volcan
      const [x, y] = [6.6, 2.35];
      const stone: Paint = (px, py, z) => {
        const a = Math.atan2(py - y, px - x);
        const vein = Math.abs(Math.sin(a * 2.5 + z * 2.4)) < 0.16;
        return vein && z > 0.25 ? 0xff7a1c : blend(0x6b5a52, 0x3a3038, 0.5 + 0.5 * Math.sin(a * 9 + z * 11));
      };
      b.cone(x, y, 0, 1, 0.36, 1.05, stone, 0xffa52b);
      lit(b, 0.75, () => b.cone(x, y, 1.03, 0.3, 0.3, 0.04, 0xffd04a));
    }
    if (level >= 14) {
      grove(b, 0.45, -1.4, 0.45, 0);
      grove(b, 3.4, -0.3, 0.4, 1);
      palm(b, 2.3, 0.4, 1.7, 0.6);
      palm(b, 9.6, 1.6, 1.4, 0.2);
      foliage(b, 6.2, 0.1, 0.25, 0.4, 0x4c9c37, 4);
    }
    if (level >= 16) {
      // Anneaux lumineux sur la première descente
      for (const [i, x] of [3.4, 3.9, 4.4].entries()) {
        const spot = path.find((point) => point[1] < -0.9 && point[0] >= x)!;
        sideHoop(b, [spot[0], spot[1], spot[2] + 0.2], 0.62, [RED, YELLOW, TEAL][i]!);
      }
      for (const [x, y] of [[3.05, 5.75], [8.05, 5.75], [0.2, 5.8]] as Flat[]) torch(b, x, y, t);
    }
    if (level >= 18) {
      lights(b, [2.1, 5.8, 1.5], [8.7, 5.85, 1.5], t, 0.35);
      for (const x of [2.1, 8.7]) b.line([x, 5.82, 0], [x, 5.82, 1.5], WHITE, 2);
      balloonArch(b, 0.3, 1.95, 5.85, 1.75);
    }
    if (level >= 20) {
      const peak = path.reduce((best, point) => (point[2] > best[2] ? point : best));
      b.line([peak[0], peak[1] - 0.5, 0], [peak[0], peak[1] - 0.5, peak[2] + 0.7], GOLD, 3);
      star(b, peak[0], peak[1] - 0.5, peak[2] + 1, 0.42);
      statue(b, 9.45, 5.2, 1.15, GOLD);
    }
  },

  smallPool(b, t, level) {
    if (level >= 5) {
      hedge(b, -0.92, -0.92, 5.8, 0.24);
      hedge(b, -0.92, -0.7, 0.24, 4.5);
      flowers(b, 1.9, -0.45, 0, 0.3, [PINK, WHITE], 1);
      flowers(b, 4.4, -0.45, 0, 0.3, [YELLOW, ORANGE], 2);
    }
    if (level >= 6) {
      b.floor(-0.66, 0.15, 0.66, 3.6, pavers, 0.01);
      for (const [y, color] of [[0.6, 0xf46d5e], [1.9, 0x5fbf5a], [3.05, 0xf0b429]] as Flat[]) lounger(b, -0.5, y, color);
      parasol(b, -0.4, 1.45, RED);
    }
    if (level >= 8) {
      topiary(b, 0.35, -0.4, RED);
      topiary(b, 3, -0.4, RED);
      palm(b, 4.75, -0.2, 1.6, 0.6);
    }
    if (level >= 10) {
      cabana(b, 1.15, -0.72, 1.3, 0.75, TEAL);
      flamingo(b, 1.3, 1.6, -0.1, 0.85);
    }
    if (level >= 12) fountain(b, -0.2, -0.35, 0.42, t);
    if (level >= 14) {
      // Un petit toboggan depuis la pelouse
      const path = curve([[3.45, -0.55, 1.15], [3.45, -0.2, 1.1], [3.45, 0.35, 0.6], [3.45, 0.85, 0.15], [3.45, 1.15, -0.04]], 6);
      for (const [x, y] of [[3.2, -0.75], [3.7, -0.75], [3.2, -0.35], [3.7, -0.35]] as Flat[]) b.line([x, y, 0], [x, y, 1.5], WHITE, 2);
      b.box(3.18, -0.78, 1.02, 0.54, 0.45, 0.08, BLUE, planks());
      b.roof(3.1, -0.85, 1.5, 0.7, 0.6, 0.28, shingles(RED), WHITE);
      slide(b, path, 0.25, YELLOW, t, 6);
      splash(b, 3.45, 1.2, t, 0.25);
    }
    if (level >= 16) {
      beachBar(b, 3.7, 3.05, 0.95, ORANGE);
      for (let i = 0; i < 3; i++) ring(b, 0.2, 2.9, 0.06 + i * 0.12, 0.17, PARTY[i + 2]!, 0.06);
    }
    if (level >= 18) {
      for (const [x, y] of [[0.25, 0.35], [0.25, 3.45], [3.5, 3.7]] as Flat[]) lamp(b, x, y, 1.25);
      lights(b, [0.25, 0.35, 1.3], [0.25, 3.45, 1.3], t);
      lights(b, [0.25, 3.45, 1.3], [3.5, 3.7, 1.3], t);
    }
    if (level >= 20) {
      dolphin(b, -0.2, -0.35, 1, 0.58);
      statue(b, 2.75, -0.4, 0.95, GOLD);
    }
  },

  largePool(b, t, level) {
    if (level >= 5) {
      hedge(b, -0.92, 0.1, 0.24, 4.7);
      flowers(b, -0.35, 0.5, 0, 0.27, [PINK, WHITE], 1);
      flowers(b, -0.35, 4.5, 0, 0.27, [YELLOW, RED], 2);
    }
    if (level >= 6) {
      lounger(b, -0.55, 1.35, 0x49a6e8);
      parasol(b, -0.4, 1.15, BLUE);
    }
    if (level >= 8) {
      palm(b, -0.5, 3.8, 1.8, 0.3);
      topiary(b, 1.45, 0.2, BLUE);
      topiary(b, 2.6, 0.2, BLUE);
      flamingo(b, 2, 3.3, -0.1, 1.15);
    }
    if (level >= 12) {
      statue(b, -0.4, 3, 0.8, BLUE);
      flamingo(b, 5.4, 2.4, -0.1, 0.95, YELLOW);
    }
    if (level >= 14) {
      // L'île gagne une cascade
      rock(b, 4.6, 1.75, 0.5, 3);
      rock(b, 4.55, 1.8, 0.42, 6);
      b.ball(4.6, 1.75, 0.45, 0.4, 0x9d9a96, 0.8);
      waterfall(b, 4.45, 2.15, 0.65, 0.4, t);
      palm(b, 4.75, 1.6, 1.7, 0.8);
      cabana(b, 5.55, -0.02, 1.35, 0.9, RED, 1.05);
    }
    if (level >= 16) {
      fountain(b, -0.4, 2.2, 0.42, t);
      beachBar(b, 4.95, 4.1, 1.2, BLUE);
    }
    if (level >= 18) {
      const poles: Flat[] = [[0.3, 0.75], [0.3, 4.65], [3.6, 4.8], [6.8, 4.75], [6.8, 1.1]];
      for (const [x, y] of poles) lamp(b, x, y, 1.45);
      poles.slice(1).forEach(([x, y], i) => lights(b, [...poles[i]!, 1.5], [x, y, 1.5], t, 0.3));
    }
    if (level >= 20) {
      dolphin(b, -0.4, 2.2, 1.05, 0.7);
      dolphin(b, 3.1, 1.7, 0.1, 0.9);
    }
  },

  sportsPool(b, t, level) {
    const back = -0.05;
    if (level >= 5) {
      for (let i = 0; i < 5; i++) {
        b.line([7.3, 0.4 + i * 0.75, 0], [7.3, 0.4 + i * 0.75, 1.25], WHITE, 1.6);
        pennant(b, 7.3, 0.4 + i * 0.75, 1.25, PARTY[i]!, (t + i / 5) % 1, 0.4);
      }
    }
    if (level >= 8) {
      b.box(7.55, 0.6, 0, 0.28, 1.2, 0.17, planks(0xd9a468, 0.1), planks(0xd9a468, 0.1));
      b.box(7.55, 2.2, 0, 0.28, 1.2, 0.17, planks(0xd9a468, 0.1), planks(0xd9a468, 0.1));
      topiary(b, 0.2, 0.25, BLUE);
      planter(b, 0.6, 0.05, 1.5, 0.25, [BLUE, WHITE]);
    }
    if (level >= 10) bleachers(b, 0.35, back, 6.3, level >= 12 ? 3 : 2, level >= 12 ? 0.75 : 0.4, level >= 12 ? 0.32 : 0.24);
    if (level >= 14) {
      // Le toit de la tribune
      for (const x of [0.4, 2.45, 4.5, 6.6]) b.line([x, -0.92, 0], [x, -0.92, 1.9], STEEL, 2.4);
      const cloth = stripes(BLUE, WHITE, 0.45);
      b.quad([0.25, -0.98, 1.9], [6.75, -0.98, 1.9], [6.75, -0.35, 2.1], [0.25, -0.35, 2.1], cloth);
      b.quad([0.25, -0.35, 2.1], [6.75, -0.35, 2.1], [6.75, -0.35, 2], [0.25, -0.35, 2], RED);
      for (const x of [0.4, 6.6]) balloons(b, x, 0.1, t, 1.1);
    }
    if (level >= 16) for (const [x, y] of [[0.05, -0.6], [7.2, -0.7], [0.12, 3.85], [7.75, 3.8]] as Flat[]) floodlight(b, x, y, 2.7);
    if (level >= 18) {
      for (const [y, tall, color] of [[1.4, 0.24, STEEL], [1.8, 0.4, GOLD], [2.2, 0.16, ORANGE]] as const) b.box(7.4, y, 0, 0.5, 0.4, tall, color, WHITE);
      lights(b, [0.3, -0.35, 2], [6.7, -0.35, 2], t, 0.03);
    }
    if (level >= 20) trophy(b, 7.45, 0.35, 1.25);
  },

  paddlingPool(b, t, level) {
    if (level >= 5) {
      b.floor(4.05, 2.75, 0.9, 1.15, sand, 0.02);
      for (const [x, y, w, d] of [[4, 2.7, 1, 0.08], [4, 3.87, 1, 0.08], [4, 2.7, 0.08, 1.2], [4.92, 2.7, 0.08, 1.2]] as const) b.box(x, y, 0, w, d, 0.12, stripes(RED, YELLOW, 0.2, w > d ? 0 : 1));
      b.cone(4.35, 3.2, 0.02, 0.17, 0.13, 0.2, 0xe2bd75);
      b.cone(4.35, 3.2, 0.22, 0.06, 0.01, 0.12, 0xeeca82, null);
      b.cone(4.68, 3.55, 0.02, 0.06, 0.09, 0.12, BLUE, 0xf0d28f);
    }
    if (level >= 6) {
      pinwheel(b, 4.3, level >= 10 ? 1.95 : 1.4, 0.75, t);
      pinwheel(b, 4.72, level >= 10 ? 2.25 : 1.75, 0.6, t, 1);
    }
    if (level >= 8) {
      const y = level >= 10 ? -0.65 : 0.3;
      topiary(b, 1.2, y, PINK, 2);
      topiary(b, 2.1, y, PINK, 2);
      ring(b, 2.6, 2.1, -0.1, 0.2, YELLOW, 0.07);
    }
    if (level >= 14) {
      // Petit toboggan éléphant : la trompe descend dans l'eau
      const color = 0x6f9fe0;
      b.gloss = 0.5;
      b.ball(4.45, 0.85, 0.42, 0.4, color, 0.95);
      b.ball(4.15, 0.95, 0.78, 0.29, color);
      b.ball(4.3, 1.24, 0.8, 0.2, blend(color, PINK, 0.35), 1.1, 0.4);
      b.ball(4.25, 0.62, 0.84, 0.2, blend(color, PINK, 0.35), 1.1, 0.4);
      b.ball(3.97, 1.13, 0.88, 0.035, 0x201830);
      for (const [x, y] of [[4.25, 0.65], [4.65, 0.65], [4.25, 1.1], [4.65, 1.1]] as Flat[]) b.cone(x, y, 0, 0.11, 0.12, 0.3, color);
      b.gloss = 0;
      slide(b, curve([[4.05, 0.97, 0.72], [3.75, 1.05, 0.5], [3.45, 1.15, 0.18], [3.15, 1.25, -0.04]], 5), 0.17, blend(color, 0xffffff, 0.35), t, 5);
    }
    if (level >= 16) {
      // Arc-en-ciel au-dessus du bassin
      [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE].forEach((color, i) => {
        const r = 1.75 - i * 0.1;
        const path = Array.from({ length: 25 }, (_, k): Vec => [2.35 + Math.cos((k / 24) * Math.PI) * r, -0.62, Math.sin((k / 24) * Math.PI) * r * 1.02]);
        lit(b, 0.12, () => path.slice(1).forEach((to, k) => b.line(path[k]!, to, color, 4.4)));
      });
      for (const x of [0.75, 3.95]) for (let i = 0; i < 4; i++) b.ball(x + (i - 1.5) * 0.18, -0.55 + (i % 2) * 0.12, 0.15, 0.19, 0xfdfdff);
    }
    if (level >= 18) {
      balloons(b, 0.25, 3.75, t, 1.2, 6);
      balloons(b, 4.75, 0.2, t, 1.4, 6);
      octopus(b, 0.8, 2.9, 0.62, PURPLE, t);
    }
    if (level >= 20) {
      // Le grand canard doré
      shiny(b, 1, () => {
        b.ball(2.35, 0.5, 0.12, 0.42, GOLD, 0.8, 1.2);
        b.ball(2.65, 0.55, 0.6, 0.27, GOLD);
        b.quad([1.95, 0.5, 0.2], [1.6, 0.4, 0.5], [1.6, 0.65, 0.48], [1.95, 0.6, 0.15], GOLD);
      });
      b.ball(2.95, 0.62, 0.56, 0.1, 0xff6a2b, 0.5, 1.3);
      b.ball(2.78, 0.79, 0.68, 0.04, 0x201830);
    }
  },

  jacuzzi(b, t, level) {
    if (level >= 5) {
      bamboo(b, 3.6, 0.4);
      bamboo(b, 3.65, 1);
      flowers(b, 3.55, 1.6, 0, 0.26, [PINK, WHITE, PURPLE], 1);
      hedge(b, 3.8, 1.9, 0.18, 1);
    }
    if (level >= 6) {
      lounger(b, 3.25, 2.25, TEAL);
      parasol(b, 3.45, 2, TEAL, 0.95);
    }
    if (level >= 8) {
      for (const [x, y] of [[0.3, 2.65], [2.7, 0.75]] as Flat[]) stoneLantern(b, x, y);
      for (let i = 0; i < 3; i++) b.cone(3.55, 2.95 - i * 0.01, i * 0.09, 0.09, 0.09, 0.08, [WHITE, TEAL, PINK][i]!);
    }
    if (level >= 12) {
      // Bassin aux carpes, ses pierres et son pont
      b.floor(2.95, 0.5, 0.95, 1.25, (x, y) => (Math.hypot((x - 3.42) * 1.1, y - 1.12) < 0.52 ? 0x2f8fae : null), 0.045);
      for (let i = 0; i < 12; i++) rock(b, 3.42 + Math.cos((i / 12) * TAU) * 0.46, 1.12 + Math.sin((i / 12) * TAU) * 0.52, 0.08, i);
      for (const [x, y, color] of [[3.3, 0.95, ORANGE], [3.55, 1.25, RED], [3.35, 1.4, WHITE]] as const) b.ball(x, y, 0.05, 0.055, color, 0.4, 2);
      for (let i = 0; i < 8; i++) b.box(3 + i * 0.11, 1, 0.08 + Math.sin((i / 7) * Math.PI) * 0.16, 0.095, 0.24, 0.04, RED);
    }
    if (level >= 16) {
      // Portique rouge à l'entrée du jardin
      for (const x of [1.45, 2.65]) b.cone(x, -1.55, 0, 0.09, 0.075, 1.75, RED);
      b.box(1.25, -1.62, 1.45, 1.6, 0.14, 0.12, RED);
      b.box(1.1, -1.66, 1.75, 1.9, 0.22, 0.13, DARK, RED);
      topiary(b, 1.9, -1.1, TEAL, 2);
      topiary(b, 0.25, 0.1, TEAL, 2);
    }
    if (level >= 18) {
      lights(b, [0.12, -1.85, 1.3], [0.12, 2.9, 1.3], t);
      lights(b, [3.88, -1.85, 1.3], [3.88, 2.9, 1.3], t);
      for (const [x, y] of [[0.35, -0.1], [3.7, -1.3], [1.6, 0.4]] as Flat[]) stoneLantern(b, x, y);
    }
    if (level >= 20) {
      fountain(b, 3.45, 0.05, 0.35, t, GOLD);
      statue(b, 0.35, -1.55, 0.85, GOLD);
    }
  },

  playStructure(b, t, level) {
    if (level >= 5) {
      pinwheel(b, 4.75, 1.1, 0.95, t);
      pinwheel(b, 4.75, 1.75, 0.75, t, 1);
      planter(b, 1.6, 4.68, 1.1, 0.26, [RED, YELLOW, BLUE]);
    }
    if (level >= 8) {
      // Palmier et ananas géants
      palm(b, 0.35, 0.3, 2.4, 0.2);
      b.cone(4.65, 4.05, 0, 0.17, 0.24, 0.2, 0xf2a72c);
      b.ball(4.65, 4.05, 0.4, 0.27, (x, y, z) => (Math.abs(Math.sin(Math.atan2(y - 4.05, x - 4.65) * 5 + z * 12)) < 0.2 ? 0xb06f1c : YELLOW), 1.25);
      for (let i = 0; i < 7; i++) b.triangle([4.65, 4.05, 0.68], [4.65 + Math.cos(i * 0.9) * 0.07, 4.05 + Math.sin(i * 0.9) * 0.07, 0.72], [4.65 + Math.cos(i * 0.9) * 0.27, 4.05 + Math.sin(i * 0.9) * 0.27, 1.05], GREEN);
    }
    if (level >= 14) {
      // Le tube en spirale de la nouvelle tour
      const path = curve([[3.5, 0.1, 1.72], [4, 0, 1.6], [4.35, 0.35, 1.35], [4.1, 0.75, 1.1], [3.75, 0.55, 0.88], [3.95, 0.15, 0.65], [4.35, 0.45, 0.42], [4.3, 1.1, 0.18], [4.2, 1.6, 0]], 6);
      posts(b, path, 14);
      slide(b, path, 0.2, RED, t, 6);
    }
    if (level >= 16) {
      // Un mât de bateau pirate et sa voile
      const [x, y] = [0.1, 1.75];
      b.cone(x, y, -0.1, 0.08, 0.05, 4.1, 0x8d5a33);
      b.line([x - 0.1, y - 0.75, 3.5], [x - 0.1, y + 0.75, 3.5], 0x8d5a33, 2.6);
      b.line([x - 0.1, y - 0.9, 2.2], [x - 0.1, y + 0.9, 2.2], 0x8d5a33, 2.6);
      for (let i = 0; i < 8; i++) {
        const row = (k: number) => ({ z: 3.5 - k * 0.1625, w: 0.72 + k * 0.018, out: Math.sin((k / 8) * Math.PI) * 0.22 });
        const [p, q] = [row(i), row(i + 1)];
        b.quad([x + p.out, y - p.w, p.z], [x + p.out, y + p.w, p.z], [x + q.out, y + q.w, q.z], [x + q.out, y - q.w, q.z], (_x, py) => (Math.floor((py + 9) / 0.24) % 2 ? RED : WHITE));
      }
      pennant(b, x, y, 4.05, DARK, t, 0.5);
    }
    if (level >= 18) octopus(b, -0.15, 3.75, 0.95, PURPLE, t);
    if (level >= 20) {
      lights(b, [0.1, 1.75, 3.9], [3.1, 0.1, 2.9], t, 0.4);
      lights(b, [0.1, 1.75, 3.9], [1.35, 3.1, 2.3], t, 0.3);
      trophy(b, 4.7, 3.2, 0.8);
    }
  },

  lazyRiver(b, t, level) {
    const big = level >= 10;
    if (level >= 5) {
      flamingo(b, big ? 1.2 : 1.35, big ? 5.25 : 4.4, -0.08, 0.9);
      foliage(b, 4.7, 3.15, 0.16, 0.24, 0x67b340, 3);
      flowers(b, 5.95, 2.3, 0, 0.24, [YELLOW, ORANGE], 6);
    }
    if (level >= 8) {
      for (const [x, y] of [[3.35, 3.95], [4.95, 3.9], [2.65, 5.75], [4.5, 5.75]] as Flat[]) torch(b, x, y, t, 0.75);
      duck(b, 6.9, big ? 1 : 2.2, 0.17);
    }
    if (big) {
      grove(b, 2.1, 3.7, 0.36, 1);
      grove(b, 1.4, 1.7, 0.34, 2);
      flowers(b, 1.9, 2.1, 0, 0.26, [PINK, WHITE, RED], 5);
      palm(b, 6, 1.75, 1.7, 0.9);
      hedge(b, 1.3, 0.02, 2.6, 0.16, 0.25);
    }
    if (level >= 12) {
      // Un deuxième pont, à l'ouest
      arched(b, -0.55, 1.6, 2.35, 0.5, PURPLE);
      rock(b, 5.25, 1.95, 0.3, 7);
    }
    if (level >= 14) {
      // La cascade devient une montagne
      const [x, y] = [2.85, 2.45];
      rock(b, x, y - 0.15, 0.85, 2);
      b.ball(x - 0.05, y - 0.25, 0.75, 0.6, (px, py, z) => (z > 1.05 ? 0x7fa650 : Math.sin(px * 9 + py * 7 + z * 13) > 0.2 ? 0xaaa59c : 0x86827f), 0.95);
      waterfall(b, x - 0.25, y + 0.42, 1.05, 0.55, t);
      palm(b, x + 0.35, y - 0.55, 2, 1.4);
    }
    if (level >= 16) {
      // Une grotte de rochers au-dessus de l'eau
      const [x, y] = [7.05, 4.35];
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI;
        for (const side of [-0.28, 0, 0.28]) b.ball(x + Math.cos(a) * 0.74, y + side, Math.sin(a) * 0.88, 0.24, blend(0x9d9a96, i % 2 ? 0xc9c2b4 : 0x6f6c74, 0.45));
      }
      foliage(b, x, y + 0.1, 1.12, 0.26, 0x4c9c37, 2);
      strawParasol(b, 7.6, 0.35);
    }
    if (level >= 18) {
      const posts: Flat[] = [[-0.85, 5.75], [2, 5.85], [5, 5.85], [7.85, 5.8]];
      for (const [x, y] of posts) lamp(b, x, y, 1.3);
      posts.slice(1).forEach(([x, y], i) => lights(b, [...posts[i]!, 1.35], [x, y, 1.35], t, 0.3));
      flamingo(b, 6, 5.3, -0.08, 0.95, YELLOW);
    }
    if (level >= 20) {
      dolphin(b, 4.1, 3.4, 1.35, 0.74);
      statue(b, 4.6, 2.35, 1, GOLD);
    }
  },

  wavePool(b, t, level) {
    const big = level >= 10;
    if (level >= 5) {
      strawParasol(b, 3.95, 5.15);
      lounger(b, 3.75, 5.3, 0xf0b429);
      flamingo(b, 1.6, 3.2, 0.02, 0.9);
      for (let i = 0; i < 3; i++) shiny(b, 0.6, () => b.plate(oval(5.35 + i * 0.27, 0.45, 0.11, 0.45), 5.8, 0.04, [RED, YELLOW, BLUE][i]!, WHITE));
    }
    if (level >= 6) {
      palm(b, 0.3, 5.6, 1.6, 0.9);
      flowers(b, 0.2, 4.4, 0, 0.24, [PINK, YELLOW, WHITE], 2);
    }
    if (level >= 8) {
      // Une vague sculptée au milieu du mur
      const n = 22;
      for (const [k, size] of [[0, 1], [1, 0.8], [2, 0.6]] as Flat[]) {
        const path = Array.from({ length: n }, (_, i): Vec => {
          const s = i / (n - 1);
          return [2.4 + k * 0.62 + s * 1.05 * size + Math.max(0, s - 0.6) * 0.6, 0.45, 0.95 + Math.sin(s * 2.7) * 0.95 * size];
        });
        shiny(b, 0.6, () => path.slice(1).forEach((to, i) => b.line(path[i]!, to, i > n - 7 ? WHITE : blend(BLUE, 0x7fe0f2, k * 0.35), 7 - (i / n) * 3)));
      }
    }
    if (big) {
      strawParasol(b, -0.45, 5.3);
      lounger(b, -0.7, 5.4, PURPLE);
      palm(b, -0.7, 4.5, 1.8, 0.2);
    }
    if (level >= 12) {
      // Phare
      const [x, y] = [-0.4, 0.5];
      b.cone(x, y, 0, 0.42, 0.42, 0.15, 0xb8ad9a);
      b.cone(x, y, 0.15, 0.33, 0.2, 2, stripes(RED, WHITE, 0.4, 2));
      b.cone(x, y, 2.15, 0.29, 0.29, 0.07, DARK);
      lit(b, 0.7 + 0.25 * Math.sin(t * TAU), () => b.cone(x, y, 2.22, 0.14, 0.14, 0.27, 0xfff0a8));
      b.cone(x, y, 2.49, 0.26, 0.02, 0.26, RED, null);
    }
    if (level >= 14) {
      // Épave : la proue sort de l'eau
      const [x, y] = [1.35, 1.95];
      for (let i = 0; i < 9; i++) {
        const s = i / 8;
        const half = 0.36 * (1 - s ** 2.4);
        const z = 0.28 + s * 0.55;
        const X = x + s * 1.1;
        b.quad([X, y - half, z], [X, y + half, z], [X + 0.14, y + half * 0.9, z + 0.06], [X + 0.14, y - half * 0.9, z + 0.06], i % 2 ? 0x8a5a33 : 0xa06b3e);
        b.quad([X, y + half, z + 0.1], [X + 0.15, y + half * 0.9, z + 0.17], [X + 0.15, y + half * 0.4, -0.1], [X, y + half * 0.5, -0.1], i % 2 ? 0x7a4c2a : 0x925f36);
      }
      b.line([x + 0.35, y, 0.3], [x + 0.25, y, 1.6], 0x7a4c2a, 3);
      b.line([x + 0.28, y - 0.4, 1.2], [x + 0.28, y + 0.4, 1.2], 0x7a4c2a, 2);
      b.quad([x + 0.3, y - 0.36, 1.2], [x + 0.3, y + 0.36, 1.2], [x + 0.42, y + 0.32, 0.65], [x + 0.42, y - 0.3, 0.75], stripes(WHITE, 0xd9c9a8, 0.16, 1));
      pennant(b, x + 0.25, y, 1.6, DARK, t, 0.35);
    }
    if (level >= 16) {
      beachBar(b, 0.4, 4.85, 1.1, TEAL);
      for (const [x, y] of [[-0.85, 3.6], [6.8, 3.6], [2.2, 5.85], [4.9, 5.85]] as Flat[]) torch(b, x, y, t);
    }
    if (level >= 18) {
      // Les bras d'une pieuvre sortent de la mer
      for (const [k, [x, y]] of ([[4.4, 2.2], [5, 1.7], [5.2, 2.5]] as Flat[]).entries()) {
        for (let i = 0; i < 16; i++) {
          const s = i / 15;
          const sway = Math.sin(t * TAU + k * 2) * 0.06 * s;
          b.ball(x + Math.sin(s * 3.6 + k) * 0.25 * s + sway, y, -0.1 + s * 1.15 - Math.max(0, s - 0.8) * 0.9, 0.17 - s * 0.11, i % 3 === 2 ? 0xc79bea : PURPLE);
        }
      }
      lights(b, [0.4, 0.5, 1.55], [6.6, 0.5, 1.55], t, 0.1);
    }
    if (level >= 20) {
      shiny(b, 1, () => {
        // Coquillage doré sur le mur
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * (0.12 + (i / 8) * 0.76);
          b.line([5.6, 0.5, 0.95], [5.6 + Math.cos(a) * 0.75, 0.5, 0.95 + Math.sin(a) * 0.85], i % 2 ? 0xffd76a : GOLD, 6.5);
        }
      });
      b.ball(5.6, 0.68, 1.12, 0.13, 0xfdf6ff);
      dolphin(b, 3.2, 2.7, 0.1, 0.94);
    }
  },

  deckchairs(b, t, level) {
    if (level >= 5) {
      for (let i = 0; i < 3; i++) shiny(b, 0.6, () => b.plate(oval(3.05 + i * 0.27, 0.45, 0.11, 0.45), 0.12, 0.04, [RED, YELLOW, BLUE][i]!, WHITE));
      b.box(3.35, 2.15, 0, 0.32, 0.2, 0.2, BLUE, WHITE);
    }
    if (level >= 6) {
      flowers(b, 4.3, 2.6, 0, 0.26, [PINK, YELLOW], 1);
      palm(b, 5.6, 0.5, 1.7, 0.1);
    }
    if (level >= 8) for (const [x, y] of [[0.15, 2.85], [3.85, 0.2], [2.95, 2.4]] as Flat[]) torch(b, x, y, t);
    if (level >= 10) {
      parasol(b, 4.62, 0.45, TEAL);
      parasol(b, 4.62, 1.75, PURPLE);
      towel(b, 4.2, 2.65, ORANGE, true);
    }
    if (level >= 12) beachBar(b, 5.12, 1.55, 0.8, ORANGE);
    if (level >= 14) {
      // Hamac entre deux pieux
      for (const [x, lean] of [[3.32, -0.12], [4.52, 0.12]] as Flat[]) {
        b.line([x, 2.78, 0], [x + lean, 2.78, 0.95], 0x8d5a33, 3.4);
        b.ball(x + lean, 2.78, 0.97, 0.06, GOLD);
      }
      for (let i = 0; i < 12; i++) {
        const z = (s: number) => 0.62 - Math.sin(s * Math.PI) * 0.34;
        const [s, S] = [i / 12, (i + 1) / 12];
        const x = (q: number) => 3.32 + q * 1.2;
        const half = (q: number) => 0.19 * Math.sin(q * Math.PI) ** 0.5;
        b.quad([x(s), 2.78 - half(s), z(s)], [x(S), 2.78 - half(S), z(S)], [x(S), 2.78 + half(S), z(S)], [x(s), 2.78 + half(s), z(s)], i % 2 ? RED : WHITE);
      }
    }
    if (level >= 16) {
      // Un vrai château de sable
      const [x, y] = [3.5, 1.45];
      b.box(x - 0.36, y - 0.36, 0, 0.72, 0.72, 0.3, 0xe2bd75, 0xeeca82);
      for (const [dx, dy, h] of [[-0.36, -0.36, 0.62], [0.36, -0.36, 0.55], [-0.36, 0.36, 0.5], [0.36, 0.36, 0.45], [0, 0, 0.95]] as const) {
        b.cone(x + dx, y + dy, 0, 0.17, 0.14, h, (_x, _y, z) => (z % 0.16 < 0.02 ? 0xc99c55 : 0xeac57c));
        b.cone(x + dx, y + dy, h, 0.17, 0.01, 0.24, 0xd9a95c, null);
        pennant(b, x + dx, y + dy, h + 0.42, dx ? YELLOW : RED, t, 0.2);
      }
      b.box(x - 0.09, y + 0.355, 0, 0.18, 0.02, 0.2, 0x7a5530);
    }
    if (level >= 18) {
      const row: Flat[] = [[0.1, 2.9], [2, 2.95], [4, 2.95], [5.9, 2.9]];
      for (const [x, y] of row) lamp(b, x, y, 1.2);
      row.slice(1).forEach(([x, y], i) => lights(b, [...row[i]!, 1.25], [x, y, 1.25], t));
    }
    if (level >= 20) {
      statue(b, 5.5, 2.65, 0.9, GOLD);
      shiny(b, 1, () => {
        for (const [x, y] of [[0.8, 1.75], [2.4, 1.75], [4.62, 0.45], [4.62, 1.75]] as Flat[]) b.ball(x, y, 1.2, 0.1, GOLD);
      });
    }
  },

  snackBar(b, t, level) {
    if (level >= 5) {
      b.cone(0.25, 2.1, 0, 0.13, 0.19, 0.5, stripes(RED, WHITE, 0.08), 0xffd76a);
      b.line([0.28, 2.1, 0.5], [0.36, 2.1, 0.75], BLUE, 1.6);
      flowers(b, 2.8, 0.4, 0, 0.18, [RED, YELLOW], 1);
    }
    if (level < 6) return;
    // L'agrandissement sur la pelouse
    b.floor(3, 0, 1, 3, paving(0xf8d3a6, 0xd49f66));
    b.box(2.6, 0.5, 0, 1.25, 1.2, 0.88, (x, y, z) => ((y > 1.69 ? x : y) % 0.13 < 0.018 && z > 0.08 && z < 0.46 ? 0x127b7e : z < 0.08 ? 0x8d4a22 : z < 0.46 ? TEAL : z < 0.51 ? WHITE : 0xffeebf), 0xf6cfa0);
    pane(b, 2.85, 1.71, 0.5, 0.75, 0.28);
    const cloth = stripes(TEAL, WHITE, 0.17);
    b.quad([2.55, 1.7, 1], [3.92, 1.7, 1], [3.92, 2.15, 0.8], [2.55, 2.15, 0.8], cloth);
    b.quad([2.55, 2.15, 0.8], [3.92, 2.15, 0.8], [3.92, 2.15, 0.7], [2.55, 2.15, 0.7], cloth);
    b.box(2.52, 0.42, 0.88, 1.4, 1.35, 0.11, TEAL, 0xf4e3c4);
    if (level >= 8) {
      parasol(b, 3.4, 2.55, YELLOW);
      table(b, 3.4, 2.55, TEAL);
      planter(b, 1.3, 2.72, 0.6, 0.22, [RED, YELLOW]);
    }
    if (level >= 10) {
      // Hot-dog géant
      b.gloss = 0.4;
      b.ball(3.2, 1.05, 1.18, 0.21, 0xe5a24c, 0.8, 2.1);
      b.ball(3.2, 1.13, 1.32, 0.12, 0xc8452c, 0.9, 4);
      b.gloss = 0;
      for (let i = 0; i < 9; i++) b.line([2.8 + i * 0.09, 1.12 + (i % 2) * 0.07, 1.44], [2.89 + i * 0.09, 1.12 + ((i + 1) % 2) * 0.07, 1.44], YELLOW, 1.8);
    }
    if (level >= 12) {
      // Enseigne au bord du toit
      b.box(0.55, 1.78, 1.2, 1.9, 0.08, 0.34, (x, _y, z) => {
        const [u, v] = [(x - 0.55) / 1.9, (z - 1.2) / 0.34];
        if (u < 0.03 || u > 0.97 || v < 0.12 || v > 0.88) return YELLOW;
        return LETTERS[Math.min(4, Math.floor((0.88 - v) / 0.152))]?.[Math.floor((u - 0.09) * 29.3)] === "#" ? WHITE : RED;
      }, YELLOW);
    }
    if (level >= 14) {
      // Terrasse sur l'annexe
      const rail = (from: Flat, to: Flat) => {
        for (let k = 0; k <= 5; k++) b.line([from[0] + ((to[0] - from[0]) * k) / 5, from[1] + ((to[1] - from[1]) * k) / 5, 0.98], [from[0] + ((to[0] - from[0]) * k) / 5, from[1] + ((to[1] - from[1]) * k) / 5, 1.24], WHITE, 1.3);
        b.line([...from, 1.25], [...to, 1.25], WHITE, 1.6);
      };
      rail([3.88, 0.47], [3.88, 1.72]);
      rail([3.88, 1.72], [2.75, 1.72]);
      b.line([3.7, 0.65, 0.95], [3.7, 0.65, 1.9], WHITE, 1.6);
      b.cone(3.7, 0.65, 1.75, 0.45, 0.03, 0.22, stripes(PINK, WHITE, 0.16), null);
    }
    if (level >= 16) {
      // Ampoules sur les bords des deux toits
      lights(b, [0.3, 1.87, 1.16], [2.7, 1.87, 1.16], t, 0.02);
      lights(b, [2.72, 0.35, 1.2], [2.72, 1.8, 1.2], t, 0.02);
      lights(b, [2.55, 1.8, 0.95], [3.92, 1.8, 0.95], t, 0.02);
      balloons(b, 0.25, 0.3, t, 1.6, 7);
    }
    if (level >= 18) {
      // Flèche lumineuse vers le comptoir
      b.line([0.12, 1.5, 0], [0.12, 1.5, 2.2], DARK, 2.6);
      const arrow: Flat[] = [[0, 2.9], [0.3, 2.9], [0.3, 2.45], [0.48, 2.45], [0.15, 2.05], [-0.18, 2.45], [0, 2.45]];
      lit(b, 0.35, () => b.plate(arrow, 1.5, 0.09, RED, YELLOW));
      lit(b, 0.9, () => {
        for (let i = 0; i < 4; i++) b.ball(0.15, 1.62, 2.8 - i * 0.17, 0.045, 0xfff0a8);
      });
    }
    if (level >= 20) {
      star(b, 0.62, 1.8, 1.85, 0.26);
      star(b, 2.4, 1.8, 1.85, 0.26);
      statue(b, 3.7, 2.8, 0.55, GOLD);
    }
  },

  toilets(b, t, level) {
    const roof = level >= 20 ? GOLD : 0x2f86c9;
    if (level >= 5) {
      topiary(b, 0.25, 1.9, WHITE, 2);
      foliage(b, 2.88, 0.25, 0.15, 0.2, 0x5fae3f, 2);
      b.floor(0.9, 2.62, 1.2, 0.3, (x, y) => (x % 0.1 < 0.02 || y % 0.1 < 0.02 ? 0x8fb8cc : BLUE), 0.02);
    }
    if (level < 6) return;
    // Une aile de plus sur la pelouse
    b.floor(3, 0, 1, 3, paving(0xdfe8ec, 0xa8bac6));
    const x0 = 2.72;
    b.box(x0, 0.7, 0, 1.12, 1.35, 0.85, (x, y, z) => (z > 0.36 ? 0xfbf5e6 : (y > 2.04 ? x : y) % 0.12 < 0.018 || z % 0.12 < 0.018 ? 0xe8f6fb : TEAL));
    if (level < 12) b.roof(x0 - 0.05, 0.55, 0.85, 1.28, 1.65, 0.42, shingles(roof), cladding(0xfbf5e6, 1, 0.13));
    door(b, x0 + 0.35, 2.06, TEAL);
    if (level >= 8) {
      // Fontaine à boire et haie
      hedge(b, 3.8, 2.2, 0.16, 0.7);
      b.cone(3.35, 2.65, 0, 0.09, 0.07, 0.36, STEEL);
      b.cone(3.35, 2.65, 0.36, 0.09, 0.17, 0.08, WHITE, 0x7fdcee);
      topiary(b, 2.45, 2.72, WHITE, 2);
    }
    if (level >= 10) {
      // Colonnade devant l'entrée
      for (const x of [0.32, 1.12, 1.88, 2.66]) {
        b.cone(x, 2.62, 0, 0.1, 0.09, 0.09, WHITE);
        b.cone(x, 2.62, 0.09, 0.07, 0.06, 1.02, 0xf6f8fa);
        b.cone(x, 2.62, 1.08, 0.07, 0.11, 0.08, WHITE);
      }
      b.box(0.18, 2.3, 1.15, 2.64, 0.46, 0.13, WHITE);
      b.triangle([0.18, 2.76, 1.28], [2.82, 2.76, 1.28], [1.5, 2.76, 1.72], (x, _y, z) => (Math.hypot(x - 1.5, z - 1.44) < 0.1 ? GOLD : 0xeef3f7));
      b.quad([0.1, 2.8, 1.27], [1.5, 2.8, 1.76], [1.5, 2.25, 1.76], [0.1, 2.25, 1.27], blend(roof, 0xffffff, 0.12));
      b.quad([2.9, 2.8, 1.27], [1.5, 2.8, 1.76], [1.5, 2.25, 1.76], [2.9, 2.25, 1.27], blend(roof, 0x201840, 0.12));
    }
    if (level >= 12) {
      // L'aile prend un étage
      b.box(x0, 0.7, 0.85, 1.12, 1.35, 0.75, (_x, _y, z) => (z < 0.93 ? WHITE : 0xfbf5e6));
      pane(b, x0 + 0.18, 2.06, 1.1, 0.32, 0.34);
      pane(b, x0 + 0.62, 2.06, 1.1, 0.32, 0.34);
      b.roof(x0 - 0.05, 0.55, 1.6, 1.28, 1.65, 0.42, shingles(roof), cladding(0xfbf5e6, 1, 0.13));
    }
    if (level >= 14) dome(b, 1.5, 1.35, 1.75, 0.5, roof);
    if (level >= 16) {
      fountain(b, 1.5, 2.72, 0.24, t, WHITE, 1);
      for (const x of [0.5, 2.5]) dome(b, x, 1.35, 1.3, 0.24, roof);
    }
    if (level >= 18) {
      for (const x of [0.12, 2.98]) lamp(b, x, 2.85, 1.15);
      lights(b, [0.2, 2.78, 1.16], [2.8, 2.78, 1.16], t, 0.05);
    }
    if (level >= 20) {
      statue(b, 3.7, 0.3, 1, GOLD);
      shiny(b, 1, () => b.box(0.18, 2.31, 1.14, 2.66, 0.47, 0.05, GOLD));
    }
  },

  changingRooms(b, t, level) {
    if (level >= 5) {
      flowers(b, 1.9, 2.8, 0, 0.16, [PINK, WHITE], 1);
      towel(b, 4.45, 2.4, YELLOW);
      topiary(b, 4.8, 0.35, TEAL);
      if (level < 6) topiary(b, -0.3, 1.6, TEAL);
    }
    if (level >= 8) {
      // Casiers colorés et parasol sur la terrasse
      b.box(-0.92, 2.35, 0, 0.3, 0.6, 0.62, (_x, y, z) => (y % 0.2 < 0.02 || z % 0.2 < 0.02 ? DARK : PARTY[(Math.floor(y / 0.2) + Math.floor(z / 0.2) * 2) % 8]!));
      parasol(b, 3.8, 2.6, PINK);
      planter(b, 1.9, 2.72, 0.32, 0.22, [ORANGE, YELLOW]);
    }
    const cabins = level >= 14 ? 5 : level >= 10 ? 3 : 0;
    if (cabins) {
      // L'étage : un balcon sur poteaux et de nouvelles cabines
      const [x0, x1] = cabins === 5 ? [-0.9, 5] : [0.55, 4.45];
      for (let x = x0 + 0.05; x < x1; x += (x1 - x0 - 0.1) / 6) b.line([x, 2.1, 0], [x, 2.1, 1.55], WHITE, 2);
      b.box(x0, 0.4, 1.5, x1 - x0, 1.75, 0.09, WHITE, planks(0xd9a468, 0.12));
      for (let i = 0; i < cabins; i++) {
        const color = [PURPLE, ORANGE, TEAL, PINK, BLUE][i]!;
        const x = x0 + 0.2 + i * ((x1 - x0 - 0.4) / cabins) + 0.1;
        b.box(x, 0.6, 1.59, 0.84, 0.95, 0.78, (px, py) => (Math.floor((py > 1.54 ? px - x : py) / 0.1075) % 2 ? WHITE : color));
        b.triangle([x, 1.55, 2.37], [x + 0.84, 1.55, 2.37], [x + 0.42, 1.55, 2.76], color);
        for (const side of [0, 1]) {
          const px = side ? x + 0.91 : x - 0.07;
          b.quad([px, 1.63, 2.31], [x + 0.42, 1.63, 2.82], [x + 0.42, 0.5, 2.82], [px, 0.5, 2.31], level >= 20 ? GOLD : blend(color, side ? 0x201840 : 0xffffff, 0.15));
        }
        b.quad([x + 0.24, 1.56, 1.59], [x + 0.6, 1.56, 1.59], [x + 0.6, 1.56, 2.22], [x + 0.24, 1.56, 2.22], blend(color, 0x1c1840, 0.25), false);
        b.ball(x + 0.53, 1.57, 1.9, 0.03, YELLOW);
      }
      for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 14) b.line([x, 2.13, 1.59], [x, 2.13, 1.86], WHITE, 1.2);
      b.line([x0, 2.13, 1.87], [x1, 2.13, 1.87], RED, 2);
      // L'escalier
      for (let i = 0; i < 8; i++) b.box(level >= 14 ? 4.62 : 4.5, 2.9 - i * 0.1, i * 0.19, 0.34, 0.12, 0.06, 0xd9a468);
    }
    if (level >= 12) {
      for (const x of [0.15, 1.7, 3.3]) lifebuoyOnWall(b, x + 0.3);
      strawParasol(b, 0.35, 2.75);
      palm(b, -0.65, 0.3, 2.3, 0.5);
    }
    if (level >= 16) clockTower(b, 2.05, -0.02, 3.1, 0xfbf5e6, level >= 20 ? GOLD : RED);
    if (level >= 18) {
      lights(b, [-0.9, 2.16, 1.5], [5, 2.16, 1.5], t, 0.05);
      for (const x of [-0.4, 4.4]) lamp(b, x, 2.88, 1.1);
    }
    if (level >= 20) statue(b, 2.95, 2.75, 0.75, GOLD);
  },
};

/** « SNACK », en points. */
const LETTERS = ["### #   #  ##   ### #  #", "#   ##  # #  # #    # # ", "### # # # #### #    ##  ", "  # #  ## #  # #    # # ", "### #   # #  #  ### #  #"];
const lift = ([x, y, z]: Vec, by: number): Vec => [x, y, z + by];
function lifebuoyOnWall(b: Baker, x: number): void {
  ring(b, x, 2.16, 1.73, 0.1, RED, 0.03, true);
}
/** Anneau autour d'une piste qui va vers la droite. */
function sideHoop(b: Baker, [x, y, z]: Vec, r: number, color: number): void {
  const n = 26;
  const point = (i: number): Vec => [x, y + Math.cos((i / n) * TAU) * r, z + Math.sin((i / n) * TAU) * r];
  lit(b, 0.25, () => {
    for (let i = 0; i < n; i++) b.line(point(i), point(i + 1), Math.floor(i / 2) % 2 ? color : WHITE, 4.2);
  });
}
function bamboo(b: Baker, x: number, y: number): void {
  for (let i = 0; i < 7; i++) {
    const [px, py, h] = [x + Math.cos(i * 2.4) * 0.17, y + Math.sin(i * 2.4) * 0.17, 0.95 + (i % 3) * 0.2];
    b.line([px, py, 0], [px + 0.04, py, h], i % 2 ? 0x7fae3a : 0x9cc452, 1.7);
    for (let k = 0; k < 3; k++) b.triangle([px, py, h - k * 0.2], [px + Math.cos(i + k * 2) * 0.24, py + Math.sin(i + k * 2) * 0.24, h - k * 0.2 + 0.05], [px + 0.03, py + 0.03, h - k * 0.2 - 0.09], 0x5fa83c);
  }
}
function stoneLantern(b: Baker, x: number, y: number): void {
  b.cone(x, y, 0, 0.12, 0.06, 0.22, 0xb0aca4);
  b.box(x - 0.1, y - 0.1, 0.22, 0.2, 0.2, 0.05, 0xb0aca4);
  lit(b, 0.8, () => b.box(x - 0.07, y - 0.07, 0.27, 0.14, 0.14, 0.13, 0xffd98a));
  b.cone(x, y, 0.4, 0.2, 0.02, 0.14, 0x8f8b86, null);
}
/** Nappe d'eau qui glisse sans à-coups le long d'un rocher. */
function waterfall(b: Baker, x: number, y: number, h: number, w: number, t: number): void {
  b.glow = 0.22;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const z = (s: number) => h * (1 - s ** 1.7);
    const deep = (s: number) => y + s * 0.3;
    const [s, S] = [i / n, (i + 1) / n];
    b.quad([x, deep(s), z(s)], [x + w, deep(s), z(s)], [x + w, deep(S), z(S)], [x, deep(S), z(S)], (px, _py, pz) => {
      const strand = Math.sin(px * 31) + Math.sin(px * 57 + 1);
      const flow = Math.sin((pz * 9 + strand * 0.9) + t * TAU);
      return flow > 0.55 ? 0xffffff : strand > 0.2 ? 0xc4f2fa : 0x8fdff0;
    }, false);
  }
  for (let i = 0; i < 7; i++) b.ball(x + (i / 6) * w, y + 0.33, 0.02, 0.09, 0xf4ffff, 0.6);
  b.glow = 0;
}
/** Pont en bois arrondi, le long de x. */
function arched(b: Baker, x: number, X: number, y: number, h: number, color: number): void {
  const arch = (s: number): Vec => [x + s * (X - x), y, 0.05 + Math.sin(s * Math.PI) * h];
  for (let i = 0; i < 16; i++) {
    const [p, q, n] = [arch(i / 16), arch((i + 0.86) / 16), arch((i + 1) / 16)];
    b.quad([p[0], y, p[2]], [q[0], y, q[2]], [q[0], y + 0.55, q[2]], [p[0], y + 0.55, p[2]], i % 2 ? WOOD : 0xd9a468);
    for (const side of [y, y + 0.55]) {
      b.line([p[0], side, p[2] + 0.32], [n[0], side, n[2] + 0.32], color, 1.7);
      if (i % 3 === 0) b.line([p[0], side, p[2]], [p[0], side, p[2] + 0.34], color, 1.7);
    }
  }
}
