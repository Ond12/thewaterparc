import { GROWTH, LOTS } from "../layout.ts";
import type { ModelId } from "../../core/catalog.ts";
import { pennant } from "./attractions.ts";
import { blend, type Baker, type Flat, type Vec } from "./baker.ts";
import { BLUE, flowers, GOLD, GREEN, PINK, RED, WHITE, YELLOW } from "./furniture.ts";

const COLORS = [RED, YELLOW, BLUE, GREEN, PINK];

/** Deux drapeaux, puis quatre avec des fleurs, puis des fanions, des mâts dorés, et enfin des lampions qui clignotent. */
export function drawDecorations(b: Baker, model: ModelId, level: number, t: number): void {
  if (level < 1) return;
  const { w, d } = LOTS[model];
  const golden = level >= 10;
  // À partir du niveau 10, les mâts entourent aussi la pelouse.
  const { left, right, back } = golden ? GROWTH[model] : { left: 0, right: 0, back: 0 };
  const edge = 0.1;
  const [x0, x1, y0, y1] = [edge - left, w + right - edge, edge - back, d - edge];
  const corners: Flat[] = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  const top = golden ? 1.55 : 1.3;
  corners.slice(0, level < 3 ? 2 : 4).forEach(([x, y], i) => {
    b.gloss = golden ? 0.9 : 0.3;
    if (golden) {
      b.cone(x, y, 0, 0.15, 0.13, 0.07, 0xcfc8ba);
      b.cone(x, y, 0.07, 0.1, 0.06, 0.16, GOLD);
    } else b.cone(x, y, 0, 0.09, 0.07, 0.06, 0xcfc8ba);
    b.line([x, y, 0], [x, y, top], golden ? GOLD : WHITE, golden ? 2.6 : 1.8);
    b.ball(x, y, top + 0.05, golden ? 0.085 : 0.05, golden ? GOLD : YELLOW);
    b.gloss = 0;
    pennant(b, x, y, top - 0.02, COLORS[i]!, (t + i / 4) % 1, 0.45);
    if (level >= 3 && !golden) flowers(b, x, y, 0, 0.13, [COLORS[i]!, WHITE], i);
  });
  if (level < 6) return;
  corners.forEach((from, side) => {
    const to = corners[(side + 1) % 4]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.round(length * 3);
    const at = (s: number, drop = 0): Vec => [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s, top - 0.32 - Math.sin(s * Math.PI) * 0.28 - drop];
    for (let i = 0; i < count; i++) {
      const [s, S] = [i / count, (i + 1) / count];
      b.line(at(s), at(S), 0xe8e0cc, 0.7);
      if (level >= 20) {
        const lit = (i + Math.round(t * 4)) % 2 === 0;
        b.glow = lit ? 0.9 : 0.2;
        b.ball(...at((s + S) / 2, 0.06), 0.06, lit ? 0xfff0a0 : 0xd98022);
        b.glow = 0;
      } else {
        const color = COLORS[i % COLORS.length]!;
        b.triangle(at(s + 0.1 / count), at(S - 0.1 / count), at((s + S) / 2, 0.17), blend(color, 0xffffff, 0.08), false);
      }
    }
  });
}

/** Le dirigeable de la publicité, posé à l'origine et face à la droite. */
export function drawBlimp(b: Baker): void {
  const z = 1.1;
  b.gloss = 0.6;
  b.ball(2, 1, z, 0.75, (x, y, pz) => (x > 3.5 ? WHITE : Math.floor((Math.atan2(pz - z, y - 1) / Math.PI + 1) * 6) % 2 ? YELLOW : RED), 0.85, 2.3);
  b.gloss = 0;
  b.box(1.5, 0.8, z - 0.98, 1.05, 0.42, 0.3, (x, _y, pz) => (pz > z - 0.86 && pz < z - 0.74 && x % 0.2 < 0.13 ? 0xbfeefa : BLUE), WHITE);
  for (const x of [1.65, 2.4]) b.line([x, 1, z - 0.7], [x, 1, z - 0.4], WHITE, 1);
  for (const fin of [[[0.2, 1, z], [0.9, 1, z], [0.7, 1, z + 0.75], [0.1, 1, z + 0.8]], [[0.2, 1, z], [0.9, 1, z], [0.7, 1.8, z], [0.1, 1.85, z]]] as [Vec, Vec, Vec, Vec][]) b.quad(...fin, BLUE);
}
