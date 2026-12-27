import { achievementOf, ACHIEVEMENT_GROUPS, ACHIEVEMENTS, type AchievementId } from "../core/achievements.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { achievementGroups, summarizeAchievements, tierNames, viewAchievement } from "../text/fr.ts";

type Row = { name: HTMLElement; medals: HTMLElement; goal: HTMLElement; bar: HTMLProgressElement; progress: HTMLElement };
const rows = new Map<AchievementId, Row>();

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent === text) return;
  element.textContent = text;
  element.title = text;
}

/** Une section par groupe. Les lignes sont créées une fois, puis seuls leurs textes changent. */
export function prepareAchievements(panel: HTMLElement): void {
  for (const group of ACHIEVEMENT_GROUPS) {
    const section = node("section");
    const heading = node("h2");
    heading.textContent = achievementGroups[group];
    const list = node("ul", "items achievements");
    for (const id of ACHIEVEMENTS.filter((other) => achievementOf(other).group === group)) list.append(createRow(id));
    section.append(heading, list);
    panel.append(section);
  }
}

function createRow(id: AchievementId): HTMLLIElement {
  const row: Row = { name: node("strong", "cut"), medals: node("div", "medals"), goal: node("span", "goal"), bar: node("progress"), progress: node("span", "cut") };
  row.medals.setAttribute("role", "img");
  row.medals.append(...achievementOf(id).steps.map((_, i, { length }) => node("i", length === 1 ? tierNames[2] : tierNames[i])));
  rows.set(id, row);
  const item = node("li");
  item.append(row.name, row.medals, row.goal, row.bar, row.progress);
  return item;
}

export function renderAchievements(state: DeepReadonly<GameState>, summary: HTMLElement): void {
  setText(summary, summarizeAchievements(state));
  for (const [id, row] of rows) {
    const { name, goal, progress, ratio, tier, tiers } = viewAchievement(state, id);
    setText(row.name, name);
    setText(row.goal, goal);
    setText(row.progress, progress);
    row.bar.value = ratio;
    row.bar.setAttribute("aria-label", `Avancement : ${name}`);
    [...row.medals.children].forEach((medal, i) => medal.classList.toggle("won", i < tier));
    const label = tiers === 1 ? (tier === 1 ? "Atteint" : "Pas encore atteint") : tier === 0 ? "Aucun palier" : `Palier ${tierNames[tier - 1]}, ${tier} sur ${tiers}`;
    if (row.medals.title === label) continue;
    row.medals.title = label;
    row.medals.setAttribute("aria-label", label);
  }
}
