import type { Command, Result } from "../core/commands.ts";
import { canStartSeason, THEMES, type ThemeId } from "../core/season.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { describeTheme, seasonKept, seasonLost, themeNames, viewSeason } from "../text/fr.ts";

/** Nouvelle saison, pour le panneau admin et le menu du jeu. Tout est créé une fois : seuls les textes changent. */
let render: (state: DeepReadonly<GameState>) => void = () => {};
/** Fermer un parc se confirme par un second appui, avant ce délai. */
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

export function prepareSeason(box: HTMLElement, act: (command: Command) => Result): void {
  const current = make("p", "current");
  const bar = make("progress");
  bar.setAttribute("aria-label", "Prix d'entrée, jusqu'à celui qui permet une nouvelle saison");
  const progress = make("p", "progress");
  const gain = make("p", "gain");
  const list = make("ul");
  let asked: { theme: ThemeId; until: number } | null = null;
  const buttons = new Map<ThemeId, HTMLButtonElement>();
  for (const theme of THEMES) {
    const row = make("li");
    const button = make("button", "main");
    button.dataset.theme = theme;
    button.addEventListener("click", () => {
      if (asked?.theme !== theme || asked.until < performance.now()) {
        asked = { theme, until: performance.now() + CONFIRM_MS };
        return;
      }
      asked = null;
      act({ type: "startSeason", theme });
    });
    buttons.set(theme, button);
    row.append(make("strong", "", themeNames[theme]), button, make("span", "", describeTheme(theme)));
    list.append(row);
  }
  box.append(current, bar, progress, gain, make("p", "rule", seasonLost), make("p", "rule", seasonKept), list);

  render = (state) => {
    const view = viewSeason(state);
    setText(current, view.current);
    setText(progress, view.progress);
    setText(gain, view.gain);
    bar.value = view.ratio;
    const ready = canStartSeason(state);
    if (asked && (!ready || asked.until < performance.now())) asked = null;
    for (const [theme, button] of buttons) {
      if (button.disabled === ready) button.disabled = !ready;
      const text = asked?.theme === theme ? "Confirmer" : "Ouvrir";
      setText(button, text);
      const label = `${text} : saison ${themeNames[theme]}`;
      if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
    }
  };
}

export const renderSeason = (state: DeepReadonly<GameState>): void => render(state);
