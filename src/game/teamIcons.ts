import type { StatId } from "../core/training.ts";
import { drawPixels } from "./pixelIcons.ts";

/** Ce que chaque chef d'équipe apprend. Dessinées pixel par pixel, 9 sur 9. Le contour foncé est ajouté autour. */
export const STAT_ICONS: Record<StatId, readonly string[]> = {
  // Un œil
  vigilance: [".........", "..wwwww..", ".wwbbbww.", "wwbbkbbww", "wwbkkkbwg", "wwbbkbbwg", ".wwbbbwg.", "..wgggg..", "........."],
  // Un sourire
  welcome: ["..YYyyy..", ".Yyyyyyy.", "YykyyykyO", "yykyyykyo", "yyyyyyyyo", "ykyyyyykO", "yykkkkkyo", ".yyyyyoo.", "..ooooo.."],
  // Un chronomètre
  speed: ["...rrr...", "....r..r.", "..wwwww..", ".wwwkwww.", "wwwwkwwwg", "wwwwkkkwg", "wwwwwwwwg", ".wwwwwgg.", "..ggggg.."],
  // Une éponge et ses bulles
  care: ["......c..", ".cc..cwc.", "cwcc..c..", "cccc...c.", ".cc......", "YYYYYYYYy", "yoyyyyoyo", "yyyyoyyyo", "ooooooooo"],
  // Une clé à molette
  repair: [".....LL..", "....LL...", "....LL..L", "....LLLLg", "...LLLgg.", "..LLg....", ".LLg.....", "LLg......", "Lg......."],
  // Un bouclier coché
  prevention: ["bbbbbbbbb", "bbbbbbbwb", "bbbbbbwwb", "bwbbbwwbB", "bwwbwwbbB", "bbwwwbbbB", ".bbwbbbB.", "..bbbBB..", "....B...."],
};

/** Sa taille vient du style : un multiple de 11 garde des pixels carrés. */
export function statPicture(id: StatId): HTMLElement {
  const element = document.createElement("i");
  element.className = "stat-icon";
  element.style.backgroundImage = `url(${drawPixels(STAT_ICONS[id])})`;
  return element;
}
