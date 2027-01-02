import * as Phaser from "phaser";
import "./style.css";
import { isAttraction, MAX_POINTS, MIN_LEVEL, pointsOf, priceOf, resaleValueOf, TRAITS, upgradePriceOf, type ModelId } from "../core/catalog.ts";
import type { Command, Result } from "../core/commands.ts";
import { debuffsOf } from "../core/debuffs.ts";
import { seatsOf } from "../core/effects.ts";
import { pearlStageOf, RIPE_MS } from "../core/pearls.ts";
import { goalOf, goalProgressOf, pendingGoalsOf } from "../core/goals.ts";
import { closureOf } from "../core/places.ts";
import { overallRatingOf } from "../core/reputation.ts";
import { SaveError } from "../core/save.ts";
import { canStartSeason, themedVisitorsOf } from "../core/season.ts";
import { GameSession } from "../core/session.ts";
import { TICKS_PER_DAY, type Speed } from "../core/state.ts";
import { resultOf } from "../core/stats.ts";
import { MIN_AWAY_MS } from "../core/systems/absence.ts";
import { helpNeededBy } from "../core/systems/maintenance.ts";
import { entryPriceOf } from "../core/systems/visitors.ts";
import { currentWeatherOf } from "../core/weather.ts";
import { closures, describeCard, describeEvent, describeGoal, formatEuros, formatMoneyShort, hintGoal, models, nameDebuff, refusals, saveProblems, traits, viewSeason, weathers } from "../text/fr.ts";
import { project } from "./art/geometry.ts";
import { fillStars, makeStars } from "../admin/pearls.ts";
import { prepareBuffBar, renderBuffBar } from "./buffbar.ts";
import { Calm, type QueueSize } from "./calm.ts";
import { Viewpoint } from "./camera.ts";
import { OYSTER_SPOT } from "./oyster.ts";
import { prepareGesture } from "./gesture.ts";
import { prepareGreeting, renderGreeting } from "./greeting.ts";
import { MAP } from "./layout.ts";
import { canLaunch, isMenuOpen, openMenu, prepareMenu, renderAlert, renderMenu } from "./menu.ts";
import { fillPictures, showPicture } from "./pictures.ts";
import { centerOf, ParkScene } from "./scene.ts";
import { prepareShop, renderShop, showCategory } from "./shop.ts";
import { loadPictures } from "./sprites.ts";
import { announceTrophy } from "./trophy.ts";

const STORAGE_KEY = "thewaterparc.jeu";
const LAST_SEEN_KEY = "thewaterparc.jeu.derniereVisite";
const MAX_FRAME_MS = 250;
/** Temps entre deux journées. */
const NIGHT_MS = 700;
const MESSAGE_MS = 5_000;
/** La seule vitesse du jeu : une journée dure 45 secondes. Les autres restent au panneau admin et à la console. */
const PLAY_SPEED: Speed = 0.125;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function setText(id: string, text: string): void {
  const node = el(id);
  if (node.textContent !== text) node.textContent = text;
}

let lastSeen = Date.now();
let session!: GameSession;
/** Le joueur fait tourner le parc : les journées s'enchaînent. */
let running = false;
let nightMs = 0;
let selected: ModelId | null = null;
let messageUntil = 0;
/** La vente se confirme par un second appui. */
let sellAsked = false;
const calm = new Calm();
/** Change à chaque partie commencée ou chargée. */
let gameNumber = 0;
let justCameBack = false;

function say(text: string): void {
  setText("message", text);
  el("message").classList.remove("gone");
  messageUntil = performance.now() + MESSAGE_MS;
}

