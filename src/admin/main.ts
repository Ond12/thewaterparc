import type { Result } from "../core/commands.ts";
import { isSeed } from "../core/lib/random.ts";
import { SaveError } from "../core/save.ts";
import { GameSession } from "../core/session.ts";
import { TICKS_PER_DAY, type Speed } from "../core/state.ts";
import {
  describeEvent,
  formatMoney,
  formatTicks,
  parseMoney,
  phases,
  refusals,
  saveProblems,
} from "../text/fr.ts";

const STORAGE_KEY = "thewaterparc.partie";
const LOG_LENGTH = 100;
/** Après un gel de l'onglet, on ne rattrape pas le temps perdu. */
const MAX_FRAME_MS = 250;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const setText = (id: string, text: string) => {
  const node = el(id);
  if (node.textContent !== text) node.textContent = text;
};

let session: GameSession;

function use(next: GameSession): void {
  session = next;
  session.on((event) => {
    log(describeEvent(event));
    if (event.type === "dayEnded") store();
  });
  render();
}

function render(): void {
  const { clock, finance } = session.state;
  setText("day", String(clock.day));
  setText("phase", clock.phase === "open" && clock.speed === 0 ? "En pause" : phases[clock.phase]);
  setText("cash", formatMoney(finance.cashCents));
  setText("price", formatMoney(finance.entryPriceCents));
  setText("clock", `${formatTicks(clock.tick)} sur ${formatTicks(TICKS_PER_DAY)}`);
  el<HTMLProgressElement>("progress").value = clock.tick / TICKS_PER_DAY;

  const start = el<HTMLButtonElement>("start");
  start.disabled = clock.phase === "open";
  setText("start", clock.phase === "report" ? `Lancer le jour ${clock.day + 1}` : `Lancer le jour ${clock.day}`);
  el<HTMLButtonElement>("finish").disabled = clock.phase !== "open";
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === clock.speed));
  }
  setText("raw", JSON.stringify(session.state, null, 2));
}

function log(text: string): void {
  const item = document.createElement("li");
  item.textContent = text;
  const list = el("log");
  list.prepend(item);
  while (list.children.length > LOG_LENGTH) list.lastElementChild?.remove();
  el("log-empty").hidden = true;
}

const say = (text: string) => setText("message", text);

function report(result: Result, success: string): void {
  say(result.ok ? success : refusals[result.reason]);
  render();
}

/** Le navigateur peut interdire le stockage : la partie continue alors sans sauvegarde automatique. */
function store(): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, session.save());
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
onAmount("price-form", "price-input", (cents) =>
  report(session.dispatch({ type: "setPrice", item: "entry", cents }), "Prix d'entrée modifié."),
);
onAmount("cash-form", "cash-input", (cents) =>
  report(session.admin({ type: "setCash", cents }), "Trésorerie modifiée."),
);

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

use(restore());

let last = performance.now();
requestAnimationFrame(function frame(now) {
  session.advance(Math.min(Math.max(now - last, 0), MAX_FRAME_MS));
  last = now;
  render();
  requestAnimationFrame(frame);
});
