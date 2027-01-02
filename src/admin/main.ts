import balance from "../catalog/balance.json" with { type: "json" };
import {
  ATTRACTIONS,
  isAttraction,
  MIN_LEVEL,
  NEEDS,
  priceOf,
  resaleValueOf,
  SERVICES,
  TOP_LEVEL,
  upgradePriceOf,
  pointsOf,
  TRAITS,
  MAX_POINTS,
  type Trait,
  type ModelId,
} from "../core/catalog.ts";
import { currentWageOf, wagesOf } from "../core/costs.ts";
import { debuffsOf, type Debuff } from "../core/debuffs.ts";
import { closureOf, latestReportOf, reportOf, worstPlaceOf } from "../core/places.ts";
import { busyPercentOf, staffAdviceOf } from "../core/staffing.ts";
import { JOBS, type Job } from "../core/staff.ts";
import { activeBuffsOf } from "../core/buffs.ts";
import { tiersReachedOf, type AchievementId } from "../core/achievements.ts";
import { currentWeatherOf, WEATHERS } from "../core/weather.ts";
import { animationOf, ANIMATIONS, CHARGE_TICKS, isAnimationReady } from "../core/animations.ts";
import { nextGreetingOf } from "../core/greeting.ts";
import { GOALS, goalOf, goalProgressOf, pendingGoalsOf, type GoalId } from "../core/goals.ts";
import { nextPurchaseOf } from "../core/next.ts";
import type { Result } from "../core/commands.ts";
import type { AwayReport } from "../core/events.ts";
import { isSeed } from "../core/lib/random.ts";
import { SaveError } from "../core/save.ts";
import { GameSession } from "../core/session.ts";
import { COMPLAINTS, TICKS_PER_DAY, VARIABLES, type Speed, type Variable } from "../core/state.ts";
import { overallRatingOf } from "../core/reputation.ts";
import { incomeOf, resultOf, occupancyOf, summarizeVisitors } from "../core/stats.ts";
import { helpNeededBy } from "../core/systems/maintenance.ts";
import { MIN_AWAY_MS } from "../core/systems/absence.ts";
import { trendsOf, type Trend } from "../core/trends.ts";
import { attendanceOf, entryPriceOf, expectedVisitors } from "../core/systems/visitors.ts";
import {
  animations,
  complaintNames,
  complaints,
  describeAbsence,
  describeActivity,
  describeAdvice,
  describeAnimation,
  describeCharge,
  describeCondition,
  describeDebuff,
  describeTraining,
  describeEffect,
  viewOyster,
  describeNextWeather,
  describeWeather,
  describeTiers,
  weathers,
  traits,
  describeEvent,
  describeGoal,
  describeGoalProgress,
  describeNextPurchase,
  describeReputation,
  describeRewards,
  describeWork,
  formatEuros,
  formatMoneyShort as formatMoney,
  formatOverallRating,
  formatClock,
  formatWait,
  jobs,
  nameDebuff,
  models,
  parseMoney,
  phases,
  placeRows,
  refusals,
  saveProblems,
  summarizeAchievements,
  summarizePlace,
  variables,
} from "../text/fr.ts";
import { prepareAchievements, renderAchievements } from "./achievements.ts";
import { GESTURE_TRIES } from "../core/training.ts";
import { prepareBuffs, renderBuffs } from "./buffs.ts";
import { seasonBestOf, seasonTargetOf, themedVisitorsOf } from "../core/season.ts";
import { seatsOf } from "../core/effects.ts";
import { preparePearls, renderPearls } from "./pearls.ts";
import { prepareSeason, renderSeason } from "./season.ts";
import { prepareTraining, renderTraining } from "./training.ts";
import { prepareHistory, renderHistory } from "./history.ts";
import { parameterSections } from "./parameters.ts";

const STORAGE_KEY = "thewaterparc.partie";
/** Heure de la dernière image jouée : au retour, elle donne la durée de l'absence. */
const LAST_SEEN_KEY = "thewaterparc.derniereVisite";
const LOG_LENGTH = 100;
/** Après un gel de l'onglet, on ne rattrape pas le temps perdu. */
const MAX_FRAME_MS = 250;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const setText = (id: string, text: string) => {
  const node = el(id);
  if (node.textContent === text) return;
  node.textContent = text;
  // Un texte coupé faute de place reste lisible au survol.
  if (node.classList.contains("cut")) node.title = text;
};

let session: GameSession;
let lastSeen = Date.now();
/** Objectifs et succès atteints, buffs gagnés ou perdus depuis le dernier message affiché. */
let news: { goals: { goal: GoalId; rewardCents: number }[]; tiers: { achievement: AchievementId; tier: number }[]; buffs: string[] } = { goals: [], tiers: [], buffs: [] };
function takeNews(): string {
  const text = [describeRewards(news.goals), describeTiers(news.tiers), ...news.buffs].filter(Boolean).join(" ");
  news = { goals: [], tiers: [], buffs: [] };
  return text;
}
/** Change à chaque partie commencée ou chargée. */
let gameNumber = 0;
/** En mode auto, le jour suivant part tout seul après un court temps pour lire le bilan. */
const AUTO_DELAY_MS = 1_000;
let auto = false;
/** Éléments dont le détail est ouvert : la liste peut être refaite sans les refermer. */
const openPlaces = new Set<number>();
let autoWaitMs = 0;

