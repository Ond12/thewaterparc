import type { Baker, Flat } from "./baker.ts";

/** Niveaux où un emplacement gagne une décoration. */
export const TIER_LEVELS = [1, 3, 6, 10, 20] as const;
export const tierOf = (level: number): number => TIER_LEVELS.filter((from) => level >= from).length;

const COLORS = [0xe2433b, 0xffc929, 0x2f7fd6, 0x4fae3f, 0xf0569c];
const GOLD = 0xf2b52c;
const WHITE = 0xf7f3e8;

/** Deux drapeaux, puis quatre, puis des fanions, des mâts dorés, et enfin des lampions qui clignotent. */
export function drawDecorations(b: Baker, w: number, d: number, tier: number, t: number): void {
  if (tier === 0) return;
  const edge = 0.1;
  const corners: Flat[] = [[edge, d - edge], [w - edge, d - edge], [w - edge, edge], [edge, edge]];
  const golden = tier >= 4;
  const top = golden ? 1.55 : 1.3;
  corners.slice(0, tier === 1 ? 2 : 4).forEach(([x, y], i) => {
    b.line([x, y, 0], [x, y, top], golden ? GOLD : WHITE, golden ? 3 : 2);
    if (golden) {
      b.cone(x, y, 0, 0.13, 0.1, 0.16, GOLD);
      b.ball(x, y, top + 0.05, 0.09, GOLD);
    }
    const wave = Math.sin(t * 2 * Math.PI + i) * 0.05;
    b.quad([x, y, top], [x + 0.42, y - wave, top - 0.05], [x + 0.42, y - wave, top - 0.24], [x, y, top - 0.3], COLORS[i]!, false);
  });
  if (tier < 3) return;
  corners.forEach((from, side) => {
    const to = corners[(side + 1) % 4]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.round(length * 3);
    const at = (s: number, drop = 0): [number, number, number] => [
      from[0] + (to[0] - from[0]) * s,
      from[1] + (to[1] - from[1]) * s,
      top - 0.32 - Math.sin(s * Math.PI) * 0.28 - drop,
    ];
    for (let i = 0; i < count; i++) {
      const [s, S] = [i / count, (i + 1) / count];
      b.line(at(s), at(S), WHITE);
      if (tier >= 5) {
        const lit = (i + Math.round(t * 4)) % 2 === 0;
        b.ball(...at((s + S) / 2, 0.05), 0.055, lit ? 0xffef9a : 0xe08a1c);
      } else b.triangle(at(s), at(S), at((s + S) / 2, 0.17), COLORS[i % COLORS.length]!, false);
    }
  });
}

/** Le dirigeable de la publicité, posé à l'origine et face à la droite. */
export function drawBlimp(b: Baker): void {
  const z = 1.1;
  b.ball(2, 1, z, 0.75, (x) => (Math.floor(x * 1.9 + 0.2) % 2 ? 0xffc929 : 0xe2433b), 0.85, 2.3);
  b.box(1.6, 0.8, z - 0.95, 0.9, 0.4, 0.3, 0x2f7fd6, WHITE);
  for (const x of [1.75, 2.35]) b.line([x, 1, z - 0.65], [x, 1, z - 0.4], WHITE);
  b.quad([0.2, 1, z], [0.9, 1, z], [0.7, 1, z + 0.75], [0.1, 1, z + 0.8], 0x2f7fd6);
  b.quad([0.2, 1, z], [0.9, 1, z], [0.7, 1.8, z], [0.1, 1.85, z], 0x2f7fd6);
}