function use(next: GameSession): void {
  session = next;
  calm.clear();
  gameNumber += 1;
  const { clock, history } = session.state;
  // Une partie neuve, ou gardée avec une autre vitesse, prend celle du jeu. Une pause reste une pause.
  if (clock.speed !== 0) session.dispatch({ type: "setSpeed", speed: PLAY_SPEED });
  running = clock.speed !== 0 && (clock.phase === "open" || history.length > 0);
  session.on((event) => {
    if (["goalReached", "buffStarted", "buffLost", "closed", "cameBack", "animationReady", "animationStarted", "seasonReady"].includes(event.type)) say(describeEvent(event));
    // Devant le menu, l'annonce s'écrit au bas du menu.
    if (event.type === "pearlPicked" || event.type === "pearlLost") (isMenuOpen() ? (text: string) => setText("menu-message", text) : say)(describeEvent(event));
    if (event.type === "starAdded") {
      scene.celebrate(event.model);
      if (isMenuOpen()) setText("menu-message", describeEvent(event));
    }
    if (event.type === "achievementReached") announceTrophy(event, () => next.state);
    if (event.type === "built" || event.type === "upgraded") scene.celebrate(event.model);
    if (event.type === "seasonStarted") openPark(describeEvent(event));
    if (event.type === "tipCaught") scene.pickUpTip();
    // Trop rare pour se perdre si la page se ferme juste après.
    if ((event.type === "tipOffered" || event.type === "tipCaught") && event.golden) queueMicrotask(store);
    if (event.type === "animationStarted") scene.startAnimation(event.kind);
    // Au retour d'une absence, ses gains sont annoncés juste avant.
    if (event.type === "trainingEnded" || event.type === "pearlRipe") say([justCameBack ? el("message").textContent : "", describeEvent(event)].filter(Boolean).join(" "));
    if (event.type === "dayEnded" || event.type === "trainingEnded" || event.type === "pearlRipe") store();
  });
}

/** Le parc vient d'être remplacé par un autre : l'affichage repart avec lui. */
function openPark(message: string): void {
  calm.clear();
  gameNumber += 1;
  running = false;
  scene.settle();
  select(null);
  menu.close();
  // Après les annonces que cette ouverture peut donner : c'est la nouvelle à lire.
  queueMicrotask(() => say(message));
}

function store(): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, session.save());
    localStorage.setItem(LAST_SEEN_KEY, String(lastSeen));
    return true;
  } catch {
    // Stockage interdit par le navigateur : la partie continue sans sauvegarde.
    return false;
  }
}

function restore(): GameSession {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text !== null) {
      const restored = GameSession.load(text);
      const seen = Number(localStorage.getItem(LAST_SEEN_KEY));
      if (seen > 0) lastSeen = seen;
      return restored;
    }
  } catch (error) {
    if (error instanceof SaveError) say(`${saveProblems[error.problem]} Une nouvelle partie commence.`);
  }
  return newGame();
}

const newGame = () => GameSession.create(Math.floor(Math.random() * 2 ** 32));

function report(result: Result, success: string): void {
  if (result.ok) store();
  if (!result.ok) say(refusals[result.reason]);
  else if (success) say(success);
}

const canOpen = () => {
  const { buildings } = session.state;
  return buildings.some(({ model }) => model === "changingRooms") && buildings.some(({ model }) => isAttraction(model));
};

function setRunning(on: boolean): void {
  if (on && !canOpen()) return say("Pour ouvrir le parc, il faut des vestiaires et une première attraction.");
  running = on;
  nightMs = Infinity;
  report(session.dispatch({ type: "setSpeed", speed: on ? PLAY_SPEED : 0 }), "");
}

/** Appelé par la scène à chaque image, avant de dessiner. */
function advance(elapsedMs: number): void {
  const awayMs = Date.now() - lastSeen;
  lastSeen = Date.now();
  if (awayMs >= MIN_AWAY_MS) {
    justCameBack = session.comeBack(awayMs) !== null;
    store();
  }
  // L'horloge de l'appareil peut reculer.
  session.passTime(Math.max(0, awayMs));
  justCameBack = false;
  const ms = Math.min(elapsedMs, MAX_FRAME_MS);
  session.advance(ms);
  if (running && session.state.clock.phase !== "open") {
    nightMs += ms;
    if (nightMs >= NIGHT_MS) {
      nightMs = 0;
      const result = session.dispatch({ type: "startDay" });
      if (!result.ok) {
        running = false;
        say(refusals[result.reason]);
      }
    }
  }
  calm.update(session.state);
  render();
}

