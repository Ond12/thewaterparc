import type { Result } from "../core/commands.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { FAMILY_EVERY, MAX_WAITING, nextGreetingOf, type Greeting } from "../core/greeting.ts";
import { formatMoneyShort } from "../text/fr.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Montants qui flottent en même temps, au plus. */
const MAX_FLOATS = 14;

/** Le montant s'envole d'où le doigt a touché. */
function float(x: number, y: number, { cents, family }: Greeting): void {
  const floats = el("greet-floats");
  while (floats.childElementCount >= MAX_FLOATS) floats.firstElementChild!.remove();
  const text = document.createElement("span");
  text.textContent = `${family ? "Famille ! " : ""}+${formatMoneyShort(cents)}`;
  text.classList.toggle("family", family);
  floats.append(text);
  // Entier à l'écran, même contre le bord, avec sa dérive et son agrandissement.
  const half = text.offsetWidth * 0.63 + 20;
  text.style.left = `${Math.min(innerWidth - half, Math.max(half, x))}px`;
  text.style.top = `${y}px`;
  const drift = (Math.random() - 0.5) * 36;
  const animation = text.animate(
    [
      { transform: "translate(-50%, -60%) scale(0.7)", opacity: 1 },
      { transform: `translate(calc(-50% + ${drift / 2}px), calc(-60% - 45px)) scale(${family ? 1.25 : 1})`, opacity: 1, offset: 0.35 },
      { transform: `translate(calc(-50% + ${drift}px), calc(-60% - 110px)) scale(1)`, opacity: 0 },
    ],
    { duration: family ? 1_500 : 850, easing: "ease-out" },
  );
  animation.onfinish = () => text.remove();
}

/** Le bouton à marteler. `greet` agit sur le moteur, `enter` fait courir les visiteurs vers l'entrée. */
export function prepareGreeting(read: () => DeepReadonly<GameState>, greet: () => Result, enter: (count: number) => void, refuse: (result: Result) => void): void {
  const button = el<HTMLButtonElement>("greet");
  const act = (x: number, y: number) => {
    const next = nextGreetingOf(read());
    const result = greet();
    // File vide : le bouton le montre déjà, un message à chaque clic gênerait.
    if (!result.ok) return result.reason === "nobodyWaiting" ? undefined : refuse(result);
    float(x, y, next);
    enter(next.family ? 4 : 1);
    el("greet-face").animate([{ transform: "scale(0.86)" }, { transform: "scale(1.06)", offset: 0.5 }, { transform: "scale(1)" }], { duration: 180, easing: "ease-out" });
  };
  // À l'appui, et pour chaque doigt : « click » ne compte qu'un doigt à la fois.
  button.addEventListener("pointerdown", (event) => {
    if (event.button === 0) act(event.clientX, event.clientY);
  });
  button.addEventListener("click", (event) => {
    // Clavier et lecteur d'écran seulement : un appui du doigt ou de la souris a déjà compté.
    if (event.detail !== 0) return;
    const { left, top, width } = button.getBoundingClientRect();
    act(left + width / 2, top);
  });
  button.addEventListener("contextmenu", (event) => event.preventDefault());
}

export function renderGreeting({ greeting }: DeepReadonly<GameState>, visible: boolean): void {
  const button = el("greet");
  if (button.hidden === visible) button.hidden = !visible;
  const count = String(greeting.waiting);
  if (el("greet-count").textContent !== count) el("greet-count").textContent = count;
  button.classList.toggle("empty", greeting.waiting === 0);
  button.classList.toggle("main", greeting.waiting === MAX_WAITING);
  el("greet-bar").style.width = `${(100 * greeting.streak) / (FAMILY_EVERY - 1)}%`;
}