function use(next: GameSession): void {
  session = next;
  fillShops();
  gameNumber += 1;
  openPlaces.clear();
  takeNews();
  el("away").hidden = true;
  setAuto(false);
  session.on((event) => {
    // Le joueur accueille plusieurs fois par seconde : le journal garde le reste.
    if (event.type !== "greeted") log(describeEvent(event));
    if (event.type === "goalReached") news.goals.push(event);
    if (event.type === "achievementReached") news.tiers.push(event);
    if (event.type === "buffStarted" || event.type === "buffLost") news.buffs.push(describeEvent(event));
    if (["pearlRipe", "pearlPicked", "pearlLost", "starAdded"].includes(event.type)) news.buffs.push(describeEvent(event));
    if (event.type === "seasonReady") news.buffs.push(describeEvent(event));
    if (event.type === "seasonStarted") {
      fillShops();
      gameNumber += 1;
      openPlaces.clear();
      setAuto(false);
    }
    if (event.type === "cameBack") showAbsence(event.report);
    if (event.type === "dayEnded") store();
  });
  render();
}

function setAuto(on: boolean): void {
  auto = on;
  // Au clic, le premier jour part tout de suite.
  autoWaitMs = AUTO_DELAY_MS;
  el("auto").setAttribute("aria-pressed", String(on));
}

/** Appelé à chaque image. La pause arrête aussi le mode auto entre deux jours. */
function runAuto(elapsedMs: number): void {
  const { phase, speed } = session.state.clock;
  if (!auto || speed === 0) return;
  if (phase === "open") {
    autoWaitMs = 0;
    return;
  }
  autoWaitMs += elapsedMs;
  if (autoWaitMs < AUTO_DELAY_MS / Math.max(1, speed)) return;
  const result = session.dispatch({ type: "startDay" });
  if (result.ok) return;
  setAuto(false);
  report(result, "");
}

function render(): void {
  const { clock, finance } = session.state;
  setText("day", String(clock.day));
  setText("phase", clock.phase === "open" && clock.speed === 0 ? "En pause" : phases[clock.phase]);
  setText("cash", formatMoney(finance.cashCents));
  setText("price", formatMoney(entryPriceOf(session.state)));
  setText("weather-label", session.state.clock.phase === "report" ? "Météo demain" : "Météo");
  setText("weather", weathers[currentWeatherOf(session.state)]);
  setText("next-weather", session.state.variables.weather ? describeNextWeather(session.state.weather) : "aucune");
  setText("clock", `${formatClock(clock.tick)} / ${formatClock(TICKS_PER_DAY)}`);
  el<HTMLProgressElement>("progress").value = clock.tick / TICKS_PER_DAY;

  const start = el<HTMLButtonElement>("start");
  start.disabled = clock.phase === "open";
  setText("start", clock.phase === "report" ? `Lancer le jour ${clock.day + 1}` : `Lancer le jour ${clock.day}`);
  el<HTMLButtonElement>("finish").disabled = clock.phase !== "open";
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === clock.speed));
  }
  setText("daily-cost", formatMoney(wagesOf(session.state)));
  setText("present", String(session.state.visitors.length));
  renderNext();
  renderGoals();
  setText("achievements-line", `Succès : ${summarizeAchievements(session.state)}`);
  if (!el("panel-achievements").hidden) renderAchievements(session.state, el("achievements-summary"));
  renderStaff();
  renderTraining(session.state);
  renderSeason(session.state);
  renderPearls(session.state);
  renderWeather();
  renderActions();
  renderBuffs(session.state, el("buffs-count"));
  renderPark();
  renderAffordable();
  renderOccupancy();
  renderPlaces();
  renderVisitors();
  renderVariables();
  renderParameters();
  renderHistory(session.state.history, gameNumber);
  if (el<HTMLDetailsElement>("raw-details").open) setText("raw", JSON.stringify(session.state, null, 2));
}

function renderNext(): void {
  const next = nextPurchaseOf(session.state);
  el("next").hidden = !next;
  if (!next) return;
  const { name, delay, affordable } = describeNextPurchase(next);
  setText("next-name", name);
  el("next-title").title = name;
  setText("next-delay", delay);
  setText("next-affordable", affordable);
  el<HTMLProgressElement>("next-bar").value = 1 - next.missingCents / next.priceCents;
}

/** Les premiers objectifs suffisent : trop de buts à la fois n'en font plus un. */
const SHOWN_GOALS = 3;
let shownGoals = "";

/** Appelé à chaque image : les lignes ne sont refaites que si la liste change. */
function renderGoals(): void {
  const pending = pendingGoalsOf(session.state);
  const shown = pending.slice(0, SHOWN_GOALS);
  setText("goals-count", pending.length === 0 ? "tous atteints" : `${GOALS.length - pending.length} atteints sur ${GOALS.length}`);
  const signature = shown.join();
  if (signature !== shownGoals) {
    shownGoals = signature;
    el("goals").replaceChildren(...shown.map(goalRow));
    el("goals").classList.toggle("pending", shown.length > 0);
  }
  for (const id of shown) {
    const { value, target } = goalProgressOf(session.state, id);
    el<HTMLProgressElement>(`goal-bar-${id}`).value = value / target;
    setText(`goal-text-${id}`, describeGoalProgress(session.state, id));
  }
}

function goalRow(id: GoalId): HTMLLIElement {
  const bar = document.createElement("progress");
  bar.id = `goal-bar-${id}`;
  bar.setAttribute("aria-label", `Avancement : ${describeGoal(id)}`);
  const reward = document.createElement("strong");
  reward.textContent = `+${formatMoney(goalOf(id).rewardCents)}`;
  const name = document.createElement("strong");
  name.className = "cut";
  name.textContent = describeGoal(id);
  name.title = name.textContent;
  const text = document.createElement("span");
  text.id = `goal-text-${id}`;
  const row = document.createElement("li");
  row.append(name, reward, bar, text);
  return row;
}

function showAbsence(report: AwayReport): void {
  setText("away-text", describeAbsence(report));
  el("away").hidden = false;
}

/** Prix d'entrée du parc une fois cet élément amélioré. */
const entryPriceAfter = (id: number) =>
  entryPriceOf({
    ...session.state,
    buildings: session.state.buildings.map((building) =>
      building.id === id ? { ...building, level: building.level + 1 } : building,
    ),
  });