function render(): void {
  const { state } = session;
  const { clock, finance } = state;
  setText("cash", formatEuros(finance.cashCents));
  const lastDay = clock.phase === "report" ? state.today : state.yesterday;
  const gain = lastDay && resultOf(lastDay);
  setText("gain", gain === null ? "–" : `${gain >= 0 ? "+" : ""}${formatEuros(gain)}`);
  el("gain").classList.toggle("bad", gain !== null && gain < 0);
  setText("price", formatEuros(entryPriceOf(state)));
  setText("present", String(state.visitors.length));
  const rating = overallRatingOf(state);
  setText("rating", rating === null ? "–" : `${rating.toFixed(1).replace(".", ",")}`);
  setText("day", `Jour ${clock.day}`);
  const weather = currentWeatherOf(state);
  setText("weather", weathers[weather]);
  showPicture(el("weather-icon"), weather);
  el<HTMLProgressElement>("clock").value = clock.tick / TICKS_PER_DAY;
  setText("play", running ? "Pause" : clock.phase === "open" ? "Reprendre" : "Ouvrir");

  const goal = pendingGoalsOf(state)[0];
  if (el("goal").hidden !== !goal) el("goal").hidden = !goal;
  if (goal) {
    const { value, target } = goalProgressOf(state, goal);
    setText("goal-label", `Objectif : +${formatMoneyShort(goalOf(goal).rewardCents)}`);
    setText("goal-name", describeGoal(goal));
    setText("goal-hint", hintGoal(goal));
    el("goal-bar").style.width = `${Math.round(100 * Math.min(1, value / target))}%`;
  }
  const { held, leftMs } = state.pearls;
  el("pearls-open").hidden = !state.variables.pearls;
  setText("pearls-count", `${held} perle${held > 1 ? "s" : ""}`);
  el("pearls-bar").style.width = `${Math.floor(100 * (1 - leftMs / RIPE_MS))}%`;
  const season = viewSeason(state);
  const ready = canStartSeason(state);
  el("season-open").hidden = !state.variables.seasons;
  el("season-open").classList.toggle("main", ready);
  setText("season-name", ready ? "Nouvelle saison prête" : season.name);
  setText("season-price", ready ? "" : season.price);
  el("season-bar").style.width = `${Math.floor(100 * season.ratio)}%`;
  if (messageUntil < performance.now()) el("message").classList.add("gone");
  if (selected) renderCard(selected);
  el("animate").classList.toggle("main", canLaunch(state));
  renderShop(state);
  renderBuffBar(state);
  renderGreeting(state, canOpen());
  renderAlert(state);
  if (isMenuOpen()) renderMenu(state, gameNumber);
}

const queueSizes: Record<QueueSize, string> = { none: "Pas de file", short: "Petite file", medium: "File moyenne", long: "Longue file" };

function renderCard(model: ModelId): void {
  const { state } = session;
  const building = state.buildings.find((item) => item.model === model);
  const level = building?.level ?? MIN_LEVEL;
  setText("card-name", building ? `${models[model]}, niv. ${level}` : models[model]);

  const closure = building && closureOf(building);
  const debuffs = building ? (debuffsOf(state).get(building.id) ?? []) : [];
  const crowd = building && calm.crowdOf(building, seatsOf(state, building));
  setText("card-state", !building ? "Emplacement libre" : closure ? `Fermé : ${closures[closure]}` : debuffs[0] ? nameDebuff(debuffs[0]) : crowd?.queue ? `${queueSizes[crowd.size]} : jusqu'à ${crowd.queue}` : "Tout va bien, pas de file");
  el("card-state").classList.toggle("bad", debuffs.length > 0);

  const stars = state.pearls.stars[model] ?? 0;
  setText("card-effect", describeCard(model, stars));
  const starred = building !== undefined && state.variables.pearls;
  if (cardStars.hidden === starred) cardStars.hidden = !starred;
  fillStars(starBox, stars);

  const price = building ? upgradePriceOf(model, level) : priceOf(model);
  setText("col-now", building ? `Niv. ${level}` : "");
  setText("col-then", building ? (price === null ? "" : `Niv. ${level + 1}`) : "À l'achat");
  const fill = (column: "now" | "then", at: number | null) => {
    setText(`${column}-crowd`, at === null || !isAttraction(model) ? "–" : String(themedVisitorsOf(state, model, at)));
    setText(`${column}-seats`, at === null ? "–" : String(seatsOf(state, { model, level: at })));
  };
  fill("now", building ? level : null);
  if (building) setText("now-seats", `${crowd!.using}/${seatsOf(state, building)}`);
  fill("then", building ? (price === null ? null : level + 1) : MIN_LEVEL);

  const buy = el<HTMLButtonElement>("buy");
  setText("buy", price === null ? "Niveau maximum" : `${building ? "Améliorer" : "Acheter"} ${formatMoneyShort(price)}`);
  const affordable = price !== null && price <= state.finance.cashCents;
  if (buy.disabled === affordable) buy.disabled = !affordable;
  const need = building ? helpNeededBy(building) : null;
  setText("help", need === "repair" ? "Réparer" : "Nettoyer");
  const help = el<HTMLButtonElement>("help");
  // La nuit ne dure qu'un instant : le bouton reste allumé entre deux journées.
  const ready = need !== null && (running || state.clock.phase === "open") && state.help.waitTicks === 0;
  if (help.disabled === ready) help.disabled = !ready;
  const sell = el<HTMLButtonElement>("sell");
  setText("sell", building ? `${sellAsked ? "Confirmer la vente :" : "Vendre"} ${formatMoneyShort(resaleValueOf(model, level))}` : "Vendre");
  if (sell.disabled !== !building) sell.disabled = !building;
}

