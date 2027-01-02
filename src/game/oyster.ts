import { pearlStageOf, type PearlKind, type PearlStage } from "../core/pearls.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { drawPixels, PIXEL_ICONS } from "./pixelIcons.ts";
import { Pixels, toCanvas } from "./trophyFrames.ts";

/** Tout le dessin se mesure sur une huître de 76 sur 56, puis s'agrandit : ses pixels gardent la taille de ceux du décor. */
const GROW = 1.5;
export const OYSTER_WIDTH = 76 * GROW;
export const OYSTER_HEIGHT = 56 * GROW;
/** Sa place, en cases : devant la haie, à droite du portail. Le décor lui laisse ces cases. */
export const OYSTER_SPOT = { x: 21, y: 31, w: 3, d: 2 } as const;

export type OysterLook = { stage: PearlStage; kind: PearlKind };
export const lookOf = (state: DeepReadonly<GameState>): OysterLook => ({ stage: pearlStageOf(state), kind: state.pearls.kind });
/** Fermée, on ne voit pas la perle : toutes les huîtres fermées se ressemblent. */
export const oysterKey = ({ stage, kind }: OysterLook): string => (stage === "growing" ? "oyster" : `oyster-${stage}-${kind}`);

/** Du plus foncé au plus clair. */
const SHELL = ["#5b4a74", "#77638f", "#9a83ad", "#bca6c9", "#dccbe2"];
const NACRE = ["#b79cc4", "#d6bcd6", "#eed6e4", "#fbeef2"];
const SAND = ["#c9a566", "#e2c486", "#f2dda6"];
const PEARLS = { white: ["#9fb0c8", "#cfdaea", "#f1f5fb", "#ffffff"], gold: ["#b0700f", "#eda21d", "#ffd23c", "#fff6c4"] };

const pick = (colors: readonly string[], light: number): string => colors[Math.min(colors.length - 1, Math.max(0, Math.floor(light * colors.length)))]!;
/** Petites irrégularités, toujours les mêmes. */
const grain = (x: number, y: number) => ((x * 7 + y * 13 + x * y * 3) % 11) / 11;

/** Reçoit des mesures d'origine, et rend pour chaque pixel sa place puis ses mesures d'origine (v en hauteur, u en largeur). */
function ellipse(cx: number, cy: number, rx: number, ry: number, paint: (x: number, y: number, far: number, v: number, u: number) => void): void {
  for (let y = Math.floor((cy - ry) * GROW); y <= (cy + ry) * GROW; y++)
    for (let x = Math.floor((cx - rx) * GROW); x <= (cx + rx) * GROW; x++) {
      const [u, v] = [x / GROW, y / GROW];
      const far = Math.hypot((u - cx) / rx, (v - cy) / ry);
      if (far <= 1) paint(x, y, far, v, u);
    }
}

function pearl(pixels: Pixels, cx: number, cy: number, r: number, colors: readonly string[]): void {
  const ball = new Pixels(pixels.width, pixels.height);
  ellipse(cx, cy, r, r, (x, y, _, v, u) => ball.set(x, y, pick(colors, 1.02 - Math.hypot(u - cx + r * 0.35, v - cy + r * 0.4) / (r * 1.5))));
  pixels.stamp(ball.outline(), 0, 0);
}

