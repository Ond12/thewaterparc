import { prepareAchievements, renderAchievements } from "../admin/achievements.ts";
import { prepareBuffs, renderBuffs } from "../admin/buffs.ts";
import { prepareHistory, renderHistory } from "../admin/history.ts";
import { preparePearls, renderPearls } from "../admin/pearls.ts";
import { prepareSeason, renderSeason } from "../admin/season.ts";
import { prepareTraining, renderTraining } from "../admin/training.ts";
import { ANIMATIONS, CHARGE_TICKS, animationOf, isAnimationReady } from "../core/animations.ts";
import { BUFFS } from "../core/buffs.ts";
import { buffPicture } from "./buffIcons.ts";
import { isAttraction } from "../core/catalog.ts";
import type { Command, Result } from "../core/commands.ts";
import { currentWageOf } from "../core/costs.ts";
import { goalOf, goalProgressOf, GOALS, pendingGoalsOf } from "../core/goals.ts";
import { JOBS } from "../core/staff.ts";
import { staffAdviceOf } from "../core/staffing.ts";
import { pearlStageOf } from "../core/pearls.ts";
import { STATS, TRAINING_KINDS } from "../core/training.ts";
import { TICKS_PER_DAY, type DeepReadonly, type GameState } from "../core/state.ts";
import { animations, describeAdvice, describeAnimation, describeCharge, describeGoal, describeGoalProgress, formatEuros, formatMoneyShort, jobs, refusals } from "../text/fr.ts";

import { prepareOysterPicture, showOyster } from "./oyster.ts";
import { picture, showPicture } from "./pictures.ts";
import { statPicture } from "./teamIcons.ts";

type ReadState = DeepReadonly<GameState>;
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function setText(id: string, text: string): void {
  const node = el(id);
  if (node.textContent !== text) node.textContent = text;
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K, id = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (id) element.id = id;
  element.textContent = text;
  return element;
}

export const TABS = ["show", "staff", "goals", "buffs", "achievements", "history", "pearls", "season", "save"] as const;
export type Tab = (typeof TABS)[number];
let open: Tab = "show";

function showList(on: boolean): void {
  el("manage").hidden = !on;
  el("manage-open").setAttribute("aria-expanded", String(on));
}

export const isMenuOpen = (): boolean => el<HTMLDialogElement>("menu").open;

export function openMenu(tab: Tab = open): void {
  showTab(tab);
  setText("menu-message", "");
  if (!isMenuOpen()) el<HTMLDialogElement>("menu").showModal();
}

function showTab(tab: Tab): void {
  open = tab;
  setText("menu-title", el(`tab-${tab}`).title);
  showPicture(el("menu-icon"), tab);
  for (const other of TABS) {
    const button = el(`tab-${other}`);
    button.setAttribute("aria-selected", String(other === tab));
    button.tabIndex = other === tab ? 0 : -1;
    el(`page-${other}`).hidden = other !== tab;
  }
  el("menu-pages").scrollTop = 0;
}

/** `act` envoie une commande au moteur et sauvegarde. */
export function prepareMenu(act: (command: Command) => Result, playGesture: () => void): void {
  TABS.forEach((tab, i) => {
    const button = el(`tab-${tab}`);
    button.addEventListener("click", () => {
      setText("menu-message", "");
      showTab(tab);
    });
    button.addEventListener("keydown", ({ key }) => {
      const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
      if (step === 0) return;
      const next = TABS[(i + step + TABS.length) % TABS.length]!;
      showTab(next);
      el(`tab-${next}`).focus();
    });
  });
  // La liste du bouton « Gérer »
  for (const tab of TABS) {
    const row = node("li");
    const button = node("button", `manage-${tab}`);
    button.append(picture(tab), node("span", "", el(`tab-${tab}`).title));
    button.addEventListener("click", () => {
      showList(false);
      openMenu(tab);
    });
    row.append(button);
    el("manage").append(row);
  }
  el("staff-open").addEventListener("click", () => {
    showList(false);
    openMenu("staff");
  });
  el("pearls-open").addEventListener("click", () => {
    showList(false);
    openMenu("pearls");
  });
  el("manage-open").addEventListener("click", () => showList(el("manage").hidden !== false));
  document.addEventListener("pointerdown", ({ target }) => {
    if (!el("manage-corner").contains(target as Node)) showList(false);
  });
  document.addEventListener("keydown", ({ key }) => {
    if (key === "Escape") showList(false);
  });
  el("menu-close").addEventListener("click", () => el<HTMLDialogElement>("menu").close());

  for (const kind of ANIMATIONS) {
    const row = node("li");
    const button = node("button", `launch-${kind}`, "Lancer");
    button.className = "main";
    button.setAttribute("aria-label", `Lancer : ${animations[kind]}`);
    button.addEventListener("click", () => {
      const result = act({ type: "launchAnimation", kind });
      // On ferme le menu pour voir l'animation.
      if (result.ok) el<HTMLDialogElement>("menu").close();
      else setText("menu-message", refusals[result.reason]);
    });
    row.append(picture(`launch-${kind}`), node("strong", "", animations[kind]), button, node("span", "", describeAnimation(kind)));
    el("animations").append(row);
  }

  for (const job of JOBS) {
    const row = node("li");
    const change = (type: "hire" | "fire", sign: string, purpose: string) => {
      const button = node("button", `${type}-${job}`, sign);
      button.setAttribute("aria-label", `${purpose} : ${jobs[job].one}`);
      button.addEventListener("click", () => {
        const result = act({ type, job });
        setText("menu-message", result.ok ? "" : refusals[result.reason]);
      });
      return button;
    };
    row.append(picture(`job-${job}`), node("strong", `staff-${job}`), change("fire", "−", "Renvoyer"), change("hire", "+", "Embaucher"), node("span", `wage-${job}`));
    el("staff").append(row);
  }

  prepareTraining(
    el("training"),
    (command) => {
      const result = act(command);
      setText("menu-message", result.ok ? "" : refusals[result.reason]);
      return result;
    },
    playGesture,
  );
  // Le panneau admin séparé partage ces formations, sans les icônes.
  JOBS.forEach((job, i) => document.querySelectorAll("#training .chief")[i]!.prepend(picture(`job-${job}`)));
  for (const stat of STATS) document.querySelector(`#training [data-stat="${stat}"]`)!.prepend(statPicture(stat));
  for (const kind of TRAINING_KINDS) document.querySelector(`#training [data-kind="${kind}"]`)!.prepend(picture(`training-${kind}`));

  // Ce que la perle a donné est annoncé par le jeu, avant que la commande réponde.
  preparePearls(el("pearls"), (command) => {
    const result = act(command);
    if (!result.ok) setText("menu-message", refusals[result.reason]);
    return result;
  });
  prepareOysterPicture(document.querySelector("#pearls .oyster")!);

  prepareSeason(el("season"), (command) => {
    const result = act(command);
    setText("menu-message", result.ok ? "" : refusals[result.reason]);
    return result;
  });

  for (const id of GOALS) {
    const row = node("li", `goal-${id}`);
    const bar = node("progress", `goal-bar-${id}`);
    bar.setAttribute("aria-label", `Avancement : ${describeGoal(id)}`);
    row.append(node("strong", "", describeGoal(id)), node("em", "", `+${formatMoneyShort(goalOf(id).rewardCents)}`), bar, node("span", `goal-text-${id}`));
    el("goals").append(row);
  }
  prepareBuffs(el("buffs"), true);
  // Mêmes icônes que dans la barre du haut.
  [...BUFFS, "modelPark" as const].forEach((id, i) => el("buffs").children[i]!.prepend(buffPicture(id)));
  prepareAchievements(el("achievements"));
  prepareHistory();
}

