import { lastPeriods, outlookOf, PERIOD_DAYS, type History, type Period, type PeriodUnit } from "../core/history.ts";
import { formatEuros, periodNames } from "../text/fr.ts";

/** Nombre de barres affichées au maximum pour chaque durée. */
const SLOTS: Record<PeriodUnit, number> = { day: 30, month: 12, year: 10 };

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const signed = (cents: number) => `${cents > 0 ? "+" : ""}${formatEuros(cents)}`;

let unit: PeriodUnit = "day";
let shown = "";
let periods: Period[] = [];
/** Barre montrée par la souris ou le clavier ; null : la plus récente. */
let selected: number | null = null;

function describe({ number, firstDay, lastDay, knownDays, resultCents }: Period): string {
  const size = PERIOD_DAYS[unit];
  const days = size === 1 ? "" : ` (jours ${firstDay} à ${lastDay})`;
  const partial = knownDays > 0 && knownDays < size ? `, ${knownDays} jours comptés sur ${size}` : "";
  const result = resultCents === null ? "résultat non enregistré" : signed(resultCents);
  return `${periodNames[unit]} ${number}${days} : ${result}${partial}`;
}

/** Des graduations rondes, qui passent toujours par zéro. */
function ticksOf(values: number[]): number[] {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const rough = Math.max(top - bottom, 10_000) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
  const low = Math.floor(bottom / step);
  const high = Math.max(low + 1, Math.ceil(top / step));
  return Array.from({ length: high - low + 1 }, (_, i) => (low + i) * step);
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
  el("history-outlook").hidden = outlook === null;
  if (!outlook) return;
  const { recentAverageCents: average, recentDays, totalCents, days } = outlook;
  const verdict = el("history-verdict");
  verdict.textContent =
    average === 0 ? "Vous êtes à l'équilibre" : `Vous ${average > 0 ? "gagnez" : "perdez"} ${formatEuros(Math.abs(average))} par jour`;
  verdict.className = average === 0 ? "" : average > 0 ? "up" : "down";
  const plural = (count: number) => (count > 1 ? `${count} jours` : "1 jour");
  el("history-total").textContent = `En moyenne sur ${plural(recentDays)}. Total : ${signed(totalCents)} en ${plural(days)}.`;
}

function draw(history: History): void {
  drawOutlook(history);
  periods = lastPeriods(history, unit, SLOTS[unit]);
  const ticks = ticksOf(periods.map(({ resultCents }) => resultCents ?? 0));
  const low = ticks[0]!;
  const range = ticks.at(-1)! - low;
  const percent = (cents: number) => `${(cents / range) * 100}%`;

  el("history-grid").replaceChildren(
    ...ticks.map((tick) => {
      const line = document.createElement("div");
      line.style.bottom = percent(tick - low);
      line.className = tick === 0 ? "zero" : "";
      const label = document.createElement("span");
      label.textContent = formatEuros(tick);
      line.append(label);
      return line;
    }),
  );
  const labelEvery = unit === "day" ? 5 : 1;
  el("history-bars").style.setProperty("--slots", String(SLOTS[unit]));
  el("history-bars").replaceChildren(
    ...periods.map(({ number, resultCents }) => {
      const slot = document.createElement("div");
      if (resultCents !== null) {
        const bar = document.createElement("i");
        bar.className = resultCents < 0 ? "loss" : "gain";
        bar.style.height = percent(Math.abs(resultCents));
        bar.style.bottom = percent(Math.min(resultCents, 0) - low);
        slot.append(bar);
      }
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
  el("history-details").hidden = periods.length === 0;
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
