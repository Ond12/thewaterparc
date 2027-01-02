import { isAttraction, maxLevelOf, priceOf, spentOn, capacityOf, upgradePriceOf, visitorsOf, type ModelId } from "../core/catalog.ts";
import { PLACES } from "../game/layout.ts";
import { CARDS_URL, picture } from "../game/pictures.ts";
import { CATEGORIES } from "../game/shop.ts";
import { describeEffect, formatEuros, models, serviceRoles } from "../text/fr.ts";
import { frameOf, Painter } from "./painter.ts";
import { Comments } from "./comments.ts";
import { matcherOf, Pictures, recolor } from "./recolor.ts";
import { FREE, lookOf, nameLevel, shortStage, stageOf, STAGES } from "./stages.ts";
import { STYLES, type Style } from "./styles.ts";
import { THEMES } from "./themes/index.ts";
import alsaceUrl from "./themes/images/alsace.png";
import japanUrl from "./themes/images/japon.png";
import newYorkUrl from "./themes/images/newyork.png";
import parisUrl from "./themes/images/paris.png";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

/** Temps de dessin par image pour les vignettes. Au-delà, les suivantes attendent leur tour. */
const THUMBS_BUDGET_MS = 7;
const ORDER = Object.values(CATEGORIES).flatMap((category) => [...category.models]) as ModelId[];

let model: ModelId = ORDER[0]!;
let level = 0;
type View = "one" | "all" | "styles" | "themes" | "notes";
let view: View = "one";

// Un peintre par palette, créé au premier usage. `null` : les couleurs actuelles du jeu.
let chosen: Style | null = null;
const painters = new Map<Style | null, { painter: Painter; pictures: Pictures }>();
function painterOf(style: Style | null) {
  let found = painters.get(style);
  if (!found) {
    const pictures = new Pictures(style);
    painters.set(style, (found = { painter: new Painter(pictures), pictures }));
  }
  return found;
}

// 1. Vignettes : une étape d'un bâtiment, réduite à la taille de sa case

type Thumb = { canvas: HTMLCanvasElement; model: ModelId; stage: number; visible: boolean };
const thumbs = new Map<Element, Thumb>();
const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const thumb = thumbs.get(target);
    if (thumb) thumb.visible = isIntersecting;
  }
}, { rootMargin: "80px" });

function thumbOf(of: ModelId, stage: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  thumbs.set(canvas, { canvas, model: of, stage, visible: false });
  watcher.observe(canvas);
  return canvas;
}

let loading = true;
function showLoading(text: string): void {
  loading = text !== "";
  el("loading").textContent = text;
  el("loading").hidden = !loading;
}

/** Où tombe le dessin dans sa case, en pixels d'écran. */
function placeIn(canvas: HTMLCanvasElement, of: ModelId, zoom: number | null, [panX, panY]: readonly [number, number] = [0, 0]) {
  const ratio = devicePixelRatio || 1;
  const [width, height] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
  const frame = frameOf(of);
  const scale = zoom ?? Math.min(width / frame.width, height / frame.height);
  const x = Math.round((width - frame.width * scale) / 2 + panX * ratio);
  const y = Math.round((height - frame.height * scale) / 2 + panY * ratio);
  return { width, height, frame, scale, x, y, ratio };
}
function drawFitted(canvas: HTMLCanvasElement, of: ModelId, stage: number, time: number, zoom: number | null, pan?: readonly [number, number], style = chosen): void {
  const { width, height, frame, scale, x, y } = placeIn(canvas, of, zoom, pan);
  if (!width || !height) return;
  const { painter, pictures } = painterOf(style);
  const drawing = painter.paint(of, stage, time);
  if (!drawing) {
    if (pictures.failed) showLoading("Les dessins n'ont pas pu s'ouvrir. Rechargez la page.");
    return;
  }
  if (loading) showLoading("");
  if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = scale % 1 !== 0;
  context.imageSmoothingQuality = "high";
  context.drawImage(drawing, x, y, frame.width * scale, frame.height * scale);
}

// 2. Le grand dessin

