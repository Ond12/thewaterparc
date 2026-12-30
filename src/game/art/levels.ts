import { GROWTH, LOTS } from "../layout.ts";
import type { ModelId } from "../../core/catalog.ts";
import { pennant } from "./attractions.ts";
import { type Baker, type Flat, type Vec } from "./baker.ts";
import { BLUE, flowers, GOLD, GREEN, PINK, RED, WHITE, YELLOW } from "./furniture.ts";

const COLORS = [RED, YELLOW, BLUE, GREEN, PINK];

/** Pas de drapeaux ici, demande d'Arthur. */
export const BARE: readonly ModelId[] = ["largePool", "deckchairs"];
/** Deux drapeaux, puis des fleurs aux quatre coins, puis des bornes dorées. Peu de choses bougent : le bâtiment passe avant. */
export function drawDecorations(b: Baker, model: ModelId, level: number, t: number): void {
  if (level < 1) return;
  const { w, d } = LOTS[model];
  const golden = level >= 10;
  // À partir du niveau 10, les bornes entourent aussi la pelouse.
  const { left, right, back } = golden ? GROWTH[model] : { left: 0, right: 0, back: 0 };
  const edge = 0.1;
  const [x0, x1, y0, y1] = [edge - left, w + right - edge, edge - back, d - edge];
  const corners: Flat[] = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  const flags = !BARE.includes(model);
  corners.slice(0, level < 3 ? 2 : 4).forEach(([x, y], i) => {
    const flag = flags && i < 2;
    // Un mât pour chaque drapeau, sinon une simple borne
    const top = flag ? 1.3 : golden ? 0.42 : 0;
    if (top) {
      b.gloss = golden ? 0.9 : 0.3;
      b.cone(x, y, 0, golden ? 0.13 : 0.09, golden ? 0.1 : 0.07, 0.07, 0xcfc8ba);
      b.line([x, y, 0], [x, y, top], golden ? GOLD : WHITE, golden ? 2.6 : 1.8);
      b.ball(x, y, top + 0.05, golden ? 0.085 : 0.05, golden ? GOLD : YELLOW);
      b.gloss = 0;
    }
    if (flag) pennant(b, x, y, top - 0.02, COLORS[i]!, (t + i / 4) % 1, 0.45);
    if (!golden && (level >= 3 || !flags)) flowers(b, x, y, 0, flags ? 0.13 : 0.18, [COLORS[i]!, WHITE], i);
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