const describeStats = (model: ModelId, level: number) => {
  const attracted = isAttraction(model) ? `attire ${themedVisitorsOf(session.state, model, level)} · ` : "";
  return `${attracted}${seatsOf(session.state, { model, level })} places`;
};

function button(key: string, text: string, purpose: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement("button");
  node.dataset.key = key;
  node.textContent = text;
  node.title = purpose;
  node.dataset.purpose = purpose;
  node.setAttribute("aria-label", `${purpose}, ${text}`);
  node.addEventListener("click", onClick);
  return node;
}

function itemRow(title: string, details: string, buttons: HTMLElement[]): HTMLLIElement {
  const row = document.createElement("li");
  const words = document.createElement("div");
  const name = document.createElement("strong");
  const info = document.createElement("span");
  const actions = document.createElement("div");
  name.textContent = title;
  info.textContent = details;
  words.append(name, info);
  actions.className = "row";
  actions.append(...buttons);
  row.append(words, actions);
  return row;
}

function prepareActions(): void {
  const row = (id: string, title: string, details: string, text: string, onClick: () => void) => {
    const item = itemRow(title, details, [button(id, text, title, onClick)]);
    item.querySelector("span")!.className = "cut";
    item.querySelector("span")!.title = details;
    return item;
  };
  const tip = row("catch-tip", "Pourboire", "", "Attraper", () => report(session.dispatch({ type: "catchTip" }), "Pourboire attrapé !"));
  tip.querySelector("span")!.id = "tip-text";
  const greeting = row("greet", "Accueil à l'entrée", "", "Accueillir", () => report(session.dispatch({ type: "greet" }), ""));
  greeting.querySelector("span")!.id = "greeting-text";
  el("actions").append(
    ...ANIMATIONS.map((kind) =>
      row(`launch-${kind}`, animations[kind], describeAnimation(kind), "Lancer", () =>
        report(session.dispatch({ type: "launchAnimation", kind }), `${animations[kind]} : ${describeAnimation(kind)}.`),
      ),
    ),
    tip,
    greeting,
  );
  el("charge-animations").addEventListener("click", () => report(session.admin({ type: "chargeAnimations" }), "La jauge est pleine."));
  el("offer-tip").addEventListener("click", () => report(session.admin({ type: "offerTip" }), "Un pourboire est apparu."));
  el("offer-golden").addEventListener("click", () => report(session.admin({ type: "offerTip", golden: true }), "Un pourboire doré est apparu."));
}

function prepareWeather(): void {
  el("weather-choice").append(
    ...WEATHERS.map((kind) =>
      button(`weather-${kind}`, weathers[kind], `${weathers[kind]} : ${describeWeather(kind)}`, () =>
        report(session.admin({ type: "setWeather", kind }), `${weathers[kind]} : ${describeWeather(kind)}.`),
      ),
    ),
  );
}

/** Le soir, la météo affichée est déjà celle du lendemain. */
function renderWeather(): void {
  const current = currentWeatherOf(session.state);
  const effect = describeWeather(current);
  setText("weather-effect", `${session.state.clock.phase === "report" ? "Demain" : "Aujourd'hui"} : ${effect}`);
  el("weather-effect").title = effect;
  for (const kind of WEATHERS) {
    const node = document.querySelector<HTMLButtonElement>(`[data-key="weather-${kind}"]`)!;
    node.setAttribute("aria-pressed", String(kind === current));
    node.disabled = !session.state.variables.weather;
  }
}

function renderActions(): void {
  const { animations: gauge, tips, greeting, buildings } = session.state;
  const { running } = gauge;
  setText(
    "animation-status",
    running
      ? `${animations[running.kind]} en cours, ${percentLeft(running.ticksLeft, animationOf(running.kind).days * TICKS_PER_DAY)}`
      : `animation ${describeCharge(CHARGE_TICKS - gauge.chargeTicks)}`,
  );
  el<HTMLProgressElement>("animation-bar").value = Math.min(1, gauge.chargeTicks / CHARGE_TICKS);
  const canLaunch = isAnimationReady(session.state) && buildings.some(({ model }) => isAttraction(model));
  for (const kind of ANIMATIONS) document.querySelector<HTMLButtonElement>(`[data-key="launch-${kind}"]`)!.disabled = !canLaunch;
  const catching = document.querySelector<HTMLButtonElement>('[data-key="catch-tip"]')!;
  catching.disabled = !tips.offered;
  catching.classList.toggle("main", tips.offered !== null);
  setText("tip-text", tips.offered ? `+${formatMoney(tips.offered.cents)}, ${tips.offered.golden ? "doré, il vous attend" : `disparaît dans ${formatWait(tips.offered.ticksLeft)}`}` : "Un visiteur content en laisse parfois un");
  document.querySelector<HTMLButtonElement>('[data-key="greet"]')!.disabled = greeting.waiting === 0;
  const { cents, family } = nextGreetingOf(session.state);
  setText("greeting-text", `${greeting.waiting} en file, +${formatMoney(cents)}${family ? " (famille)" : ""}`);
}

const percentLeft = (left: number, total: number) => `encore ${Math.ceil((100 * left) / total)} %`;

function prepareStaff(): void {
  const change = (type: "hire" | "fire", job: Job) => {
    const result = session.dispatch({ type, job });
    report(result, `${jobs[job].many} : ${session.state.staff[job]}.`);
  };
  el("staff").append(
    ...JOBS.map((job) => {
      const row = itemRow("", "", [
        button(`fire-${job}`, "−", `Renvoyer : ${jobs[job].one}`, () => change("fire", job)),
        button(`hire-${job}`, "+", `Embaucher : ${jobs[job].one}`, () => change("hire", job)),
      ]);
      row.title = `${jobs[job].one} : ${jobs[job].role}`;
      row.querySelector("strong")!.id = `staff-name-${job}`;
      row.querySelector("span")!.id = `staff-info-${job}`;
      row.querySelector("span")!.className = "cut";
      const advice = document.createElement("span");
      advice.id = `staff-advice-${job}`;
      row.firstElementChild!.append(advice);
      return row;
    }),
  );
}