const big = el<HTMLCanvasElement>("big");
/** Crans de zoom au-dessus de la taille qui tient dans le cadre. */
let steps = 0;
let pan: [number, number] = [0, 0];

/** Pixels d'écran par pixel de dessin : un nombre entier dès que possible, pour des pixels nets. */
function bigScale(): number {
  const ratio = devicePixelRatio || 1;
  const { width, height } = frameOf(model);
  const fit = Math.min((big.clientWidth * ratio) / width, (big.clientHeight * ratio) / height);
  const whole = Math.floor(fit);
  if (whole < 1) return steps === 0 ? fit : steps;
  return whole + steps;
}
function zoomBy(change: number): void {
  const next = Math.min(6, Math.max(0, steps + change));
  if (next === steps) return;
  steps = next;
  if (steps === 0) pan = [0, 0];
  holdPan();
  showZoom();
}
function holdPan(): void {
  const { width, height } = frameOf(model);
  const scale = bigScale() / (devicePixelRatio || 1);
  const hold = (value: number, size: number, room: number) => {
    const most = Math.max(0, (size * scale - room) / 2 + 40);
    return size * scale <= room ? 0 : Math.max(-most, Math.min(most, value));
  };
  pan = [hold(pan[0], width, big.clientWidth), hold(pan[1], height, big.clientHeight)];
}
function showZoom(): void {
  el<HTMLButtonElement>("zoom-out").disabled = steps === 0;
  el<HTMLButtonElement>("zoom-in").disabled = steps === 6;
  big.classList.toggle("zoomed", steps > 0);
}
/** Un doigt qui bouge moins que ça, en pixels CSS, touche le dessin au lieu de le déplacer. */
const TAP = 6;
let pressed: [number, number] | null = null;
big.addEventListener("pointerdown", (event) => {
  pressed = event.isPrimary && event.button === 0 ? [event.clientX, event.clientY] : null;
  if (steps > 0) big.setPointerCapture(event.pointerId);
});
big.addEventListener("pointermove", (event) => {
  if (pressed && Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) > TAP) pressed = null;
  if (pressed || !big.hasPointerCapture(event.pointerId)) return;
  pan = [pan[0] + event.movementX, pan[1] + event.movementY];
  holdPan();
});
big.addEventListener("click", (event) => {
  if (!pressed) return;
  pressed = null;
  const { x, y, scale, frame, ratio } = placeIn(big, model, bigScale(), pan);
  const box = big.getBoundingClientRect();
  const spot = { x: Math.round(((event.clientX - box.left) * ratio - x) / scale), y: Math.round(((event.clientY - box.top) * ratio - y) / scale) };
  if (spot.x < 0 || spot.y < 0 || spot.x > frame.width || spot.y > frame.height) return;
  comments.point({ x: spot.x + frame.left, y: spot.y + frame.top });
});
el("zoom-in").addEventListener("click", () => zoomBy(1));
el("zoom-out").addEventListener("click", () => zoomBy(-1));

// 3. Un bâtiment : ses étapes et ses chiffres

const shelf = new Map<ModelId, HTMLButtonElement>();
for (const { name, models: list } of Object.values(CATEGORIES)) {
  const group = make("div");
  group.append(make("h3", name));
  for (const id of list as readonly ModelId[]) {
    const button = make("button");
    button.append(picture(id), make("span", models[id]));
    button.addEventListener("click", () => go(id, level));
    shelf.set(id, button);
    group.append(button);
  }
  el("shelf").append(group);
}

let stepButtons: HTMLButtonElement[] = [];
function fillSteps(): void {
  for (const button of stepButtons) forget(button);
  stepButtons = STAGES.map((at, stage) => {
    const button = make("button");
    button.append(thumbOf(model, stage), make("strong", shortStage(at)));
    button.setAttribute("aria-label", `${nameLevel(at)}. ${lookOf(model, stage)}`);
    button.addEventListener("click", () => go(model, at));
    return button;
  });
  el("steps").replaceChildren(...stepButtons);
}
function forget(parent: Element): void {
  for (const canvas of parent.querySelectorAll("canvas")) {
    thumbs.delete(canvas);
    watcher.unobserve(canvas);
  }
}