/** L'huître sur son sable, dessinée pixel par pixel. */
function paint({ stage, kind }: OysterLook): Pixels {
  const all = new Pixels(OYSTER_WIDTH, OYSTER_HEIGHT);
  const cx = 37.5;
  const sand = new Pixels(OYSTER_WIDTH, OYSTER_HEIGHT);
  ellipse(cx, 45, 35.5, 9, (x, y, _, v) => sand.set(x, y, pick(SAND, 0.9 - (v - 38) / 20 + grain(x, y) * 0.3)));
  all.stamp(sand.outline(), 0, 0);

  /** Une coquille en éventail : des côtes partent de la charnière. */
  const fan = (cy: number, rx: number, ry: number, inside: boolean) => {
    const shell = new Pixels(OYSTER_WIDTH, OYSTER_HEIGHT);
    for (let y = Math.max(0, Math.floor((cy - ry * 1.1) * GROW)); y <= cy * GROW; y++)
      for (let x = 0; x < OYSTER_WIDTH; x++) {
        const [dx, dy] = [(x / GROW - cx) / rx, (cy - y / GROW) / ry];
        const angle = Math.atan2(dy, dx);
        const ridge = Math.abs(Math.cos(angle * 4.5));
        const far = Math.hypot(dx, dy) / (0.92 + 0.08 * ridge);
        if (far > 1) continue;
        const light = 0.62 - dx * 0.28 + dy * 0.12;
        if (inside && far < 0.84) shell.set(x, y, pick(NACRE, light + 0.1 - (1 - far) * 0.35 + (ridge > 0.9 ? 0.12 : 0)));
        else shell.set(x, y, pick(SHELL, light - 0.1 + ridge * 0.34 - (Math.floor(far * 7) % 2) * 0.1));
      }
    all.stamp(shell.outline(), 0, 0);
  };
  /** La coquille du bas, et le creux qu'on voit quand elle est ouverte. */
  const bowl = (open: boolean) => {
    const shell = new Pixels(OYSTER_WIDTH, OYSTER_HEIGHT);
    ellipse(cx, 37, 30, 11.5, (x, y, _, v, u) => {
      if (v < 37) return;
      const ridge = Math.abs(Math.cos(((u - cx) / 30) * 7));
      shell.set(x, y, pick(SHELL, 0.5 - ((u - cx) / 30) * 0.25 + ridge * 0.3 - (v - 37) / 26));
    });
    if (open) ellipse(cx, 37, 30, 6.5, (x, y, far, v) => shell.set(x, y, far > 0.88 ? SHELL[4]! : pick(NACRE, 0.15 + far * 0.55 + (v - 32) * 0.03)));
    all.stamp(shell.outline(), 0, 0);
  };
  const colors = kind === "golden" ? PEARLS.gold : PEARLS.white;
  if (stage === "growing") {
    bowl(false);
    fan(37, 31, 21, false);
  } else if (stage === "early") {
    // Entrouverte : on devine la perle.
    bowl(true);
    if (kind === "double") {
      pearl(all, 31, 32, 5, colors);
      pearl(all, 43, 32, 5, colors);
    } else pearl(all, cx, 32, 5.5, colors);
    fan(28, 30, 20, false);
  } else {
    fan(36, 32, 33, true);
    bowl(true);
    if (kind === "double") {
      pearl(all, 29, 30, 7.5, colors);
      pearl(all, 46, 31, 7.5, colors);
    } else pearl(all, cx, 29, kind === "golden" ? 9.5 : 8.5, colors);
  }
  return all;
}

const drawn = new Map<string, HTMLCanvasElement>();
/** Dessinée une fois par aspect. */
export function drawOyster(look: OysterLook): HTMLCanvasElement {
  const key = oysterKey(look);
  const canvas = drawn.get(key) ?? toCanvas(paint(look));
  drawn.set(key, canvas);
  return canvas;
}

let picture: HTMLElement;
/** L'huître du menu, à gauche de ce que dit la perle. */
export function prepareOysterPicture(box: HTMLElement): void {
  picture = document.createElement("div");
  picture.className = "oyster-picture";
  box.prepend(picture);
  document.documentElement.style.setProperty("--star", `url(${drawPixels(PIXEL_ICONS.star)})`);
}

/** Change d'aspect en fondu, jamais d'un coup. */
export function showOyster(state: DeepReadonly<GameState>): void {
  const look = lookOf(state);
  const key = oysterKey(look);
  if (picture.dataset.look === key) return;
  const first = picture.dataset.look === undefined;
  picture.dataset.look = key;
  const source = drawOyster(look);
  const canvas = Object.assign(document.createElement("canvas"), { width: source.width, height: source.height });
  canvas.getContext("2d")!.drawImage(source, 0, 0);
  picture.append(canvas);
  if (first) return;
  const before = [...picture.children].slice(0, -1);
  for (const old of before) old.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: 500 });
  canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }).onfinish = () => before.forEach((old) => old.remove());
}
