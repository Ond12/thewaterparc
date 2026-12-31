import type { BuffId } from "../core/buffs.ts";
import { drawPixels } from "./pixelIcons.ts";

export type BuffIconId = BuffId | "modelPark";

/** Dessinées pixel par pixel, 9 sur 9. Le contour foncé est ajouté autour. */
export const BUFF_ICONS: Record<BuffIconId, readonly string[]> = {
  // Un engrenage et sa goutte d'huile
  oiledMachines: ["...LLg...", ".L.LLg.g.", "..LLggg..", "LLLkkkggG", "LLgkkkgGG", "Lggkkkgy.", "..ggG.yYy", ".g.gG.yyy", "...gG..o."],
  // Des éclats de propreté
  sparklingPark: ["...w.....", "...w...y.", "..cwc.yYy", ".ccwcc.y.", "wwwwwww..", ".bcwcb...", "..bwb..c.", "...w..cwc", "...w...c."],
  // Une bulle avec une étoile
  wordOfMouth: [".wwwwwww.", "wwwwowwww", "wwooooowg", "wwwooowwg", "wwwowowwg", "wwwwwwwgg", ".wwwgggg.", "..ww.....", ".ww......"],
  // Une bouée de sauvetage
  guardedSwim: ["..rwwwr..", ".rrwwwrr.", "rrr...rrr", "ww.....wg", "ww.....wg", "ww.....wg", "rrr...rrR", ".rrwwgRR.", "..RgggR.."],
  // Un éclair
  expressQueue: ["....YYyy.", "...YYyy..", "..YYyy...", ".YYyyyyo.", "....yyo..", "...yyo...", "..yyo....", "..yo.....", ".o......."],
  // Deux employés en casquette, un cœur au-dessus
  unitedTeam: ["..pp.pp..", "..ppppp..", "...ppp...", ".rr.p.rr.", "rrrr.rrrr", ".ss...ss.", ".ss...ss.", "tttt.oooo", "tttt.oooo"],
  // Un hamburger
  fullBellies: ["..eeeee..", ".eYeeYee.", "eeeeYeeeE", "eeeeeeeEE", "vvvvvvvvv", "mmmmmmmmm", "yymyyymyy", "eeeeeeeEE", ".EEEEEEE."],
  // Une couronne
  modelPark: ["....r....", "....y....", "r..YYy..r", "y..Yyy..y", "Yy.Yyy.yo", "YyyYyyyyo", "Yyyyyyyyo", "yryycyyro", "ooooooooo"],
};

/** Sa taille vient du style : un multiple de 11 garde des pixels carrés. */
export function buffPicture(id: BuffIconId): HTMLElement {
  const element = document.createElement("i");
  element.className = "buff-icon";
  element.style.backgroundImage = `url(${drawPixels(BUFF_ICONS[id])})`;
  return element;
}
