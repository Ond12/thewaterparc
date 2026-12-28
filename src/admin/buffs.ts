import { activeBuffsOf, BUFFS, type BuffId } from "../core/buffs.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { viewBuff } from "../text/fr.ts";

type Key = BuffId | "modelPark";
type Row = { item: HTMLElement; name: HTMLElement; bar: HTMLProgressElement; progress: HTMLElement; effect: HTMLElement };
const rows = new Map<Key, Row>();

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** Les lignes sont créées une fois, puis seuls leurs textes changent. */
export function prepareBuffs(list: HTMLElement): void {
  for (const id of [...BUFFS, "modelPark" as const]) {
    const row: Row = {
      item: document.createElement("li"),
      name: document.createElement("strong"),
      bar: document.createElement("progress"),
      progress: document.createElement("span"),
      effect: document.createElement("span"),
    };
    row.name.className = "cut";
    row.progress.className = "progress cut";
    row.effect.className = "effect cut";
    row.item.append(row.name, row.bar, row.progress, row.effect);
    rows.set(id, row);
    list.append(row.item);
  }
}

export function renderBuffs(state: DeepReadonly<GameState>, count: HTMLElement): void {
  setText(count, state.variables.buffs ? `${activeBuffsOf(state).length} actifs sur ${BUFFS.length}` : "coupés");
  for (const [id, row] of rows) {
    const { name, effect, progress, ratio, active, hint } = viewBuff(state, id);
    row.item.classList.toggle("active", active);
    if (row.item.title !== hint) row.item.title = hint;
    setText(row.name, active ? `${name} ✓` : name);
    setText(row.effect, effect);
    setText(row.progress, progress);
    row.bar.value = ratio;
    row.bar.setAttribute("aria-label", active ? `Force : ${name}` : `Série en cours : ${name}`);
  }
}
