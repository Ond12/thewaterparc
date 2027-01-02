import type { Result } from "../core/commands.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { FAMILY_EVERY, MAX_WAITING, nextGreetingOf, type Greeting } from "../core/greeting.ts";
import { formatMoneyShort } from "../text/fr.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Montants qui flottent en même temps, au plus. */
const MAX_FLOATS = 14;
/** Bouton gardé enfoncé : temps avant de continuer tout seul, puis temps entre deux accueils. */
const HOLD_DELAY_MS = 350;
const HOLD_EVERY_MS = 150;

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

/** Le bouton à marteler, ou à garder enfoncé. `greet` agit sur le moteur, `enter` fait courir les visiteurs vers l'entrée. */
export function prepareGreeting(read: () => DeepReadonly<GameState>, greet: () => Result, enter: (count: number) => void, refuse: (result: Result) => void): void {
  const button = el<HTMLButtonElement>("greet");
  const act = (x: number, y: number) => {
    const next = nextGreetingOf(read());
    const result = greet();
    // File vide : le bouton le montre déjà, un message à chaque clic gênerait.
    if (!result.ok) {
      if (result.reason === "nobodyWaiting") return;
      release();
      return refuse(result);
    }
    float(x, y, next);
    enter(next.family ? 4 : 1);
    el("greet-face").animate([{ transform: "scale(0.86)" }, { transform: "scale(1.06)", offset: 0.5 }, { transform: "scale(1)" }], { duration: 180, easing: "ease-out" });
  };
  /** Le dernier doigt posé, ou la touche, qui garde le bouton enfoncé. */
  let held: { by: number | string; x: number; y: number; timer: number } | null = null;
  const release = () => {
    if (held) clearTimeout(held.timer);
    held = null;
  };
  const press = (by: number | string, x: number, y: number) => {
    release();
    const hold = { by, x, y, timer: 0 };
    held = hold;
    // File vide : on attend la prochaine personne, sans devoir relâcher.
    const again = () => {
      hold.timer = window.setTimeout(again, HOLD_EVERY_MS);
      act(hold.x, hold.y);
    };
    hold.timer = window.setTimeout(again, HOLD_DELAY_MS);
    act(x, y);
  };
  // À l'appui, et pour chaque doigt : « click » ne compte qu'un doigt à la fois.
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    // Un doigt qui glisse un peu hors du bouton continue d'accueillir.
    button.setPointerCapture(event.pointerId);
    press(event.pointerId, event.clientX, event.clientY);
  });
  button.addEventListener("pointermove", (event) => {
    if (held?.by === event.pointerId) Object.assign(held, { x: event.clientX, y: event.clientY });
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    button.addEventListener(type, (event) => {
      if (held?.by === event.pointerId) release();
    });
  }
  const isPressKey = ({ key }: KeyboardEvent) => key === "Enter" || key === " ";
  button.addEventListener("keydown", (event) => {
    if (!isPressKey(event)) return;
    event.preventDefault();
    if (event.repeat) return;
    const { left, top, width } = button.getBoundingClientRect();
    press(event.key, left + width / 2, top);
  });
  button.addEventListener("keyup", (event) => {
    if (!isPressKey(event)) return;
    event.preventDefault();
    if (held?.by === event.key) release();
  });
  // Le relâchement peut se perdre si l'on quitte le jeu entre-temps.
  button.addEventListener("blur", () => typeof held?.by === "string" && release());
  addEventListener("blur", release);
  document.addEventListener("visibilitychange", release);
  button.addEventListener("click", (event) => {
    // Lecteur d'écran seulement : un appui du doigt, de la souris ou du clavier a déjà compté.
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