function renderStaff(): void {
  const { state } = session;
  const { attracted } = attendanceOf(state);
  const advice = staffAdviceOf(state);
  setText("wages", `salaires ${formatMoney(wagesOf(state))}/j`);
  for (const job of JOBS) {
    const guarded = `${attracted.filter((item) => item.guarded).length} sur ${attracted.length} surveillées`;
    const work = job === "lifeguard" ? (state.variables.lifeguards ? guarded : "") : describeWork(busyPercentOf(state, job));
    setText(`staff-name-${job}`, `${jobs[job].many} : ${state.staff[job]}`);
    setText(`staff-info-${job}`, [`${formatMoney(currentWageOf(state, job))}/j`, work].filter(Boolean).join(" · "));
    const found = advice.find((item) => item.job === job);
    const node = el(`staff-advice-${job}`);
    node.className = `cut advice ${found?.change === 1 ? "down" : ""}`;
    setText(node.id, found ? describeAdvice(found) : "Rien à signaler");
    document.querySelector<HTMLButtonElement>(`[data-key="fire-${job}"]`)!.disabled = state.staff[job] === 0;
  }
}

const cashLeft = () => `Trésorerie : ${formatMoney(session.state.finance.cashCents)}.`;

function fillShop(id: string, list: readonly ModelId[]): void {
  el(id).replaceChildren(
    ...list.map((model) => {
      const row = itemRow(models[model], describeStats(model, MIN_LEVEL), [
        button(`build-${model}`, formatMoney(priceOf(model)), `Acheter : ${models[model]}`, () =>
          report(session.dispatch({ type: "build", model }), `${models[model]} : achat fait. ${cashLeft()}`),
        ),
      ]);
      const points = pointsOf(model);
      if (points) row.append(profileOf(points, describeEffect(model)));
      return row;
    }),
  );
}

/** À refaire quand la partie change : le thème d'une saison change les visiteurs attirés. */
function fillShops(): void {
  fillShop("shop-attractions", ATTRACTIONS);
  fillShop("shop-services", SERVICES);
}

/** Les points d'une attraction, de 1 à 5 pastilles chacun, puis son effet unique. */
function profileOf(points: Record<Trait, number>, effect: string): HTMLElement {
  const profile = document.createElement("div");
  profile.className = "profile";
  for (const trait of TRAITS) {
    const item = document.createElement("span");
    const dots = document.createElement("i");
    dots.setAttribute("role", "img");
    dots.setAttribute("aria-label", `${points[trait]} sur ${MAX_POINTS}`);
    dots.style.setProperty("--points", String(points[trait]));
    item.append(traits[trait], dots);
    profile.append(item);
  }
  const text = document.createElement("span");
  text.className = "cut";
  text.textContent = effect;
  text.title = effect;
  profile.append(text);
  return profile;
}

/** Dans la boutique, le nom des éléments déjà présents dans le parc change de couleur. */
function markOwned(): void {
  for (const model of [...ATTRACTIONS, ...SERVICES]) {
    const name = document.querySelector(`[data-key="build-${model}"]`)?.closest("li")?.querySelector("strong");
    if (!name) continue;
    const owned = session.state.buildings.some((building) => building.model === model);
    name.className = owned ? "owned" : "";
    name.textContent = owned ? `${models[model]} ✓` : models[model];
    name.title = owned ? "Déjà dans votre parc" : "";
  }
}

let shownPark = "";
let shownParameters = "";

function renderParameters(): void {
  const { animations, buildings, goals, history, staff, variables: switches } = session.state;
  const panel = el("panel-parameters");
  if (panel.hidden) return;
  const signature = JSON.stringify([buildings.map(({ id, level }) => [id, level]), staff, switches.reputation, switches.lifeguards, currentWeatherOf(session.state), history.length, goals.length, tiersReachedOf(session.state), session.state.buffs.days, switches.buffs, session.state.training.points, switches.training, session.state.pearls.held, session.state.pearls.stars, switches.pearls, animations.running?.kind, gameNumber]);
  if (signature === shownParameters) return;
  shownParameters = signature;
  panel.replaceChildren(...parameterSections(session.state));
}

/** Appelé à chaque image : la liste n'est refaite que si le parc a changé. */
function renderPark(): void {
  const { buildings } = session.state;
  const signature = JSON.stringify([gameNumber, buildings.map(({ id, level }) => [id, level])]);
  if (signature === shownPark) return;
  shownPark = signature;

  const rows = buildings.map(({ id, model, level }) => {
    const title = `${models[model]} · niv. ${level}`;
    const price = upgradePriceOf(model, level);
    const buttons = [
      button(`sell-${id}`, `Vendre ${formatMoney(resaleValueOf(model, level))}`, `Vendre ${models[model]}`, () =>
        report(session.dispatch({ type: "sell", building: id }), `${models[model]} : vente faite. ${cashLeft()}`),
      ),
    ];
    let details = "niveau maximum";
    if (price !== null) {
      const entry = level < TOP_LEVEL || !isAttraction(model) ? "" : ` · entrée +${formatMoney(entryPriceAfter(id) - entryPriceOf(session.state))}`;
      details = `niv. ${level + 1} : ${describeStats(model, level + 1)}${entry}`;
      buttons.unshift(
        button(`upgrade-${id}`, `Améliorer ${formatMoney(price)}`, `Améliorer ${models[model]}`, () =>
          report(
            session.dispatch({ type: "upgrade", building: id }),
            `${models[model]} : niveau ${level + 1}. ${cashLeft()}`,
          ),
        ),
      );
    }
    const row = itemRow(title, isAttraction(model) ? `attire ${themedVisitorsOf(session.state, model, level)}` : details, buttons);
    if (isAttraction(model)) {
      // Trop long pour tenir à côté des boutons.
      const next = document.createElement("span");
      next.className = "next-level";
      next.textContent = details;
      next.title = details;
      row.append(next);
    }
    const live = document.createElement("span");
    live.id = `occupancy-${id}`;
    live.className = "cut";
    const condition = document.createElement("span");
    condition.id = `condition-${id}`;
    condition.className = "cut";
    const debuffs = document.createElement("div");
    debuffs.id = `debuffs-${id}`;
    debuffs.className = "debuffs";
    const name = row.querySelector("strong")!;
    name.title = describeEffect(model, session.state.pearls.stars[model]);
    name.after(live, condition);
    const upkeep = document.createElement("div");
    upkeep.className = "upkeep";
    upkeep.append(
      debuffs,
      button(`help-${id}`, "Nettoyer", `Coup de main : ${models[model]}`, () =>
        report(session.dispatch({ type: "help", building: id }), `Coup de main : ${models[model]}.`),
      ),
    );
    row.append(upkeep, placeDetails(id, model));
    return row;
  });

  const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  el("park").replaceChildren(...rows);
  if (focused) document.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus();
  el("park-empty").hidden = buildings.length > 0;
  markOwned();
}

