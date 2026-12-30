import { MAX_POINTS, pointsOf, priceOf, TRAITS, type ModelId } from "../core/catalog.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { formatMoneyShort, models, traits } from "../text/fr.ts";
import type { IconId } from "./pixelIcons.ts";
import { picture } from "./pictures.ts";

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
const tickets = new Map<ModelId, { button: HTMLButtonElement; foot: HTMLElement }>();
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
  button.append(picture(model), part("strong", "", models[model]), gauges, foot);
  button.addEventListener("click", () => {
    showCategory(null);
    choose(model);
  });
  tickets.set(model, { button, foot });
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

export function renderShop({ buildings, finance }: DeepReadonly<GameState>): void {
  if (!open) return;
  for (const model of CATEGORIES[open].models) {
    const { button, foot } = tickets.get(model)!;
    const building = buildings.find((item) => item.model === model);
    const price = priceOf(model);
    const text = building ? `Niveau ${building.level}` : formatMoneyShort(price);
    if (foot.textContent !== text) foot.textContent = text;
    button.classList.toggle("owned", building !== undefined);
    button.classList.toggle("dear", !building && price > finance.cashCents);
  }
}
