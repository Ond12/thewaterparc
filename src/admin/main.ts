import {
  ATTRACTIONS,
  MAX_LEVEL,
  NEEDS,
  priceOf,
  resaleValueOf,
  SERVICES,
  statsOf,
  upgradePriceOf,
  type ModelId,
} from "../core/catalog.ts";
import type { Result } from "../core/commands.ts";
import { isSeed } from "../core/lib/random.ts";
import { SaveError } from "../core/save.ts";
import { GameSession } from "../core/session.ts";
import { COMPLAINTS, TICKS_PER_DAY, VARIABLES, type Speed } from "../core/state.ts";
import { averageRatingOf, occupancyOf, summarizeVisitors } from "../core/stats.ts";
import { ENTRY_PRICE_LIMIT_CENTS, expectedVisitors } from "../core/systems/visitors.ts";
import {
  complaints,
  describeActivity,
  describeEvent,
  formatMoney,
  formatRating,
  formatTicks,
  models,
  needs,
  parseMoney,
  phases,
  refusals,
  saveProblems,
  variables,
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
  el<HTMLInputElement>("price-slider").value = String(finance.entryPriceCents / 100);
  setText("snack-price", formatMoney(finance.snackPriceCents));
  setText("present", String(session.state.visitors.length));
  renderPark();
  renderOccupancy();
  renderVisitors();
  renderVariables();
  if (el<HTMLDetailsElement>("raw-details").open) setText("raw", JSON.stringify(session.state, null, 2));
}

const describeStats = (model: ModelId, level: number) => {
  const { capacity, dailyCostCents } = statsOf(model, level);
  return `${capacity} places, ${formatMoney(dailyCostCents)} par jour`;
};

function button(key: string, text: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement("button");
  node.dataset.key = key;
  node.textContent = text;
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

const cashLeft = () => `Trésorerie : ${formatMoney(session.state.finance.cashCents)}.`;

function fillShop(id: string, list: readonly ModelId[]): void {
  el(id).append(
    ...list.map((model) =>
      itemRow(models[model], describeStats(model, 1), [
        button(`build-${model}`, `Acheter ${formatMoney(priceOf(model))}`, () =>
          report(session.dispatch({ type: "build", model }), `${models[model]} : achat fait. ${cashLeft()}`),
        ),
      ]),
    ),
  );
}

let shownPark = "";

/** Appelé à chaque image : la liste n'est refaite que si le parc a changé. */
function renderPark(): void {
  const { buildings } = session.state;
  const signature = JSON.stringify(buildings);
  if (signature === shownPark) return;
  shownPark = signature;

  let dailyCost = 0;
  const rows = buildings.map(({ id, model, level }) => {
    const stats = statsOf(model, level);
    dailyCost += stats.dailyCostCents;
    const title = `${models[model]} n° ${id}, niveau ${level} sur ${MAX_LEVEL}`;
    const price = upgradePriceOf(model, level);
    const buttons = [
      button(`sell-${id}`, `Vendre ${formatMoney(resaleValueOf(model, level))}`, () =>
        report(session.dispatch({ type: "sell", building: id }), `${models[model]} n° ${id} : vente faite. ${cashLeft()}`),
      ),
    ];
    let details = describeStats(model, level);
    if (price === null) {
      details += ". Niveau maximum.";
    } else {
      details += `. Au niveau ${level + 1} : ${describeStats(model, level + 1)}.`;
      buttons.unshift(
        button(`upgrade-${id}`, `Améliorer ${formatMoney(price)}`, () =>
          report(
            session.dispatch({ type: "upgrade", building: id }),
            `${models[model]} n° ${id} : niveau ${level + 1}. ${cashLeft()}`,
          ),
        ),
      );
    }
    const row = itemRow(title, details, buttons);
    const live = document.createElement("span");
    live.id = `occupancy-${id}`;
    row.firstElementChild?.append(live);
    return row;
  });

  const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  el("park").replaceChildren(...rows);
  if (focused) document.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus();
  el("park-empty").hidden = buildings.length > 0;
  setText("daily-cost", formatMoney(dailyCost));
}

function renderOccupancy(): void {
  const occupancy = occupancyOf(session.state);
  for (const { id, model, level } of session.state.buildings) {
    const { using, queue } = occupancy.get(id) ?? { using: 0, queue: [] };
    setText(`occupancy-${id}`, `${using} sur ${statsOf(model, level).capacity} places prises, ${queue.length} en file`);
  }
}

function prepareVariables(): void {
  el("variables").append(
    ...VARIABLES.map((key) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const words = document.createElement("div");
      const name = document.createElement("strong");
      const effect = document.createElement("span");
      input.type = "checkbox";
      input.setAttribute("role", "switch");
      input.id = `variable-${key}`;
      name.textContent = variables[key].name;
      effect.id = `variable-text-${key}`;
      input.addEventListener("change", () => {
        const on = input.checked;
        report(
          session.admin({ type: "setVariable", variable: key, on }),
          `${variables[key].name} : ${on ? "activé" : "désactivé"}.`,
        );
      });
      words.append(name, effect);
      label.append(input, words);
      return label;
    }),
  );
  el("variables-all").addEventListener("click", () => {
    for (const variable of VARIABLES) session.admin({ type: "setVariable", variable, on: true });
    report({ ok: true }, "Toutes les variables sont activées.");
  });
}