/** Détail d'un élément : une ligne par mesure, la journée en cours et la veille. */
function placeDetails(id: number, model: ModelId): HTMLElement {
  const details = document.createElement("details");
  details.className = "place";
  details.open = openPlaces.has(id);
  details.addEventListener("toggle", () => {
    if (!details.isConnected) return;
    if (details.open) openPlaces.add(id);
    else openPlaces.delete(id);
  });
  const summary = document.createElement("summary");
  const text = document.createElement("span");
  text.id = `place-${id}`;
  summary.append(text);
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  for (const title of ["", "Aujourd'hui", "Hier"]) {
    const cell = document.createElement("th");
    cell.textContent = title;
    head.append(cell);
  }
  const body = table.createTBody();
  placeRows.forEach(({ label, hint }, i) => {
    const row = body.insertRow();
    row.title = hint;
    row.insertCell().textContent = label;
    row.insertCell().id = `place-${id}-${i}-today`;
    row.insertCell().id = `place-${id}-${i}-yesterday`;
  });
  const tests = document.createElement("div");
  tests.className = "tests";
  const test = (type: "soil" | "breakDown", text: string, purpose: string) =>
    button(`${type}-${id}`, text, `${purpose} ${models[model]}`, () => report(session.admin({ type, building: id }), `${models[model]} : fermé.`));
  tests.append(test("soil", "Salir (test)", "Rendre trop sale :"), ...(isAttraction(model) ? [test("breakDown", "Panne (test)", "Mettre en panne :")] : []));
  details.append(summary, table, tests);
  return details;
}

const STATUS_COLORS = { blocked: "down", busy: "busy", smooth: "", quiet: "" } as const;

function renderPlaces(): void {
  const { state } = session;
  for (const building of state.buildings) {
    const { id } = building;
    const latest = latestReportOf(state, building);
    setText(`place-${id}`, latest ? summarizePlace(latest) : "Détails");
    el(`place-${id}`).className = latest ? STATUS_COLORS[latest.status] : "";
    if (!openPlaces.has(id)) continue;
    const today = reportOf(state, state.today, building);
    const yesterday = reportOf(state, state.yesterday, building);
    placeRows.forEach(({ value }, i) => {
      setText(`place-${id}-${i}-today`, today ? value(today) : "–");
      setText(`place-${id}-${i}-yesterday`, yesterday ? value(yesterday) : "–");
    });
  }
  const worst = worstPlaceOf(state);
  el("worst-place").classList.toggle("down", worst !== null);
  setText(
    "worst-place",
    worst
      ? `Bloquant : ${models[worst.building.model]}, ${formatWait(worst.report.averageWaitTicks)} d'attente`
      : "Aucun point bloquant",
  );
}

/** Une étiquette par malus, rouge si l'élément est fermé. Refaites seulement quand elles changent. */
function renderDebuffs(id: number, debuffs: Debuff[]): void {
  const box = el(`debuffs-${id}`);
  const signature = JSON.stringify(debuffs);
  if (box.dataset.shown === signature) return;
  box.dataset.shown = signature;
  box.replaceChildren(
    ...debuffs.map((debuff) => {
      const tag = document.createElement("b");
      if (debuff.kind === "broken" || debuff.kind === "tooDirty") tag.className = "closed";
      tag.textContent = nameDebuff(debuff);
      tag.title = describeDebuff(debuff);
      return tag;
    }),
  );
  if (debuffs.length === 0) box.textContent = "Aucun malus";
}

function renderConditions(): void {
  const { buildings } = session.state;
  const debuffs = debuffsOf(session.state);
  for (const building of buildings) {
    const { id, model } = building;
    setText(`condition-${id}`, describeCondition(building, isAttraction(model)));
    renderDebuffs(id, debuffs.get(id) ?? []);
    const need = helpNeededBy(building);
    const help = document.querySelector<HTMLButtonElement>(`[data-key="help-${id}"]`)!;
    if (need) help.textContent = need === "repair" ? "Réparer" : "Nettoyer";
    help.disabled = !need || session.state.clock.phase !== "open" || session.state.help.waitTicks > 0;
  }
  const closed = buildings.filter(closureOf);
  el("closed-places").classList.toggle("down", closed.length > 0);
  const names = closed.map(({ model }) => models[model]).join(", ");
  setText("closed-places", names ? `Fermé : ${names}` : "Rien de fermé");
}

