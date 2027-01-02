import type { AchievementId } from "../core/achievements.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { viewTrophies, type TrophyView } from "../text/fr.ts";
import { drawCup, drawFrame, GROUND, TIER_COLORS, toCanvas, type TrophyFrame } from "./trophyFrames.ts";

/** La bordure du jeu, parmi celles de `TROPHY_FRAMES`. */
const FRAME: TrophyFrame = "buoys";
/** Un pixel dessiné couvre 2 pixels de l'écran, comme les icônes. */
const SCALE = 2;
const WIDTH = 372;
const SHOWN_MS = 5_000;

type Reached = { achievement: AchievementId; tier: number };
let waiting: Reached[] = [];
let stateOf: () => DeepReadonly<GameState>;
let busy = false;

/** Annonce un palier atteint. Ceux qui arrivent ensemble, ou pendant une annonce, attendent leur tour. */
export function announceTrophy({ achievement, tier }: Reached, state: () => DeepReadonly<GameState>): void {
  waiting.push({ achievement, tier });
  stateOf = state;
  if (busy) return;
  busy = true;
  queueMicrotask(() => void showWaiting());
}

async function showWaiting(): Promise<void> {
  // L'écran de chargement couvre encore le parc.
  while (document.getElementById("loading")) await wait(200);
  while (waiting.length > 0) {
    const views = viewTrophies(stateOf(), waiting);
    waiting = [];
    for (const view of views) await show(view);
  }
  busy = false;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function show(view: TrophyView): Promise<void> {
  const holder = document.getElementById("trophy")!;
  // Rouvert à chaque annonce : il passe ainsi devant une fenêtre déjà ouverte.
  holder.showPopover();
  const plate = showPlate(holder, view, FRAME, Math.min(WIDTH, innerWidth - 8));
  await wait(SHOWN_MS);
  await plate.animate([{ opacity: 1 }, { transform: "translateY(-40px)", opacity: 0 }], { duration: 350, easing: "ease-in", fill: "forwards" }).finished;
  holder.replaceChildren();
  holder.hidePopover();
}

function enter(plate: HTMLElement): void {
  plate.animate(
    [
      { transform: "translateY(-60px) scale(0.9)", opacity: 0, easing: "ease-out" },
      { transform: "translateY(6px) scale(1.03)", opacity: 1, offset: 0.65, easing: "ease-in-out" },
      { transform: "none", opacity: 1 },
    ],
    { duration: 520 },
  );
}

const colorsOf = (view: TrophyView) => TIER_COLORS[view.tier - 1]!;

/** Pose le panneau et le fait entrer. */
export function showPlate(holder: HTMLElement, view: TrophyView, frame: TrophyFrame, width: number): HTMLElement {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
  const plate = make("div", "", "trophy-plate");
  plate.style.width = `${Math.floor(width / SCALE) * SCALE}px`;
  plate.style.setProperty("--tier", colorsOf(view)[0]);
  const cup = toCanvas(drawCup(colorsOf(view)));
  cup.className = "trophy-cup";
  const texts = make("div");
  texts.append(make("small", view.title), make("strong", view.name), make("p", view.goal), make("b", view.bonus), make("small", view.total));
  plate.append(cup, texts);
  holder.replaceChildren(plate);
  fitFrame(plate, view, frame);
  enter(plate);
  return plate;
}

/** Une fois le texte en place, la bordure est dessinée à sa taille exacte. */
function fitFrame(plate: HTMLElement, view: TrophyView, frame: TrophyFrame): void {
  const height = Math.ceil(plate.offsetHeight / SCALE);
  plate.style.height = `${height * SCALE}px`;
  const pixels = drawFrame(frame, colorsOf(view), plate.offsetWidth / SCALE, height);
  const canvas = toCanvas(pixels);
  canvas.className = "trophy-frame";
  pixels.cells.forEach((color, i) => color === GROUND && (pixels.cells[i] = null));
  const shine = Object.assign(document.createElement("i"), { className: "trophy-shine" });
  shine.style.setProperty("--frame", `url(${toCanvas(pixels).toDataURL()})`);
  plate.prepend(canvas, shine);
}
