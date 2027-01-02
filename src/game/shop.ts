import { MAX_POINTS, pointsOf, priceOf, TRAITS, upgradePriceOf, type ModelId } from "../core/catalog.ts";
import { debuffsOf } from "../core/debuffs.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { formatMoneyShort, models, nameDebuff, traits } from "../text/fr.ts";
import type { IconId } from "./pixelIcons.ts";
import { picture } from "./pictures.ts";
import { TROUBLES, troubleOf, troublePicture, type TroubleId } from "./stateIcons.ts";

/** Les rayons de la boutique, dans l'ordre des prix. */
export const CATEGORIES = {
  pools: { name: "Bassins", models: ["smallPool", "jacuzzi", "largePool", "sportsPool", "wavePool"] },
  slides: { name: "Glisse", models: ["straightSlide", "racingSlide", "tubeSlide", "freeFall", "waterCoaster"] },
  family: { name: "Famille", models: ["paddlingPool", "playStructure", "lazyRiver"] },
  services: { name: "Services", models: ["changingRooms", "toilets", "snackBar", "deckchairs"] },
} as const satisfies Partial<Record<IconId, { name: string; models: readonly ModelId[] }>>;
export type Category = keyof typeof CATEGORIES;
const NAMES = Object.keys(CATEGORIES) as Category[];

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const tickets = new Map<ModelId, { button: HTMLButtonElement; level: HTMLElement; foot: HTMLElement; troubles: Map<TroubleId, HTMLElement> }>();
let open: Category | null = null;

function part<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function ticketOf(model: ModelId, choose: (model: ModelId) => void): HTMLElement {
  const button = part("button", "ticket");
  const gauges = part("span", "gauges");
  const points = pointsOf(model);
  for (const trait of points ? TRAITS : []) {
    const row = part("span", "", traits[trait]);
    const bar = part("i", trait);
    bar.style.setProperty("--points", String(points![trait] / MAX_POINTS));
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", `${points![trait]} sur ${MAX_POINTS}`);
    row.append(bar);
    gauges.append(row);
  }
  const foot = part("span", "foot");
  const level = part("span", "level");
  const corner = part("span", "troubles");
  const troubles = new Map(TROUBLES.map((id) => [id, troublePicture(id)]));
  for (const icon of troubles.values()) icon.hidden = true;
  corner.append(...troubles.values());
  button.append(picture(model), part("strong", "", models[model]), gauges, foot, level, corner);
  button.addEventListener("click", () => {
    showCategory(null);
    choose(model);
  });
  tickets.set(model, { button, level, foot, troubles });
  const item = document.createElement("li");
  item.append(button);
  return item;
}

export function showCategory(category: Category | null): void {
  open = category;
  el("tray").hidden = category === null;
  for (const name of NAMES) el(`dock-${name}`).setAttribute("aria-expanded", String(name === category));
  if (!category) return;
  el("tray-name").textContent = CATEGORIES[category].name;
  for (const name of NAMES) el(`shelf-${name}`).hidden = name !== category;
  el("shelves").scrollLeft = 0;
}

/** `choose` montre l'emplacement et sa fiche. */
export function prepareShop(choose: (model: ModelId) => void): void {
  for (const name of [...NAMES].reverse()) {
    const button = part("button", "");
    button.id = `dock-${name}`;
    button.setAttribute("aria-controls", "tray");
    button.append(picture(name), part("span", "", CATEGORIES[name].name));
    button.addEventListener("click", () => showCategory(open === name ? null : name));
    el("dock").prepend(button);
    const shelf = part("ul", "");
    shelf.id = `shelf-${name}`;
    shelf.append(...CATEGORIES[name].models.map((model) => ticketOf(model, choose)));
    el("shelves").append(shelf);
  }
  el("tray-close").addEventListener("click", () => showCategory(null));
  showCategory(null);
}

/** Sur chaque ticket : le prix d'achat, ou celui de la prochaine amélioration avec le niveau et ce qui ne va pas. */
export function renderShop(state: DeepReadonly<GameState>): void {
  if (!open) return;
  const { buildings, finance } = state;
  const debuffs = debuffsOf(state);
  for (const model of CATEGORIES[open].models) {
    const { button, level, foot, troubles } = tickets.get(model)!;
    const building = buildings.find((item) => item.model === model);
    const price = building ? upgradePriceOf(model, building.level) : priceOf(model);
    const text = price === null ? "Niveau max." : formatMoneyShort(price);
    const shown = building ? `Niv. ${building.level}` : "";
    if (level.textContent !== shown) level.textContent = shown;
    const found = new Map((building ? debuffs.get(building.id)! : []).map((debuff) => [troubleOf(debuff), nameDebuff(debuff)]));
    for (const [id, icon] of troubles) {
      const name = found.get(id) ?? "";
      if (icon.hidden !== !name) icon.hidden = !name;
      if (name && icon.title !== name) {
        icon.title = name;
        icon.setAttribute("aria-label", name);
      }
    }
    if (foot.textContent !== text) foot.textContent = text;
    button.classList.toggle("owned", building !== undefined);
    button.classList.toggle("upgrade", building !== undefined && price !== null);
    button.classList.toggle("dear", price !== null && price > finance.cashCents);
  }
}