/** Un achat ou une amélioration trop cher est grisé. Au survol, le bouton dit ce qui manque. */
function renderAffordable(): void {
  const { buildings, finance } = session.state;
  const owned = new Set(buildings.map(({ model }) => model));
  const catalog = [...ATTRACTIONS, ...SERVICES];
  for (const model of catalog) {
    const node = document.querySelector<HTMLButtonElement>(`[data-key="build-${model}"]`)!;
    const text = owned.has(model) ? "Acheté" : formatMoney(priceOf(model));
    if (node.textContent === text) continue;
    node.textContent = text;
    node.setAttribute("aria-label", `${node.dataset.purpose}, ${text}`);
    if (!owned.has(model)) continue;
    node.disabled = true;
    node.title = "Un seul exemplaire : améliorez-le dans « Mon parc »";
  }
  const prices: [string, number | null][] = [
    ...catalog.filter((model) => !owned.has(model)).map((model): [string, number] => [`build-${model}`, priceOf(model)]),
    ...buildings.map(({ id, model, level }): [string, number | null] => [`upgrade-${id}`, upgradePriceOf(model, level)]),
  ];
  for (const [key, price] of prices) {
    const node = document.querySelector<HTMLButtonElement>(`[data-key="${key}"]`);
    if (!node || price === null) continue;
    const missing = price - finance.cashCents;
    const title = `${node.dataset.purpose}${missing > 0 ? `. Il manque ${formatMoney(missing)}` : ""}`;
    if (node.disabled !== missing > 0) node.disabled = missing > 0;
    if (node.title !== title) node.title = title;
  }
}

function renderOccupancy(): void {
  renderConditions();
  const occupancy = occupancyOf(session.state);
  for (const building of session.state.buildings) {
    const { id } = building;
    const { using, queue } = occupancy.get(id) ?? { using: 0, queue: [] };
    setText(`occupancy-${id}`, `${using}/${seatsOf(session.state, building)} places · ${queue.length} en file`);
  }
}

const SAMPLE_SIZE = 8;
const DAY_FIGURES = ["Attendus", "Arrivés", "Partis", "En activité", "Note moyenne", "Recettes", "Gain"];
const ARRIVALS = 1;
const RATING = 4;
const INCOME = 5;
const RESULT = 6;
const COMPARED = [ARRIVALS, RATING, INCOME];

/** Les cases sont créées une fois, puis seul leur texte change. */
function prepareVisitors(): void {
  el("day-figures").append(
    ...DAY_FIGURES.map((label, i) => {
      const box = document.createElement("div");
      const name = document.createElement("dt");
      const value = document.createElement("dd");
      const text = document.createElement("span");
      name.textContent = label;
      text.id = `figure-${i}`;
      value.append(text);
      if (COMPARED.includes(i)) {
        const trend = document.createElement("span");
        trend.id = `trend-${i}`;
        trend.setAttribute("role", "img");
        value.append(" ", trend);
      }
      if (i === RATING) box.title = "Moyenne de tous les visiteurs depuis l'ouverture du parc. La note de chaque jour est dans l'historique.";
      if (i === RESULT) box.title = `Recettes moins salaires du jour, à la fin de la journée. Jamais négatif : les salaires ne prennent pas plus de ${balance.maxCostPercent} % des recettes. Les achats et les ventes ne comptent pas.`;
      box.append(name, value);
      return box;
    }),
  );
  el("complaints").append(
    ...COMPLAINTS.map((complaint) => {
      const row = document.createElement("li");
      const count = document.createElement("strong");
      row.id = `complaint-${complaint}`;
      row.title = complaints[complaint];
      count.id = `complaint-count-${complaint}`;
      row.append(complaintNames[complaint], count);
      return row;
    }),
  );
  el("sample").append(
    ...Array.from({ length: SAMPLE_SIZE }, (_, i) => {
      const row = document.createElement("tr");
      row.id = `sample-${i}`;
      row.append(...Array.from({ length: 3 + NEEDS.length }, () => document.createElement("td")));
      return row;
    }),
  );
}

/** Satisfaction et besoins ont une barre. Les autres variables montrent un chiffre du moment. */
const hasGauge = (key: Variable) => key === "satisfaction" || (NEEDS as readonly Variable[]).includes(key);

function prepareVariables(): void {
  el("variables").append(
    ...VARIABLES.map((key) => {
      const row = document.createElement("label");
      const name = document.createElement("span");
      const input = document.createElement("input");
      const live = document.createElement("span");
      row.className = "variable";
      row.id = `variable-row-${key}`;
      row.title = `Désactivé : ${variables[key].whenOff}`;
      name.textContent = variables[key].name;
      live.id = `variable-live-${key}`;
      live.className = hasGauge(key) ? "value" : "live cut";
      input.type = "checkbox";
      input.setAttribute("role", "switch");
      input.setAttribute("aria-label", variables[key].name);
      input.id = `variable-${key}`;
      input.addEventListener("change", () => {
        const on = input.checked;
        report(
          session.admin({ type: "setVariable", variable: key, on }),
          `${variables[key].name} : ${on ? "activé." : `désactivé. ${variables[key].whenOff}`}`,
        );
      });
      row.append(name);
      if (hasGauge(key)) {
        const bar = document.createElement("progress");
        bar.id = `variable-bar-${key}`;
        bar.max = 100;
        bar.setAttribute("aria-label", `${variables[key].name}, moyenne sur 100`);
        row.append(bar);
      }
      row.append(live, input);
      return row;
    }),
  );
  el("variables-all").addEventListener("click", () => {
    for (const variable of VARIABLES) session.admin({ type: "setVariable", variable, on: true });
    report({ ok: true }, "Toutes les variables sont activées.");
  });
}

