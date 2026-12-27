import { lastPeriods, outlookOf, PERIOD_DAYS, type History, type Period, type PeriodUnit } from "../core/history.ts";
import { formatEuros, formatRating, periodNames } from "../text/fr.ts";

/** Nombre de barres affichées au maximum pour chaque durée. */
const SLOTS: Record<PeriodUnit, number> = { day: 30, month: 12, year: 10 };

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const signed = (cents: number) => `${cents > 0 ? "+" : ""}${formatEuros(cents)}`;

let unit: PeriodUnit = "day";
let shown = "";
let periods: Period[] = [];
/** Barre montrée par la souris ou le clavier ; null : la plus récente. */
let selected: number | null = null;

function describe({ number, firstDay, lastDay, knownDays, resultCents, visitorsPerDay, rating }: Period): string {
  const size = PERIOD_DAYS[unit];
  const days = size === 1 ? "" : ` (jours ${firstDay} à ${lastDay})`;
  const partial = knownDays > 0 && knownDays < size ? ` (${knownDays} jours comptés sur ${size})` : "";
  const figures = [resultCents === null ? "gain non enregistré" : `${signed(resultCents)}${partial}`];
  if (visitorsPerDay !== null) figures.push(`${Math.round(visitorsPerDay)} visiteurs${size === 1 ? "" : " par jour"}`);
  if (rating !== null) figures.push(`note ${formatRating(rating).replace(" sur ", "/")}`);
  return `${periodNames[unit]} ${number}${days} : ${figures.join(" · ")}`;
}

/** Des graduations rondes, qui passent toujours par zéro. */
function ticksOf(values: number[], smallest: number, steps: number): number[] {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const rough = Math.max(top - bottom, smallest) / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
  const low = Math.floor(bottom / step);
  const high = Math.max(low + 1, Math.ceil(top / step));
  return Array.from({ length: high - low + 1 }, (_, i) => (low + i) * step);
}

/** Une grille graduée. Renvoie le cadre et la hauteur, en %, de chaque valeur. */
function drawGrid(id: string, ticks: number[], format: (value: number) => string) {
  const plot = el(id);
  const low = ticks[0]!;
  const range = ticks.at(-1)! - low;
  const heightOf = (value: number) => ((value - low) / range) * 100;
  plot.style.setProperty("--slots", String(SLOTS[unit]));
  plot.replaceChildren(
    ...ticks.map((tick, i) => {
      const line = document.createElement("div");
      const label = document.createElement("span");
      line.style.bottom = `${heightOf(tick)}%`;
      line.className = tick === 0 || (i === 0 && low > 0) ? "zero" : "";
      label.textContent = format(tick);
      line.append(label);
      return line;
    }),
  );
  return { plot, heightOf };
}

const centerOf = (index: number) => ((index + 0.5) / SLOTS[unit]) * 100;

function drawBars(id: string, values: (number | null)[], ticks: number[], format: (value: number) => string, colorOf: (value: number) => string) {
  const { plot, heightOf } = drawGrid(id, ticks, format);
  values.forEach((value, i) => {
    if (value === null) return;
    const bar = document.createElement("i");
    bar.className = colorOf(value);
    bar.style.left = `${centerOf(i)}%`;
    bar.style.bottom = `${heightOf(Math.min(value, 0))}%`;
    bar.style.height = `${heightOf(Math.max(value, 0)) - heightOf(Math.min(value, 0))}%`;
    plot.append(bar);
  });
}

/** Une ligne, coupée là où la note manque. */
function drawLine(id: string, values: (number | null)[], ticks: number[], format: (value: number) => string): void {
  const { plot, heightOf } = drawGrid(id, ticks, format);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    values
      .map((value, i) => (value === null ? "" : `${(values[i - 1] ?? null) === null ? "M" : "L"}${centerOf(i)} ${100 - heightOf(value)}`))
      .join(""),
  );
  svg.append(path);
  plot.append(svg);
  values.forEach((value, i) => {
    if (value === null) return;
    const dot = document.createElement("i");
    dot.className = "dot";
    dot.style.left = `${centerOf(i)}%`;
    dot.style.bottom = `${heightOf(value)}%`;
    plot.append(dot);
  });
}

