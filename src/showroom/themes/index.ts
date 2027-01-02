import { Baker, contains, type Flat, type Paint } from "../../game/art/baker.ts";
import { lawn } from "../../game/art/furniture.ts";
import { alsace } from "./alsace.ts";
import { japan } from "./japan.ts";
import { newYork } from "./newYork.ts";
import { paris } from "./paris.ts";

/** Un thème graphique proposé pour le parc. Le jeu n'en utilise aucun : ils ne vivent que dans le showroom. */
export type Theme = { id: string; name: string; text: string; changes: Record<string, string>; path: Paint; grass: number; /** Les bassins creusés dans le sol. */ pools: readonly (readonly Flat[])[]; draw: (b: Baker, t: number) => void };
export const THEMES: readonly Theme[] = [japan, paris, newYork, alsace];

/** Le même bout de parc pour tous : 14 cases sur 12, avec ses allées aux mêmes endroits. */
const [W, D, H] = [14, 12, 6.4];
const PATHS = [[6.2, 3.1, 2, 9], [8.2, 3.1, 5, 1.5], [8.2, 6.7, 4.6, 1.7]] as const;
export const onPath = (x: number, y: number): boolean => PATHS.some(([px, py, w, d]) => x >= px && x <= px + w && y >= py && y <= py + d);

export function bakeTheme({ draw, path, grass, pools }: Theme): ReturnType<Baker["finish"]> {
  const b = new Baker(W, D, H);
  const green = lawn(grass);
  const at = (paint: Paint, x: number, y: number) => (typeof paint === "number" ? paint : paint(x, y, 0));
  b.box(0, 0, -0.34, W, D, 0.33, (x, y, z) => (z > -0.09 ? 0x5a9a3c : Math.sin(x * 5 + y * 5) * 0.03 + z > -0.2 ? 0x9a6b42 : 0x7d5335), (x, y) => (pools.some((pool) => contains(pool, x, y)) ? null : at(onPath(x, y) ? path : green, x, y)));
  draw(b, 0.25);
  return b.finish();
}