const cardStars = el("card-stars");
const starBox = makeStars();
cardStars.append(starBox, "Ajouter une étoile");
cardStars.addEventListener("click", () => {
  const model = selected;
  openMenu("pearls");
  renderMenu(session.state, gameNumber);
  document.querySelector(`#pearls [data-model="${model}"]`)?.scrollIntoView({ block: "center" });
});

/** Ce qui ne change pas tant que la fiche reste sur le même élément. */
function select(model: ModelId | null, focus = false): void {
  selected = model;
  sellAsked = false;
  el("card").scrollTop = 0;
  scene.select(model);
  el("card").hidden = model === null;
  if (!model) return;
  const points = pointsOf(model);
  el("card-points").replaceChildren(
    ...(points ? TRAITS : []).map((trait) => {
      const item = document.createElement("li");
      const track = document.createElement("i");
      const bar = document.createElement("b");
      item.textContent = traits[trait];
      track.setAttribute("role", "img");
      track.setAttribute("aria-label", `${points![trait]} sur ${MAX_POINTS}`);
      bar.style.width = `${(100 * points![trait]) / MAX_POINTS}%`;
      bar.className = trait;
      track.append(bar);
      item.append(track);
      return item;
    }),
  );
  showPicture(el("card-picture"), model);
  // Choisie dans la boutique, qui reste ouverte ; dans le parc, elle se range.
  if (!focus) showCategory(null);
  if (focus) view.goTo(centerOf(model, session.state.buildings.find((item) => item.model === model)?.level), cardShift());
  renderCard(model);
}

/** La fiche couvre la droite de l'écran et la boutique le bas. À la verticale, tout est en bas. */
const cardShift = (): [number, number] => (innerWidth > 700 ? [140, innerHeight > 480 ? 110 : -26] : [0, 130]);

fillPictures();
prepareShop((model) => select(model, true));
el("play").addEventListener("click", () => setRunning(!running));
el("card-close").addEventListener("click", () => select(null));
el("help").addEventListener("click", () => {
  const building = session.state.buildings.find(({ model }) => model === selected);
  if (building) report(session.dispatch({ type: "help", building: building.id }), `Coup de main : ${models[building.model]}.`);
});
// Un achat réussi se voit dans le parc : seul un refus s'écrit.
el("buy").addEventListener("click", () => {
  if (!selected) return;
  const building = session.state.buildings.find(({ model }) => model === selected);
  if (building) report(session.dispatch({ type: "upgrade", building: building.id }), "");
  else report(session.dispatch({ type: "build", model: selected }), "");
});

el("sell").addEventListener("click", () => {
  const building = session.state.buildings.find(({ model }) => model === selected);
  if (!building) return;
  if (!sellAsked) {
    sellAsked = true;
    return;
  }
  sellAsked = false;
  report(session.dispatch({ type: "sell", building: building.id }), `${models[building.model]} : vente faite.`);
});

const menu = el<HTMLDialogElement>("menu");
const saveText = el<HTMLTextAreaElement>("save-text");
let restartAsked = false;
function askRestart(on: boolean): void {
  restartAsked = on;
  setText("restart", on ? "Effacer et recommencer" : "Nouvelle partie");
}
menu.addEventListener("close", () => askRestart(false));
prepareBuffBar(() => openMenu("buffs"));
el("goal").addEventListener("click", () => openMenu("goals"));
el("season-open").addEventListener("click", () => openMenu("season"));
el("animate").addEventListener("click", () => openMenu("show"));
const act = (command: Command): Result => {
  const result = session.dispatch(command);
  if (result.ok) store();
  return result;
};
const playGesture = prepareGesture(() => session.state, act);
prepareMenu(act, playGesture);
// Sans sauvegarde à chaque clic : elle se fait chaque soir et en quittant le jeu.
prepareGreeting(() => session.state, () => session.dispatch({ type: "greet" }), (count) => scene.crowd.hurry(count), (result) => report(result, ""));
function replaceGame(next: GameSession, message: string): void {
  use(next);
  scene.settle();
  // Le temps passé avant ce chargement n'est pas une absence.
  lastSeen = Date.now();
  select(null);
  store();
  menu.close();
  say(message);
}
el("load").addEventListener("click", () => {
  try {
    replaceGame(GameSession.load(saveText.value), "Partie chargée.");
    saveText.value = "";
  } catch (error) {
    if (!(error instanceof SaveError)) throw error;
    setText("menu-message", saveProblems[error.problem]);
  }
});
el("copy").addEventListener("click", async () => {
  saveText.value = session.save();
  try {
    await navigator.clipboard.writeText(saveText.value);
    setText("menu-message", "Sauvegarde copiée.");
  } catch {
    saveText.select();
    setText("menu-message", "Copie automatique refusée : le texte est sélectionné, copiez-le.");
  }
});
el("restart").addEventListener("click", () => {
  if (!restartAsked) {
    askRestart(true);
    return setText("menu-message", "La partie en cours sera perdue. Touchez encore pour confirmer.");
  }
  replaceGame(newGame(), "Nouvelle partie.");
});