function select(index: number | null): void {
  selected = index;
  const current = index ?? periods.length - 1;
  document.querySelectorAll("#history-bars > div").forEach((slot, i) => slot.classList.toggle("selected", i === index));
  const period = periods[current];
  el("history-value").textContent = period ? describe(period) : "Terminez une journée pour voir la première barre.";
}

/** La réponse avant le détail : gagne-t-on ou perd-on sur la durée ? */
function drawOutlook(history: History): void {
  const outlook = outlookOf(history);
  if (!outlook) {
    el("history-verdict").textContent = "Pas encore de bilan";
    el("history-verdict").className = "cut";
    el("history-total").textContent = "Il arrive à la fin du premier jour.";
    return;
  }
  const { recentAverageCents: average, recentDays, totalCents, days } = outlook;
  const verdict = el("history-verdict");
  verdict.textContent =
    average === 0 ? "Vous êtes à l'équilibre" : `Vous ${average > 0 ? "gagnez" : "perdez"} ${formatEuros(Math.abs(average))} par jour`;
  verdict.className = `cut ${average === 0 ? "" : average > 0 ? "up" : "down"}`;
  const plural = (count: number) => (count > 1 ? `${count} jours` : "1 jour");
  const total = el("history-total");
  total.textContent = `Moyenne sur ${plural(recentDays)} · total ${signed(totalCents)}`;
  total.title = `Total sur ${plural(days)}`;
}

function draw(history: History): void {
  drawOutlook(history);
  periods = lastPeriods(history, unit, SLOTS[unit]);
  const results = periods.map(({ resultCents }) => resultCents);
  const visitors = periods.map(({ visitorsPerDay }) => visitorsPerDay);
  const known = (values: (number | null)[]) => values.filter((value) => value !== null);
  drawBars("plot-result", results, ticksOf(known(results), 100, 3), formatEuros, (cents) => (cents < 0 ? "loss" : "gain"));
  drawBars("plot-visitors", visitors, ticksOf(known(visitors), 10, 2), (count) => count.toLocaleString("fr-FR"), () => "count");
  drawLine("plot-rating", periods.map(({ rating }) => rating), [1, 3, 5], String);

  const labelEvery = unit === "day" ? 5 : 1;
  el("history-bars").style.setProperty("--slots", String(SLOTS[unit]));
  el("history-bars").replaceChildren(
    ...periods.map(({ number }) => {
      const slot = document.createElement("div");
      if (number % labelEvery === 0 || number === 1) {
        const label = document.createElement("span");
        label.textContent = String(number);
        slot.append(label);
      }
      return slot;
    }),
  );
  el("history-rows").replaceChildren(
    ...periods.toReversed().map((period) => {
      const row = document.createElement("li");
      row.textContent = describe(period);
      return row;
    }),
  );
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-period]")) {
    button.setAttribute("aria-pressed", String(button.dataset.period === unit));
  }
  select(null);
}

/** Appelé à chaque image : le dessin n'est refait que si un jour s'est terminé ou si la durée a changé. */
export function renderHistory(history: History, game: number): void {
  const signature = `${game} ${unit} ${history.length}`;
  if (signature === shown) return;
  shown = signature;
  draw(history);
}

export function prepareHistory(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-period]")) {
    button.addEventListener("click", () => {
      unit = button.dataset.period as PeriodUnit;
    });
  }
  const plot = el("history-bars");
  const pick = (event: PointerEvent) => {
    const { left, width } = plot.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * SLOTS[unit]);
    select(index >= 0 && index < periods.length ? index : null);
  };
  plot.addEventListener("pointermove", pick);
  plot.addEventListener("pointerdown", pick);
  plot.addEventListener("pointerleave", () => select(null));
  plot.addEventListener("blur", () => select(null));
  plot.addEventListener("keydown", (event) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0 || periods.length === 0) return;
    event.preventDefault();
    const from = selected ?? periods.length - (step < 0 ? 0 : 1);
    select(Math.min(periods.length - 1, Math.max(0, from + step)));
  });
}
