import type { RefusalReason } from "../core/commands.ts";
import type { ModelId, Need } from "../core/catalog.ts";
import type { Difficulty } from "../core/difficulty.ts";
import type { PeriodUnit } from "../core/history.ts";
import type { DayReport, GameEvent } from "../core/events.ts";
import type { PlaceReport, PlaceStatus } from "../core/places.ts";
import type { SaveProblem } from "../core/save.ts";
import { TICK_MS, type Activity, type Complaint, type DeepReadonly, type Phase, type Variable } from "../core/state.ts";

export const phases: Record<Phase, string> = {
  preparation: "Préparation",
  open: "Parc ouvert",
  report: "Bilan du soir",
};

export const models: Record<ModelId, string> = {
  paddlingPool: "Pataugeoire",
  smallPool: "Petit bassin",
  largePool: "Grand bassin",
  sportsPool: "Bassin sportif",
  straightSlide: "Toboggan droit",
  lazyRiver: "Rivière lente",
  tubeSlide: "Toboggan à bouées",
  wavePool: "Piscine à vagues",
  deckchairs: "Transats",
  toilets: "Toilettes",
  changingRooms: "Vestiaires",
  snackBar: "Snack",
};

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function findVariable(name: string): Variable | null {
  const entries = Object.entries(variables) as [Variable, { name: string }][];
  return entries.find(([, label]) => plain(label.name) === plain(name))?.[0] ?? null;
}

/** Retrouve un modèle par son nom, sans tenir compte des accents ni des majuscules. */
export function findModel(name: string): ModelId | null {
  const entries = Object.entries(models) as [ModelId, string][];
  return entries.find(([, label]) => plain(label) === plain(name))?.[0] ?? null;
}

export const refusals: Record<RefusalReason, string> = {
  alreadyOpen: "Le parc est déjà ouvert.",
  noChangingRooms: "Il faut acheter des vestiaires avant d'ouvrir le parc.",
  notOpen: "Le parc n'est pas ouvert.",
  invalidSpeed: "Vitesse inconnue : choisissez 0, 1, 2, 4, 8, 16, 32 ou 64.",
  invalidAmount: "Montant invalide.",
  unknownModel: "Cet élément n'existe pas dans le catalogue.",
  unknownBuilding: "Cet élément n'est pas dans le parc.",
  maxLevel: "Cet élément est déjà au niveau maximum.",
  notEnoughCash: "Il n'y a pas assez d'argent.",
  unknownVariable: "Variable inconnue : tapez « variables » pour voir la liste.",
  unknownDifficulty: "Difficulté inconnue : facile, normal, difficile, très difficile ou expert.",
};

export const saveProblems: Record<SaveProblem, string> = {
  unreadable: "Ce texte n'est pas une sauvegarde lisible.",
  newerVersion: "Cette sauvegarde vient d'une version plus récente du jeu.",
  invalid: "Cette sauvegarde est incomplète ou abîmée.",
};

export const needs: Record<Need, string> = {
  fun: "Amusement",
  hunger: "Faim",
  rest: "Repos",
  hygiene: "Hygiène",
};

export const difficulties: Record<Difficulty, string> = {
  easy: "Facile",
  normal: "Normal",
  hard: "Difficile",
  veryHard: "Très difficile",
  expert: "Expert",
};

export function findDifficulty(name: string): Difficulty | null {
  const entries = Object.entries(difficulties) as [Difficulty, string][];
  return entries.find(([, label]) => plain(label) === plain(name))?.[0] ?? null;
}

export const periodNames: Record<PeriodUnit, string> = { day: "Jour", month: "Mois", year: "Année" };

export const placeStatuses: Record<PlaceStatus, string> = {
  blocked: "Bloquant",
  busy: "Chargé",
  smooth: "Fluide",
  quiet: "Peu utilisé",
};

const decimal = (value: number, digits = 1) => value.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const percent = (value: number) => `${decimal(value, 0)} %`;
const count = (value: number, unit: string) => `${value} ${unit}${value > 1 ? "s" : ""}`;
export const formatWait = (ticks: number): string => `${decimal((ticks * TICK_MS) / 1000)} s`;

/** Résumé d'un élément en une ligne : son état et ce qui l'explique. */
export function summarizePlace({ status, visits, averageWaitTicks, queuePercent }: DeepReadonly<PlaceReport>): string {
  const reason =
    status === "blocked"
      ? `${formatWait(averageWaitTicks)} d'attente`
      : status === "busy"
        ? `une file ${percent(queuePercent)} du temps`
        : count(visits, "visite");
  return `${placeStatuses[status]} · ${reason}`;
}

/** Lignes du détail d'un élément, avec leur explication. */
export const placeRows: { label: string; hint: string; value: (report: DeepReadonly<PlaceReport>) => string }[] = [
  { label: "Visites", hint: "Nombre d'utilisations dans la journée", value: ({ visits }) => String(visits) },
  {
    label: "Popularité",
    hint: "Part des visites parmi les attractions, ou parmi les services",
    value: ({ sharePercent }) => (sharePercent === null ? "–" : percent(sharePercent)),
  },
  { label: "Remplissage", hint: "Part des places occupées, en moyenne", value: ({ fillPercent }) => percent(fillPercent) },
  { label: "Attente moyenne", hint: "Par visiteur, dans la file", value: ({ averageWaitTicks }) => formatWait(averageWaitTicks) },
  { label: "Attente maximum", hint: "La plus longue de la journée", value: ({ longestWaitTicks }) => formatWait(longestWaitTicks) },
  { label: "File maximum", hint: "Le plus de personnes en attente en même temps", value: ({ longestQueue }) => count(longestQueue, "personne") },
  { label: "Temps avec une file", hint: "Part de la journée où quelqu'un attend", value: ({ queuePercent }) => percent(queuePercent) },
  { label: "Abandons", hint: "Visiteurs partis de la file, lassés d'attendre", value: ({ gaveUp }) => String(gaveUp) },
];