type Figure = { name: string; value: string; change: string };
function figuresOf(): Figure[] {
  const at = Math.max(0, level);
  const capacity = capacityOf(model, at);
  const before = level > 0;
  const more = (value: number, show: (value: number) => string) => (value === 0 ? "" : `${value > 0 ? "+" : "−"}${show(Math.abs(value))}`);
  const price = level > 0 ? upgradePriceOf(model, level - 1)! : priceOf(model);
  return [
    ...(isAttraction(model) ? [{ name: "Visiteurs attirés par jour", value: String(visitorsOf(model, at)), change: before ? more(visitorsOf(model, at) - visitorsOf(model, at - 1), String) : "" }] : []),
    { name: "Places", value: String(capacity), change: before ? more(capacity - capacityOf(model, at - 1), String) : "" },
    { name: level > 0 ? "Prix de cette amélioration" : "Prix d'achat", value: formatEuros(price), change: "" },
    { name: "Dépensé en tout", value: level === FREE ? "0 €" : formatEuros(spentOn(model, level)), change: "" },
  ];
}

function show(): void {
  const stage = stageOf(level);
  for (const [id, button] of shelf) button.setAttribute("aria-pressed", String(id === model));
  stepButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === stage)));
  el("name").textContent = models[model];
  el("effect").textContent = describeEffect(model) || serviceRoles[model] || "";
  el("level-name").textContent = nameLevel(level);
  const slider = el<HTMLInputElement>("slider");
  slider.max = String(maxLevelOf(model));
  slider.value = String(level);
  slider.setAttribute("aria-valuetext", nameLevel(level));
  el<HTMLButtonElement>("less").disabled = level === FREE;
  el<HTMLButtonElement>("more").disabled = level === maxLevelOf(model);
  el("look").textContent = lookOf(model, stage);
  const next = STAGES[stage + 1];
  el("next-look").textContent = next === undefined ? "Dernier changement de dessin : seuls les chiffres montent ensuite." : `Prochain changement de dessin : ${next === 0 ? "à l'achat" : `niveau ${next}`}.`;
  el("figures").replaceChildren(
    ...figuresOf().map(({ name, value, change }) => {
      const row = make("div");
      const figure = make("dd", value);
      figure.prepend(make("i", change));
      row.append(make("dt", name), figure);
      return row;
    }),
  );
}

// 4. Tout comparer

const heads = STAGES.map((at) => {
  const cell = make("th", shortStage(at));
  cell.scope = "col";
  return cell;
});
el("heads").append(make("td"), ...heads);
for (const id of ORDER) {
  const row = make("tr");
  const name = make("th", models[id]);
  name.scope = "row";
  row.append(name);
  STAGES.forEach((at, stage) => {
    const cell = make("td");
    const button = make("button");
    button.setAttribute("aria-label", `${models[id]}, ${nameLevel(at)}`);
    button.append(thumbOf(id, stage));
    button.addEventListener("click", () => go(id, at));
    cell.append(button);
    row.append(cell);
  });
  el("rows").append(row);
}

// 5. Les palettes : le même bâtiment dans chaque style, côte à côte

/** Les couleurs qu'on voit partout dans le parc. */
const SAMPLES = { eau: "3a9fe0", écume: "a5e4f7", sable: "f0d9a0", herbe: "62b53c", feuillage: "2f7d35", bois: "a9713f", rouge: "e2483d", jaune: "ffc929", violet: "8450c8", ombre: "23304a" };
const palettePick = el<HTMLSelectElement>("palette");
const buildingPick = el<HTMLSelectElement>("styles-model");
const stagePick = el<HTMLSelectElement>("styles-stage");
buildingPick.append(...ORDER.map((id) => new Option(models[id], id)));
stagePick.append(...STAGES.map((at) => new Option(nameLevel(at), String(at))));
const pickStage = () => go(buildingPick.value as ModelId, Number(stagePick.value), "styles");
buildingPick.addEventListener("change", pickStage);
stagePick.addEventListener("change", pickStage);