/** Un chef de retour attend son geste d'adresse, ou une perle est mûre : le chemin jusque-là est en jaune. */
export function renderAlert(state: ReadState): void {
  const waiting = state.training.returned !== null && state.variables.training;
  const ripe = pearlStageOf(state) === "ripe" && state.variables.pearls;
  for (const id of ["staff-open", "manage-staff", "tab-staff"]) el(id).classList.toggle("main", waiting);
  for (const id of ["pearls-open", "manage-pearls", "tab-pearls"]) el(id).classList.toggle("main", ripe);
  el("manage-open").classList.toggle("main", waiting || ripe);
}

/** Appelé à chaque image quand le menu est ouvert. `game` change à chaque nouvelle partie. */
export function renderMenu(state: ReadState, game: number): void {
  if (open === "show") renderAnimations(state);
  else if (open === "staff") renderStaff(state);
  else if (open === "goals") renderGoals(state);
  else if (open === "buffs") renderBuffs(state, el("buffs-count"));
  else if (open === "achievements") renderAchievements(state, el("achievements-summary"));
  else if (open === "pearls") {
    renderPearls(state);
    showOyster(state);
  } else if (open === "season") renderSeason(state);
  else if (open === "history") renderHistory(state.history, game);
}

export const canLaunch = (state: ReadState): boolean => isAnimationReady(state) && state.buildings.some(({ model }) => isAttraction(model));

function renderAnimations(state: ReadState): void {
  const { running, chargeTicks } = state.animations;
  const left = running ? Math.ceil((100 * running.ticksLeft) / (animationOf(running.kind).days * TICKS_PER_DAY)) : 0;
  setText("animation-status", running ? `${animations[running.kind]} en cours, encore ${left} %` : `Prochaine animation ${describeCharge(CHARGE_TICKS - chargeTicks)}`);
  el<HTMLProgressElement>("animation-bar").value = Math.min(1, chargeTicks / CHARGE_TICKS);
  for (const kind of ANIMATIONS) el<HTMLButtonElement>(`launch-${kind}`).disabled = !canLaunch(state);
}

function renderStaff(state: ReadState): void {
  const advice = staffAdviceOf(state);
  for (const job of JOBS) {
    const found = advice.find((item) => item.job === job);
    setText(`staff-${job}`, `${jobs[job].many} : ${state.staff[job]}`);
    setText(`wage-${job}`, `${formatEuros(currentWageOf(state, job))}/j. ${found ? describeAdvice(found) : "Rien à signaler"}`);
    el<HTMLButtonElement>(`fire-${job}`).disabled = state.staff[job] === 0;
  }
  renderTraining(state);
}

/** Ceux qui restent d'abord, dans l'ordre, puis ceux déjà atteints. */
function renderGoals(state: ReadState): void {
  const pending = pendingGoalsOf(state);
  setText("goals-count", pending.length === 0 ? "Tous les objectifs sont atteints" : `${GOALS.length - pending.length} atteints sur ${GOALS.length}`);
  GOALS.forEach((id, i) => {
    const done = !pending.includes(id);
    const row = el(`goal-${id}`);
    row.classList.toggle("done", done);
    row.style.order = String(done ? GOALS.length + i : i);
    const { value, target } = goalProgressOf(state, id);
    el<HTMLProgressElement>(`goal-bar-${id}`).value = done ? 1 : value / target;
    setText(`goal-text-${id}`, done ? "atteint" : describeGoalProgress(state, id));
  });
}
