import type { BuffId } from "../core/buffs.ts";

export type BuffIconId = BuffId | "modelPark";

/** Couleur de chaque lettre des dessins. Le point est vide. */
export const BUFF_COLORS: Record<string, string> = {
  L: "#e6eef6", g: "#b3c1d1", G: "#7f8fa6", k: "#33415c",
  y: "#ffd23c", Y: "#fff2a8", o: "#ee9320",
  w: "#ffffff", c: "#5fd0f2", b: "#2f95d6",
  r: "#e2483d", R: "#a82c30", p: "#f2568a",
  s: "#f5c396", t: "#1d9c9c",
  e: "#f0b45c", E: "#c27c33", m: "#74402a", v: "#62bd45",
};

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

const INK = "#23304a";
const SIZE = 11;

const drawn = new Map<BuffIconId, string>();
function imageOf(id: BuffIconId): string {
  const known = drawn.get(id);
  if (known) return known;
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  const brush = canvas.getContext("2d")!;
  const colorAt = (x: number, y: number) => BUFF_COLORS[BUFF_ICONS[id][y - 1]?.[x - 1] ?? "."];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const color = colorAt(x, y) ?? (colorAt(x - 1, y) || colorAt(x + 1, y) || colorAt(x, y - 1) || colorAt(x, y + 1) ? INK : null);
      if (!color) continue;
      brush.fillStyle = color;
      brush.fillRect(x, y, 1, 1);
    }
  }
  const url = canvas.toDataURL();
  drawn.set(id, url);
  return url;
}

/** Sa taille vient du style : un multiple de 11 garde des pixels carrés. */
export function buffPicture(id: BuffIconId): HTMLElement {
  const element = document.createElement("i");
  element.className = "buff-icon";
  element.style.backgroundImage = `url(${imageOf(id)})`;
  return element;
}