const cards = [null, ...STYLES].map((style) => {
  const card = make("li");
  const canvas = make("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const samples = make("div", "", "samples");
  const match = style && matcherOf(style);
  for (const [name, hex] of Object.entries(SAMPLES)) {
    const sample = make("i");
    sample.title = name;
    const rgb = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
    sample.style.background = `rgb(${(match ? match(rgb) : rgb).join(" ")})`;
    samples.append(sample);
  }
  const source = make("p", style ? "Palette : " : "Palette propre au jeu, 254 couleurs.", "source");
  if (style) {
    const link = make("a", style.palette);
    Object.assign(link, { href: style.url, target: "_blank", rel: "noopener" });
    source.append(link, `, ${style.author}, ${style.colors.length} couleurs.`);
  }
  const button = make("button", "Voir tout le showroom ainsi");
  button.addEventListener("click", () => {
    choose(style);
    go(model, level);
  });
  card.append(canvas, make("h2", style?.name ?? "Actuel"), make("p", style?.text ?? "Les couleurs du jeu aujourd'hui, pour comparer."), samples, source, button);
  el("styles-list").append(card);
  palettePick.append(new Option(style?.name ?? "Couleurs actuelles", style?.id ?? ""));
  return { canvas, style };
});

/** Change les couleurs de tout le showroom. Rien ne change dans le jeu. */
function choose(style: Style | null): void {
  chosen = style;
  palettePick.value = style?.id ?? "";
  void Promise.resolve(style ? recolor(CARDS_URL, matcherOf(style)) : CARDS_URL).then((url) => {
    if (chosen !== style) return;
    for (const button of shelf.values()) button.querySelector("i")!.style.backgroundImage = `url(${url})`;
  });
}
palettePick.addEventListener("change", () => choose(STYLES.find(({ id }) => id === palettePick.value) ?? null));

const comments = new Comments(() => ({ model, level }), (id, to) => go(id, to));

// 6. Les thèmes : un même bout de parc, habillé de quatre façons. Images faites par `npm run themes`

const THEME_IMAGES: Record<string, string> = { japon: japanUrl, paris: parisUrl, newyork: newYorkUrl, alsace: alsaceUrl };
const themeBig = el<HTMLDialogElement>("theme-big");
for (const { id, name, text, changes } of THEMES) {
  const card = make("li");
  const image = make("img");
  Object.assign(image, { src: THEME_IMAGES[id], alt: `Le parc au thème ${name}` });
  const button = make("button");
  button.setAttribute("aria-label", `Voir ${name} en grand`);
  button.append(image);
  button.addEventListener("click", () => {
    const large = el<HTMLImageElement>("theme-image");
    Object.assign(large, { src: image.src, alt: image.alt });
    // Un nombre entier de pixels d'écran par pixel du dessin, pour qu'il reste net.
    const ratio = devicePixelRatio || 1;
    const scale = Math.max(Math.round(ratio), Math.floor((innerWidth * ratio) / image.naturalWidth)) / ratio;
    large.style.width = `${image.naturalWidth * scale}px`;
    el("theme-name").textContent = name;
    themeBig.showModal();
    const scroll = el("theme-scroll");
    scroll.scrollTo((scroll.scrollWidth - scroll.clientWidth) / 2, 0);
  });
  const list = make("dl");
  for (const [part, change] of Object.entries(changes)) {
    const row = make("div");
    row.append(make("dt", part), make("dd", change));
    list.append(row);
  }
  card.append(button, make("h2", name), make("p", text), list);
  el("themes-list").append(card);
}
el("theme-close").addEventListener("click", () => themeBig.close());

// 7. Navigation : l'adresse garde le bâtiment et le niveau, par exemple #snackBar-10

const hashOf = () => (view === "all" ? "tout" : view === "styles" ? "palettes" : view === "themes" ? "themes" : view === "notes" ? "commentaires" : `${model}-${level === FREE ? "libre" : level}`);
function go(id: ModelId, to: number, next: View = "one"): void {
  const changed = id !== model || stepButtons.length === 0;
  model = id;
  level = Math.min(maxLevelOf(id), Math.max(FREE, to));
  const moved = next !== view;
  view = next;
  if (changed) {
    [steps, pan] = [0, [0, 0]];
    showZoom();
    fillSteps();
  }
  show();
  comments.show();
  buildingPick.value = id;
  stagePick.value = String(STAGES[stageOf(level)]);
  for (const name of ["one", "all", "styles", "themes", "notes"] as const) {
    el(name).hidden = name !== view;
    el(`view-${name}`).setAttribute("aria-pressed", String(name === view));
  }
  // Les thèmes sont de simples images : rien à attendre.
  el("loading").hidden = !loading || view === "themes";
  if (moved) scrollTo(0, 0);
  if (changed || moved) {
    // Garde le bâtiment choisi visible dans la liste, sans faire bouger la page.
    const [list, button] = [el("shelf"), shelf.get(id)!];
    const [a, b] = [list.getBoundingClientRect(), button.getBoundingClientRect()];
    if (b.left < a.left || b.right > a.right) list.scrollLeft += b.left - a.left - 16;
    if (b.top < a.top || b.bottom > a.bottom) list.scrollTop += b.top - a.top - 40;
  }
  const [strip, step] = [el("steps"), stepButtons[stageOf(level)]!];
  if (strip.scrollWidth > strip.clientWidth) strip.scrollLeft = step.offsetLeft - (strip.clientWidth - step.offsetWidth) / 2;
  if (location.hash.slice(1) !== hashOf()) history.replaceState(null, "", `#${hashOf()}`);
}
function follow(): void {
  const hash = location.hash.slice(1);
  const [id, at = "0"] = hash.split("-");
  const found = PLACES.find((place) => place === id);
  if (hash === "tout") return go(model, level, "all");
  if (hash === "palettes") return go(model, level, "styles");
  if (hash === "themes") return go(model, level, "themes");
  if (hash === "commentaires") return go(model, level, "notes");
  const wanted = at === "libre" ? FREE : Number(at);
  go(found ?? model, found ? (Number.isInteger(wanted) ? wanted : 0) : level);
}
addEventListener("hashchange", follow);
el("view-one").addEventListener("click", () => go(model, level));
el("view-all").addEventListener("click", () => go(model, level, "all"));
el("view-styles").addEventListener("click", () => go(model, level, "styles"));
el("view-themes").addEventListener("click", () => go(model, level, "themes"));
el("view-notes").addEventListener("click", () => go(model, level, "notes"));
el("less").addEventListener("click", () => go(model, level - 1));
el("more").addEventListener("click", () => go(model, level + 1));
el<HTMLInputElement>("slider").addEventListener("input", (event) => go(model, Number((event.target as HTMLInputElement).value)));

// 8. Animation

let frozen = false;
let clock = 0;
let last = performance.now();
let turn = 0;
el("pause").addEventListener("click", () => {
  frozen = !frozen;
  el("pause").setAttribute("aria-pressed", String(frozen));
});
function draw(now: number): void {
  requestAnimationFrame(draw);
  if (!frozen) clock += Math.min(100, now - last);
  last = now;
  if (view === "one") {
    const scale = bigScale();
    drawFitted(big, model, stageOf(level), clock, scale, pan);
    const { x, y, frame, ratio } = placeIn(big, model, scale, pan);
    comments.movePins((spot) => [(x + (spot.x - frame.left) * scale) / ratio, (y + (spot.y - frame.top) * scale) / ratio]);
  }
  if (view === "styles") {
    for (const { canvas, style } of cards) {
      const { width, height, frame, ratio } = placeIn(canvas, model, null);
      const whole = Math.floor(Math.min(width / frame.width, height / frame.height));
      drawFitted(canvas, model, stageOf(level), clock, ratio < 2 && whole ? whole : null, undefined, style);
    }
  }
  const visible = [...thumbs.values()].filter((thumb) => thumb.visible);
  const started = performance.now();
  for (let i = 0; i < visible.length && performance.now() - started < THUMBS_BUDGET_MS; i++) {
    const thumb = visible[turn++ % visible.length]!;
    drawFitted(thumb.canvas, thumb.model, thumb.stage, clock, null);
  }
}
follow();
requestAnimationFrame(draw);
