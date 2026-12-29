import "./cheats.css";
import { TestConsole } from "../cli/console.ts";
import type { GameSession } from "../core/session.ts";

/** Console de triche, réservée à la version construite avec `npm run build:jeu:triche`. */
const SHORTCUTS: [label: string, command: string][] = [
  ["+1 000 €", "argent +1000"],
  ["+100 000 €", "argent +100000"],
  ["Finir la journée", "fin"],
  ["Finir la formation", "terminer"],
  ["Jauge pleine", "recharger"],
  ["Pourboire", "pourboire"],
  ["Buffs +5 j", "buffs 5"],
  ["Absence 8 h", "absence 8"],
];
/** Le jeu a déjà ses boutons pour ça, et ils gardent son affichage à jour. */
const REFUSED = ["vitesse", "sauver", "charger", "nouveau", "quitter"];
const MAX_LINES = 60;

export function prepareCheats(getSession: () => GameSession, store: () => void, closeMenu: () => void): void {
  const box = document.createElement("section");
  box.id = "cheats";
  box.className = "window";
  box.hidden = true;
  box.setAttribute("aria-label", "Console de triche");
  box.innerHTML = `<h2><span>Console de triche</span><button aria-label="Fermer">×</button></h2>
    <div class="shortcuts"></div>
    <pre role="log" tabindex="0">Tapez « aide » pour voir toutes les commandes.</pre>
    <form><input aria-label="Commande" placeholder="argent +5000" autocomplete="off" autocapitalize="off" spellcheck="false" /><button class="main">OK</button></form>`;
  document.body.append(box);
  const log = box.querySelector("pre")!;
  const input = box.querySelector("input")!;

  let game: { session: GameSession; console: TestConsole } | null = null;
  const past: string[] = [];
  let at = 0;

  function run(line: string): void {
    const name = line.trim().split(/\s+/)[0]!.toLowerCase();
    if (!name) return;
    const session = getSession();
    if (game?.session !== session) game = { session, console: TestConsole.attach(session) };
    let answer = REFUSED.includes(name) ? "Utilisez les boutons du jeu pour ça." : game.console.run(line);
    if (name === "aide") answer = answer.split("\n").filter((text) => !REFUSED.includes(text.trim().split(/\s+/)[0]!)).join("\n");
    store();
    log.textContent = [...log.textContent!.split("\n"), `> ${line}`, ...answer.split("\n")].slice(-MAX_LINES).join("\n");
    log.scrollTop = log.scrollHeight;
  }

  box.querySelector(".shortcuts")!.append(
    ...SHORTCUTS.map(([label, command]) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.addEventListener("click", () => run(command));
      return button;
    }),
  );
  box.querySelector("form")!.addEventListener("submit", (event) => {
    event.preventDefault();
    if (input.value.trim()) past.push(input.value);
    at = past.length;
    run(input.value);
    input.value = "";
  });
  input.addEventListener("keydown", (event) => {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    at = Math.min(past.length, Math.max(0, at + step));
    input.value = past[at] ?? "";
  });

  const show = (on: boolean) => {
    box.hidden = !on;
    if (!on) return;
    closeMenu();
    input.focus();
  };
  box.querySelector("h2 button")!.addEventListener("click", () => show(false));
  // La touche ² d'un clavier français, à gauche du 1. F2 pour les autres.
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !box.hidden) return show(false);
    if (event.code !== "Backquote" && event.key !== "F2") return;
    event.preventDefault();
    show(box.hidden !== false);
  });
  // Sur téléphone, sans clavier : un bouton dans Gérer, Partie.
  const open = document.createElement("button");
  open.id = "cheats-open";
  open.textContent = "Console de triche";
  open.addEventListener("click", () => show(true));
  document.querySelector("#page-save .actions")!.append(open);
}