const needOff = "Reste à 0 : plus de plainte, et plus personne ne cherche à le satisfaire.";

export const variables: Record<Variable, { name: string; whenOff: string }> = {
  satisfaction: { name: "Satisfaction", whenOff: "Ne monte et ne baisse plus." },
  fun: { name: needs.fun, whenOff: needOff },
  hunger: { name: needs.hunger, whenOff: needOff },
  rest: { name: needs.rest, whenOff: needOff },
  hygiene: { name: needs.hygiene, whenOff: needOff },
  queues: { name: "Files d'attente", whenOff: "Tout le monde entre aussitôt, même au-delà des places." },
  walking: { name: "Temps de marche", whenOff: "Les visiteurs vont d'un lieu à l'autre sans délai." },
  price: { name: "Prix du snack", whenOff: "Le prix du snack ne fait plus renoncer personne." },
  reputation: { name: "Effet de la note", whenOff: "La note du parc ne change plus le nombre de visiteurs." },
};

/** Ce que fait un visiteur, avec le nom du lieu quand il y en a un. */
export function describeActivity(activity: DeepReadonly<Activity>, place: string): string {
  switch (activity.kind) {
    case "idle":
      return "Choisit où aller";
    case "walking":
      return `Marche vers : ${place}`;
    case "queueing":
      return `Dans la file : ${place}`;
    case "using":
      return `En activité : ${place}`;
    case "strolling":
      return "Se promène";
    case "leaving":
      return "Quitte le parc";
  }
}

export const complaints: Record<Complaint, string> = {
  fun: "pas assez d'amusement",
  hunger: "rien à manger",
  rest: "pas d'endroit pour se reposer",
  hygiene: "pas de toilettes disponibles",
  queue: "trop d'attente",
  snackPrice: "snack trop cher",
};

export const formatRating = (rating: number | null): string =>
  rating === null ? "aucune note" : `${rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} sur 5`;

/** Effet de la note des derniers jours sur la fréquentation, en pourcentage. */
export function describeReputation({ rating, reputationFactor }: { rating: number | null; reputationFactor: number }): string {
  if (rating === null) return "pas encore de note";
  const change = Math.round((reputationFactor - 1) * 100);
  return `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)} % de visiteurs`;
}

function describeReport(report: DayReport): string {
  const parts = [
    `Jour ${report.day} : le parc ferme`,
    `${report.visitors} visiteurs`,
    `recettes ${formatMoney(report.incomeCents)}`,
    `coûts ${formatMoney(report.dailyCostCents)}${report.dailyCostCents < report.fullCostCents ? ` (réduits, au lieu de ${formatMoney(report.fullCostCents)})` : ""}`,
  ];
  if (report.averageRating !== null) parts.splice(2, 0, `note ${formatRating(report.averageRating)}`);
  if (report.mainComplaint) parts.push(`plainte principale : ${complaints[report.mainComplaint]}`);
  return `${parts.join(" · ")}.`;
}

export function describeEvent(event: GameEvent): string {
  switch (event.type) {
    case "dayStarted":
      return `Jour ${event.day} : le parc ouvre.`;
    case "dayEnded":
      return describeReport(event.report);
    case "built":
      return `Achat : ${models[event.model]} n° ${event.building}, ${formatMoney(event.costCents)}.`;
    case "upgraded":
      return `Amélioration : ${models[event.model]} n° ${event.building} passe au niveau ${event.level}, ${formatMoney(event.costCents)}.`;
    case "sold":
      return `Vente : ${models[event.model]} n° ${event.building}, ${formatMoney(event.refundCents)} récupérés${event.aidCents > 0 ? `, plus une aide de ${formatMoney(event.aidCents)} pour pouvoir rouvrir` : ""}.`;
  }
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const formatMoney = (cents: number): string => euros.format(cents / 100);

const compactEuros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 2 });
/** Dès le million : « 1,25 M € ». */
const millionsOf = (cents: number): string | null => (Math.abs(cents) >= 100_000_000 ? compactEuros.format(cents / 100) : null);

const shortEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  trailingZeroDisplay: "stripIfInteger",
});
/** Sans centimes quand le montant est rond : « 4 000 € », mais « 25,50 € ». */
export const formatMoneyShort = (cents: number): string => millionsOf(cents) ?? shortEuros.format(cents / 100);

const wholeEuros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
/** Pour les cases étroites : à l'euro près dès 100 €, avec les centimes en dessous. */
export const formatEuros = (cents: number): string => (Math.abs(cents) < 10_000 ? shortEuros.format(cents / 100) : (millionsOf(cents) ?? wholeEuros.format(cents / 100))).replace("-", "−");

export const formatFactor = (value: number): string => decimal(value, 2);

/** « 20 », « 20,5 » ou « 1 000.25 » en centimes, ou null si ce n'est pas un montant. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[\s€]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatTicks(ticks: number): string {
  const seconds = Math.floor((ticks * TICK_MS) / 1000);
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`;
}
