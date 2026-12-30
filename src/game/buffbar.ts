import { activeBuffsOf, BUFFS } from "../core/buffs.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { viewBuff } from "../text/fr.ts";
import { picture } from "./pictures.ts";

const KEYS = [...BUFFS, "modelPark"] as const;
const cells: { cell: HTMLElement; bar: HTMLElement; key: (typeof KEYS)[number] }[] = [];

/** La barre des buffs, en haut à droite : en couleur quand un buff agit, en gris avec sa série en cours sinon. */
export function prepareBuffBar(open: () => void): void {
  const button = document.getElementById("buffbar")!;
  for (const key of KEYS) {
    const cell = document.createElement("span");
    const track = document.createElement("b");
    const bar = document.createElement("i");
    track.append(bar);
    cell.append(picture(`buff-${key}`), track);
    cells.push({ cell, bar, key });
    button.append(cell);
  }
  button.addEventListener("click", open);
}

export function renderBuffBar(state: DeepReadonly<GameState>): void {
  const button = document.getElementById("buffbar")!;
  for (const { cell, bar, key } of cells) {
    const { name, effect, progress, ratio, active } = viewBuff(state, key);
    if (cell.classList.contains("active") !== active) cell.classList.toggle("active", active);
    const width = `${Math.round(100 * ratio)}%`;
    if (bar.style.width !== width) bar.style.width = width;
    const title = `${name}, ${active ? "actif" : "pas encore actif"}\n${effect}\n${progress}`;
    if (cell.title !== title) cell.title = title;
  }
  const label = `Buffs : ${activeBuffsOf(state).length} actifs sur ${BUFFS.length}. Voir la liste.`;
  if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
}
