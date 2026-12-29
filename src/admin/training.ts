import type { Command, Result } from "../core/commands.ts";
import { JOBS, type Job } from "../core/staff.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { statsOfJob, STATS, trainingBlockOf, TRAINING_KINDS, trainingOf, type StatId } from "../core/training.ts";
import { chiefs, describeChief, describeTraining, describeTrainingKind, refusals, statNames, trainingNames, viewStat } from "../text/fr.ts";

/** Formations des chefs d'équipe, pour le panneau admin et le menu du jeu. Tout est créé une fois : seuls les textes changent. */
let selected: StatId = STATS[0]!;
let render: (state: DeepReadonly<GameState>) => void = () => {};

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

/** `playGesture` lance le geste d'adresse du chef de retour. */
export function prepareTraining(box: HTMLElement, act: (command: Command) => Result, playGesture: () => void): void {
  const status = make("p", "status cut");
  const gesture = make("button", "gesture", "Jouer le geste");
  const bar = make("progress");
  const hint = make("p", "why cut");
  const kinds = make("div", "kinds");
  const list = make("ul", "chiefs");
  bar.setAttribute("aria-label", "Avancement de la formation");
  gesture.addEventListener("click", playGesture);

  const kindButtons = TRAINING_KINDS.map((kind) => {
    const button = make("button");
    button.dataset.kind = kind;
    button.append(make("strong", "", trainingNames[kind]), make("span", "", describeTrainingKind(kind)));
    button.addEventListener("click", () => act({ type: "startTraining", stat: selected, kind }));
    return button;
  });
  kinds.append(...kindButtons);

  const chiefStates = new Map<Job, HTMLElement>();
  const stats = new Map<StatId, { button: HTMLButtonElement; level: HTMLElement; effect: HTMLElement; bar: HTMLProgressElement; progress: HTMLElement }>();
  for (const job of JOBS) {
    const item = make("li");
    const state = make("span", "state cut");
    chiefStates.set(job, state);
    const head = make("div", "chief");
    head.append(make("strong", "cut", chiefs[job]), state);
    item.append(head);
    for (const stat of statsOfJob(job)) {
      const button = make("button", "stat");
      const row = { button, level: make("span", "level"), effect: make("span", "effect cut"), bar: make("progress"), progress: make("span", "points") };
      button.dataset.stat = stat;
      row.bar.setAttribute("aria-label", `Vers le niveau suivant : ${statNames[stat]}`);
      button.append(make("strong", "cut", statNames[stat]), row.level, row.effect, row.bar, row.progress);
      button.addEventListener("click", () => (selected = stat));
      stats.set(stat, row);
      item.append(button);
    }
    list.append(item);
  }
  box.append(status, gesture, bar, hint, kinds, list);

  render = (state) => {
    const { running, returned } = state.training;
    setText(status, describeTraining(state));
    enable(gesture, returned !== null && state.variables.training);
    gesture.classList.toggle("main", returned !== null);
    bar.value = running ? 1 - running.leftMs / trainingOf(running.kind).durationMs : returned ? 1 : 0;
    const block = trainingBlockOf(state, selected);
    setText(hint, block ? refusals[block] : `${statNames[selected]} : choisissez une durée.`);
    for (const button of kindButtons) enable(button, block === null);
    for (const [job, element] of chiefStates) setText(element, describeChief(state, job));
    for (const [stat, row] of stats) {
      const view = viewStat(state, stat);
      row.button.setAttribute("aria-pressed", String(stat === selected));
      if (row.button.title !== view.effect) row.button.title = view.effect;
      setText(row.level, view.level);
      setText(row.effect, view.effect);
      setText(row.progress, view.progress);
      row.bar.value = view.ratio;
    }
  };
}

export const renderTraining = (state: DeepReadonly<GameState>): void => render(state);
