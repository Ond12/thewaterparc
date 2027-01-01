import type { Debuff } from "../core/debuffs.ts";
import { drawPixels } from "./pixelIcons.ts";

export type TroubleId = "broken" | "dirty" | "unguarded";
export const TROUBLES: TroubleId[] = ["broken", "dirty", "unguarded"];

/** Sale et trop sale partagent le même balai. */
export const troubleOf = ({ kind }: Debuff): TroubleId => (kind === "tooDirty" ? "dirty" : kind);

/** Dessinées pixel par pixel, 9 sur 9, posées sur un carré de couleur. */
export const TROUBLE_ICONS: Record<TroubleId, readonly string[]> = {
  // Une clé à molette
  broken: [".....ww..", "....ww...", "....ww..w", "....wwwww", "...wwwww.", "..www....", ".www.....", "www......", "ww......."],
  // Un balai
  dirty: [".......mm", "......mm.", ".....mm..", "..rrmm...", "..rrr....", ".wwrr....", "wwwwr....", "wgwww....", ".wgw....."],
  // Une bouée de sauvetage
  unguarded: ["..rwwwr..", ".rrwwwrr.", "rrr...rrr", "ww.....wg", "ww.....wg", "ww.....wg", "rrr...rrR", ".rrwwgRR.", "..RgggR.."],
};

export function troublePicture(id: TroubleId): HTMLElement {
  const element = document.createElement("i");
  element.className = `trouble ${id}`;
  element.setAttribute("role", "img");
  element.style.backgroundImage = `url(${drawPixels(TROUBLE_ICONS[id])})`;
  return element;
}