addEventListener("pagehide", store);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) store();
});

const ratio = Math.min(3, Math.max(1, Math.round(devicePixelRatio)));
const [left] = project(0, MAP.d);
const [right] = project(MAP.w, 0);
const [, bottom] = project(MAP.w, MAP.d);
/** Les plus hautes montagnes russes dépassent du terrain, au fond du parc. */
const TOP = -180;
const view = new Viewpoint(ratio, { left, right, top: TOP, bottom });
use(restore());
const scene = new ParkScene(view, () => session.state, advance);
const stage = el("stage");
scene.isFree = (x, y) => stage.contains(document.elementFromPoint(x, y));

/** À l'ouverture, l'huître et le portail sont à l'écran, entre les boutons, sur ordinateur comme sur téléphone. */
function lookAtEntrance(): void {
  view.goTo(project(20, 23), [0, 0], true);
  const oyster = project(OYSTER_SPOT.x + OYSTER_SPOT.w / 2, OYSTER_SPOT.y + OYSTER_SPOT.d / 2);
  const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  const [w, h] = [innerWidth, innerHeight];
  const [x, y] = [((oyster[0] - view.corner[0]) * view.zoom) / ratio, ((oyster[1] - view.corner[1]) * view.zoom) / ratio];
  view.goTo(oyster, [w / 2 - within(x, Math.min(300, 0.47 * w), 0.6 * w), h / 2 - within(y, 0.3 * h, 0.62 * h)], true);
}

loadPictures().then(
  (pictures) => {
    scene.pictures = pictures;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: stage,
      width: innerWidth * ratio,
      height: innerHeight * ratio,
      backgroundColor: "#1f8fa6",
      pixelArt: true,
      banner: false,
      audio: { noAudio: true },
      input: { mouse: false, touch: false, keyboard: false },
      scale: { mode: Phaser.Scale.NONE, zoom: 1 / ratio },
      scene,
    });
    const resize = () => {
      view.resize(innerWidth, innerHeight);
      game.scale.resize(innerWidth * ratio, innerHeight * ratio);
    };
    view.resize(innerWidth, innerHeight);
    lookAtEntrance();
    view.listen(stage, (x, y) => {
      const [wx, wy] = view.toWorld(x, y);
      if (scene.touchesTip(wx, wy)) return report(session.dispatch({ type: "catchTip" }), "");
      if (scene.touchesOyster(wx, wy)) {
        // Mûre, elle se cueille d'un geste. Sinon, le menu dit où elle en est.
        if (pearlStageOf(session.state) === "ripe") return report(session.dispatch({ type: "pickPearl" }), "");
        return openMenu("pearls");
      }
      const model = scene.pick(wx, wy);
      select(model === selected ? null : model);
    });
    game.events.once(Phaser.Core.Events.READY, resize);
    addEventListener("resize", resize);
    game.events.once(Phaser.Core.Events.POST_RENDER, () => el("loading").remove());
  },
  () => setText("loading", "Les dessins du parc n'ont pas pu s'ouvrir. Rechargez la page."),
);

// Le code du panneau n'entre pas dans la version normale du jeu.
if (__ADMIN__) {
  import("./panel.ts").then(({ preparePanel }) =>
    preparePanel({
      session: () => session,
      store,
      replaceGame,
      playGesture,
      openTraining: () => openMenu("staff"),
      closeMenu: () => menu.close(),
      look: (model) => {
        select(null);
        view.goTo(centerOf(model, session.state.buildings.find((item) => item.model === model)?.level), innerWidth > 700 ? [-200, 0] : [0, 200]);
      },
    }),
  );
}