function renderVariables(): void {
  const { state } = session;
  const { variables: switches } = state;
  const summary = summarizeVisitors(state);
  const averages: Partial<Record<Variable, number>> = summary
    ? { satisfaction: summary.satisfaction, ...summary.needs }
    : {};
  const live: Partial<Record<Variable, string>> = {
    queues: `${summary?.queueing ?? 0} en file`,
    walking: `${summary?.walking ?? 0} en marche`,
    reputation: describeReputation(attendanceOf(state)),
    lifeguards: `${attendanceOf(state).attracted.filter(({ guarded }) => !guarded).length} attractions sans`,
    cleanliness: `${state.buildings.filter(({ tooDirty }) => tooDirty).length} trop sales`,
    effects: `${state.buildings.filter(({ model }) => describeEffect(model)).length} en action`,
    weather: weathers[currentWeatherOf(state)],
    buffs: `${activeBuffsOf(state).length} actifs`,
    training: describeTraining(state),
    pearls: viewOyster(state).held,
    breakdowns: `${state.buildings.filter(({ repairTicks }) => repairTicks !== null).length} en panne`,
  };
  for (const key of VARIABLES) {
    const average = averages[key];
    el<HTMLInputElement>(`variable-${key}`).checked = switches[key];
    el(`variable-row-${key}`).classList.toggle("off", !switches[key]);
    if (hasGauge(key)) el<HTMLProgressElement>(`variable-bar-${key}`).value = average ?? 0;
    setText(`variable-live-${key}`, live[key] ?? (average === undefined ? "–" : String(Math.round(average))));
  }
  el<HTMLButtonElement>("variables-all").disabled = VARIABLES.every((key) => switches[key]);
}

/** Un + vert en hausse, un − rouge en baisse, rien si le chiffre affiché est le même que la veille. */
function renderTrend(figure: number, trend: Trend | null, format: (value: number) => string): void {
  const node = el(`trend-${figure}`);
  const changed = trend !== null && format(trend.today) !== format(trend.yesterday);
  node.hidden = !changed;
  if (!changed) return;
  const up = trend.today > trend.yesterday;
  setText(node.id, up ? "+" : "−");
  node.className = up ? "up" : "down";
  const when = session.state.clock.phase === "open" && figure !== RATING ? "prévus ce soir" : "ce jour";
  node.title = `En ${up ? "hausse" : "baisse"} : ${format(trend.today)} ${when}, ${format(trend.yesterday)} la veille`;
  node.setAttribute("aria-label", node.title);
}

function renderVisitors(): void {
  const { state } = session;
  const { today, visitors, buildings } = state;
  const summary = summarizeVisitors(state);
  const result = resultOf(today);
  const figures = [
    expectedVisitors(state),
    today.arrivals,
    today.departures,
    summary?.using ?? 0,
    formatOverallRating(overallRatingOf(state)),
    formatEuros(incomeOf(today)),
    result === null ? "–" : `${result > 0 ? "+" : ""}${formatEuros(result)}`,
  ];
  figures.forEach((value, i) => setText(`figure-${i}`, String(value)));
  el(`figure-${RESULT}`).className = result === null || result === 0 ? "" : result > 0 ? "up" : "down";
  const trends = trendsOf(state);
  renderTrend(ARRIVALS, trends.visitors, String);
  renderTrend(RATING, trends.rating, formatOverallRating);
  renderTrend(INCOME, trends.income, formatEuros);

  for (const complaint of COMPLAINTS) {
    const count = today.complaints[complaint];
    el(`complaint-${complaint}`).classList.toggle("none", count === 0);
    setText(`complaint-count-${complaint}`, String(count));
  }

  const placeName = (id: number) => {
    const place = buildings.find((building) => building.id === id);
    return place ? `${models[place.model]}` : "";
  };
  for (let i = 0; i < SAMPLE_SIZE; i++) {
    const row = el<HTMLTableRowElement>(`sample-${i}`);
    const visitor = visitors[i];
    row.classList.toggle("vacant", !visitor);
    if (!visitor) continue;
    const { id, activity, satisfaction } = visitor;
    const cells = [
      String(id),
      describeActivity(activity, "building" in activity ? placeName(activity.building) : ""),
      String(Math.round(satisfaction)),
      ...NEEDS.map((need) => String(Math.round(visitor.needs[need]))),
    ];
    cells.forEach((text, c) => {
      const cell = row.cells[c];
      if (cell && cell.textContent !== text) cell.textContent = text;
    });
  }
  el("sample-empty").classList.toggle("vacant", visitors.length > 0);
}

function log(text: string): void {
  const item = document.createElement("li");
  item.textContent = text;
  const list = el("log");
  list.prepend(item);
  while (list.children.length > LOG_LENGTH) list.lastElementChild?.remove();
  el("log-empty").hidden = true;
}

const say = (text: string) => {
  setText("message", text);
  el("message").title = text;
};

function report(result: Result, success: string): void {
  const reached = takeNews();
  say(result.ok ? `${success} ${reached}`.trim() : refusals[result.reason]);
  if (result.ok) store();
  render();
}

/** Le navigateur peut interdire le stockage : la partie continue alors sans sauvegarde automatique. */
function store(): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, session.save());
    localStorage.setItem(LAST_SEEN_KEY, String(lastSeen));
    return true;
  } catch {
    return false;
  }
}

function restore(): GameSession {
  let text: string | null = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Pas de stockage disponible.
  }
  if (text === null) return GameSession.create(1);
  try {
    const restored = GameSession.load(text);
    const seen = Number(localStorage.getItem(LAST_SEEN_KEY));
    if (seen > 0) lastSeen = seen;
    say("Partie précédente reprise.");
    return restored;
  } catch (error) {
    if (!(error instanceof SaveError)) throw error;
    say(`${saveProblems[error.problem]} Une nouvelle partie commence.`);
    return GameSession.create(1);
  }
}

function onAmount(form: string, input: string, apply: (cents: number) => void): void {
  el(form).addEventListener("submit", (event) => {
    event.preventDefault();
    const field = el<HTMLInputElement>(input);
    const cents = parseMoney(field.value);
    if (cents === null) return say("Entrez un montant, par exemple 25 ou 25,50.");
    field.value = "";
    apply(cents);
  });
}