const SAMPLE_SIZE = 8;
const DAY_FIGURES = ["Attendus sur la journée", "Arrivés", "Partis", "En marche", "En file", "En activité", "Note du jour", "Recettes du jour"];
const GAUGES = ["Satisfaction", ...NEEDS.map((need) => needs[need])];

/** Les cases sont créées une fois, puis seul leur texte change. */
function prepareVisitors(): void {
  el("day-figures").append(
    ...DAY_FIGURES.map((label, i) => {
      const box = document.createElement("div");
      const name = document.createElement("dt");
      const value = document.createElement("dd");
      name.textContent = label;
      value.id = `figure-${i}`;
      box.append(name, value);
      return box;
    }),
  );
  el("gauges").append(
    ...GAUGES.map((label, i) => {
      const row = document.createElement("div");
      const name = document.createElement("span");
      const bar = document.createElement("progress");
      const value = document.createElement("span");
      row.className = "gauge";
      name.textContent = label;
      bar.id = `gauge-${i}`;
      bar.max = 100;
      bar.setAttribute("aria-label", label);
      value.id = `gauge-text-${i}`;
      row.append(name, bar, value);
      return row;
    }),
  );
  el("complaints").append(
    ...COMPLAINTS.map((complaint) => {
      const row = document.createElement("li");
      row.id = `complaint-${complaint}`;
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

function renderVariables(): void {
  const { variables: switches } = session.state;
  for (const key of VARIABLES) {
    el<HTMLInputElement>(`variable-${key}`).checked = switches[key];
    setText(`variable-text-${key}`, switches[key] ? "Activé" : `Désactivé. ${variables[key].whenOff}`);
  }
  el<HTMLButtonElement>("variables-all").disabled = VARIABLES.every((key) => switches[key]);
}

function renderVisitors(): void {
  const { state } = session;
  const { today, visitors, buildings } = state;
  const summary = summarizeVisitors(state);
  const figures = [
    expectedVisitors(state),
    today.arrivals,
    today.departures,
    summary?.walking ?? 0,
    summary?.queueing ?? 0,
    summary?.using ?? 0,
    formatRating(averageRatingOf(state)),
    formatMoney(today.entryIncomeCents + today.snackIncomeCents),
  ];
  figures.forEach((value, i) => setText(`figure-${i}`, String(value)));

  const levels = summary ? [summary.satisfaction, ...NEEDS.map((need) => summary.needs[need])] : [];
  GAUGES.forEach((_, i) => {
    const level = levels[i];
    el<HTMLProgressElement>(`gauge-${i}`).value = level ?? 0;
    setText(`gauge-text-${i}`, level === undefined ? "–" : String(Math.round(level)));
  });

  for (const complaint of COMPLAINTS) {
    const count = today.complaints[complaint];
    el(`complaint-${complaint}`).hidden = count === 0;
    setText(`complaint-${complaint}`, `${count} × ${complaints[complaint]}`);
  }
  el("complaints-empty").hidden = COMPLAINTS.some((complaint) => today.complaints[complaint] > 0);

  const placeName = (id: number) => {
    const place = buildings.find((building) => building.id === id);
    return place ? `${models[place.model]} n° ${id}` : "";
  };
  for (let i = 0; i < SAMPLE_SIZE; i++) {
    const row = el<HTMLTableRowElement>(`sample-${i}`);
    const visitor = visitors[i];
    row.hidden = !visitor;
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
  el("sample-empty").hidden = visitors.length > 0;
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
  if (result.ok) store();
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
const slider = el<HTMLInputElement>("price-slider");
slider.max = String(ENTRY_PRICE_LIMIT_CENTS / 100);
// Le prix suit le curseur en direct ; la partie n'est sauvegardée qu'une fois le curseur lâché.
slider.addEventListener("input", () => {
  session.dispatch({ type: "setPrice", item: "entry", cents: Math.round(Number(slider.value) * 100) });
  render();
});
slider.addEventListener("change", () => report({ ok: true }, "Prix d'entrée modifié."));
onAmount("price-form", "price-input", (cents) =>
  report(session.dispatch({ type: "setPrice", item: "entry", cents }), "Prix d'entrée modifié."),
);
onAmount("snack-form", "snack-input", (cents) =>
  report(session.dispatch({ type: "setPrice", item: "snack", cents }), "Prix du snack modifié."),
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

fillShop("shop-attractions", ATTRACTIONS);
fillShop("shop-services", SERVICES);
prepareVisitors();
prepareVariables();
use(restore());

let last = performance.now();
requestAnimationFrame(function frame(now) {
  session.advance(Math.min(Math.max(now - last, 0), MAX_FRAME_MS));
  last = now;
  render();
  requestAnimationFrame(frame);
});
