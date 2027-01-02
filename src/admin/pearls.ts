import { ATTRACTIONS, SERVICES, type ModelId } from "../core/catalog.ts";
import type { Command, Result } from "../core/commands.ts";
import { EARLY_CHANCE_PERCENT, MAX_STARS, pearlStageOf } from "../core/pearls.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { describeStarGain, models, pearlRule, viewOyster, viewStars } from "../text/fr.ts";

/** L'huître et les étoiles, pour le panneau admin et le menu du jeu. Tout est créé une fois : seuls les textes changent. */
let render: (state: DeepReadonly<GameState>) => void = () => {};
/** Une perle dépensée ou risquée ne revient pas : un second appui confirme, avant ce délai. */
const CONFIRM_MS = 6_000;

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}
const enable = (button: HTMLButtonElement, on: boolean) => {
  if (button.disabled === on) button.disabled = !on;
};

/** Cinq étoiles, dont les premières sont gagnées. */
export function makeStars(): HTMLElement {
  const box = make("div", "stars");
  box.setAttribute("role", "img");
  box.append(...Array.from({ length: MAX_STARS }, () => make("i")));
  return box;
}
export function fillStars(box: HTMLElement, won: number): void {
  if (box.dataset.won === String(won)) return;
  box.dataset.won = String(won);
  box.setAttribute("aria-label", `${won} étoiles sur ${MAX_STARS}`);
  [...box.children].forEach((star, i) => star.classList.toggle("won", i < won));
}

export function preparePearls(box: HTMLElement, act: (command: Command) => Result): void {
  const oyster = make("div", "oyster");
  const name = make("strong");
  const progress = make("p", "progress");
  const bar = make("progress");
  const pick = make("button", "main pick");
  const purse = make("p", "purse");
  const held = make("strong");
  const bonus = make("b");
  const list = make("ul");
  const empty = make("p", "rule", "Achetez une première installation pour lui donner des étoiles.");
  bar.setAttribute("aria-label", "Croissance de la perle");
  oyster.append(name, progress, bar, pick);
  purse.append(held, " ", bonus);

  let asked: { what: ModelId | "pearl"; until: number } | null = null;
  const confirmed = (what: ModelId | "pearl") => {
    if (asked?.what === what && asked.until > performance.now()) {
      asked = null;
      return true;
    }
    asked = { what, until: performance.now() + CONFIRM_MS };
    return false;
  };
  let latest: DeepReadonly<GameState> | null = null;
  pick.addEventListener("click", () => {
    if (latest && (pearlStageOf(latest) === "ripe" || confirmed("pearl"))) act({ type: "pickPearl" });
  });

  const rows = [...ATTRACTIONS, ...SERVICES].map((model) => {
    const item = make("li");
    const stars = makeStars();
    const button = make("button", "main");
    item.dataset.model = model;
    button.addEventListener("click", () => {
      const building = latest?.buildings.find((owned) => owned.model === model);
      if (building && confirmed(model)) act({ type: "addStar", building: building.id });
    });
    item.append(make("strong", "", models[model]), stars, button, make("span", "", describeStarGain(model)));
    list.append(item);
    return { model, item, stars, button };
  });
  box.append(oyster, purse, make("p", "rule", pearlRule), empty, list);

  render = (state) => {
    latest = state;
    if (asked && asked.until < performance.now()) asked = null;
    const view = viewOyster(state);
    // Mûre entre les deux appuis : il n'y a plus rien à risquer.
    if (view.stage !== "early" && asked?.what === "pearl") asked = null;
    setText(name, view.name);
    setText(progress, view.state);
    bar.value = view.ratio;
    setText(pick, view.stage !== "early" ? "Cueillir" : asked?.what === "pearl" ? `Risquer ${100 - EARLY_CHANCE_PERCENT} %` : "Cueillir tôt");
    enable(pick, view.stage !== "growing" && state.variables.pearls);
    setText(held, view.held);
    setText(bonus, view.bonus);
    let owned = 0;
    for (const { model, item, stars, button } of rows) {
      const shown = state.buildings.some((building) => building.model === model);
      if (item.hidden === shown) item.hidden = !shown;
      if (!shown) continue;
      owned += 1;
      const { stars: won, price, ready } = viewStars(state, model);
      fillStars(stars, won);
      if (!ready && asked?.what === model) asked = null;
      setText(button, asked?.what === model ? "Confirmer" : price);
      button.setAttribute("aria-label", `${asked?.what === model ? "Confirmer" : "Ajouter"} une étoile : ${models[model]}, ${price}`);
      enable(button, ready);
    }
    if (empty.hidden !== owned > 0) empty.hidden = owned > 0;
  };
}

export const renderPearls = (state: DeepReadonly<GameState>): void => render(state);