el("start").addEventListener("click", () => report(session.dispatch({ type: "startDay" }), ""));
el("finish").addEventListener("click", () => report(session.admin({ type: "finishDay" }), "Journée terminée."));
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
  const speed = Number(button.dataset.speed) as Speed;
  button.addEventListener("click", () => report(session.dispatch({ type: "setSpeed", speed }), ""));
}
el("auto").addEventListener("click", () => {
  setAuto(!auto);
  const paused = session.state.clock.speed === 0 ? " Choisissez une vitesse pour commencer." : "";
  say(auto ? `Mode auto : les jours s'enchaînent.${paused}` : "Mode auto arrêté : le jour en cours se termine normalement.");
});
onAmount("cash-form", "cash-input", (cents) =>
  report(session.admin({ type: "setCash", cents }), "Trésorerie modifiée."),
);


const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
function openTab(tab: HTMLButtonElement): void {
  for (const other of tabs) {
    other.setAttribute("aria-selected", String(other === tab));
    other.tabIndex = other === tab ? 0 : -1;
    el(other.getAttribute("aria-controls") ?? "").hidden = other !== tab;
  }
  render();
}
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => openTab(tab));
  tab.addEventListener("keydown", ({ key }) => {
    const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    if (step === 0 || !next) return;
    openTab(next);
    next.focus();
  });
});

el("away-close").addEventListener("click", () => {
  el("away").hidden = true;
});
el("away-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const field = el<HTMLInputElement>("away-input");
  const hours = Number(field.value.replace(",", ".") || field.placeholder);
  if (!(hours > 0 && hours <= 8_760)) return say("Entrez un nombre d'heures, par exemple 8 ou 0,5.");
  session.passTime(hours * 3_600_000);
  const report = session.comeBack(hours * 3_600_000);
  say(report ? `Absence simulée. ${cashLeft()}` : "Absence simulée : le parc n'a rien gagné. Il lui faut des vestiaires et une attraction.");
  store();
});

el("new-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = el<HTMLInputElement>("seed-input").value.trim();
  const seed = text === "" ? NaN : Number(text);
  if (!isSeed(seed)) return say("La graine est un nombre entier entre 0 et 4294967295.");
  el("log").replaceChildren();
  el("log-empty").hidden = false;
  use(GameSession.create(seed));
  store();
  say("Nouvelle partie.");
});

const saveText = el<HTMLTextAreaElement>("save-text");
el("save").addEventListener("click", () => {
  saveText.value = session.save();
  say(store() ? "Partie sauvegardée." : "Ce navigateur bloque le stockage : copiez le texte pour garder la partie.");
});
el("copy").addEventListener("click", async () => {
  saveText.value = session.save();
  try {
    await navigator.clipboard.writeText(saveText.value);
    say("Sauvegarde copiée.");
  } catch {
    saveText.select();
    say("Copie automatique refusée : le texte est sélectionné, faites Ctrl+C.");
  }
});
el("load").addEventListener("click", () => {
  try {
    use(GameSession.load(saveText.value));
    store();
    say("Partie chargée.");
  } catch (error) {
    if (!(error instanceof SaveError)) throw error;
    say(saveProblems[error.problem]);
  }
});

addEventListener("pagehide", store);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) store();
});

prepareVisitors();
prepareStaff();
prepareBuffs(el("buffs"));
prepareTraining(
  el("training"),
  (command) => {
    const result = session.dispatch(command);
    report(result, "Le chef part en formation.");
    return result;
  },
  // Le geste se joue dans le jeu. Ici, il est toujours réussi.
  () => report(session.dispatch({ type: "finishGesture", hits: GESTURE_TRIES }), "Geste réussi (test)."),
);
preparePearls(el("pearls"), (command) => {
  const result = session.dispatch(command);
  if (!result.ok) report(result, "");
  else store();
  return result;
});
el("ripe-pearl").addEventListener("click", () => report(session.admin({ type: "setOyster", kind: session.state.pearls.kind, ripe: true }), "La perle est mûre."));
el("add-pearls").addEventListener("click", () => report(session.admin({ type: "setPearls", count: session.state.pearls.held + 5 }), "5 perles ajoutées."));
prepareSeason(el("season"), (command) => {
  const result = session.dispatch(command);
  report(result, `Saison ${session.state.season.number} : un nouveau parc.`);
  return result;
});
el("ready-season").addEventListener("click", () => report(session.admin({ type: "setSeasonBest", cents: Math.max(seasonBestOf(session.state), seasonTargetOf(session.state)) }), "Une nouvelle saison est possible."));
el("skip-training").addEventListener("click", () => report(session.admin({ type: "skipTraining" }), "Formation finie, chefs reposés."));
el("add-buff-days").addEventListener("click", () => report(session.admin({ type: "addBuffDays", days: 5 }), "5 jours ajoutés à chaque série."));
prepareAchievements(el("panel-achievements"));
prepareWeather();
prepareActions();
prepareVariables();
prepareHistory();
use(restore());

let last = performance.now();
requestAnimationFrame(function frame(now) {
  const awayMs = Date.now() - lastSeen;
  lastSeen = Date.now();
  // Page fermée, onglet caché ou ordinateur en veille : dans les trois cas, aucune image n'est jouée.
  if (awayMs >= MIN_AWAY_MS) {
    session.comeBack(awayMs);
    store();
  }
  // L'horloge de l'appareil peut reculer.
  session.passTime(Math.max(0, awayMs));
  const elapsedMs = Math.min(Math.max(now - last, 0), MAX_FRAME_MS);
  session.advance(elapsedMs);
  runAuto(elapsedMs);
  const reached = takeNews();
  if (reached) say(reached);
  last = now;
  render();
  requestAnimationFrame(frame);
});
