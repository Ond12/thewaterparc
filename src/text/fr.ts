import balance from "../catalog/balance.json" with { type: "json" };
import type { RefusalReason } from "../core/commands.ts";
import type { ModelId, Need } from "../core/catalog.ts";
import type { PeriodUnit } from "../core/history.ts";
import type { AwayReport, DayReport, GameEvent } from "../core/events.ts";
import { goalOf, goalProgressOf, type GoalId } from "../core/goals.ts";
import type { NextPurchase } from "../core/next.ts";
import type { PlaceReport, PlaceStatus } from "../core/places.ts";
import type { SaveProblem } from "../core/save.ts";
import { type Activity, type Complaint, type DeepReadonly, type GameState, type Phase, type Variable } from "../core/state.ts";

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
  invalidSpeed: "Vitesse inconnue : choisissez 0, 1/8, 1, 2, 4 ou 8.",
  invalidAmount: "Montant invalide.",
  unknownModel: "Cet élément n'existe pas dans le catalogue.",
  unknownBuilding: "Cet élément n'est pas dans le parc.",
  maxLevel: "Cet élément est déjà au niveau maximum.",
  notEnoughCash: "Il n'y a pas assez d'argent.",
  unknownVariable: "Variable inconnue : tapez « variables » pour voir la liste.",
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
/** Durée dans le parc, où une journée va de 9 h à 19 h : « 12 min » ou « 2 h 15 min ». */
export function formatWait(ticks: number): string {
  const minutes = Math.round(ticks / balance.ticksPerMinute);
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${minutes} min`;
  return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
}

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

export function describeGoal(id: GoalId): string {
  const goal = goalOf(id);
  switch (goal.kind) {
    case "own":
      return `Acheter : ${models[goal.model]}`;
    case "attractions":
      return goal.count === 1 ? "Acheter une attraction" : `Avoir ${goal.count} attractions différentes`;
    case "level":
      return `Monter une attraction au niveau ${goal.level}`;
    case "visitors":
      return `Accueillir ${goal.count} visiteurs en tout`;
    case "rating":
      return `Finir un jour avec une note de ${decimal(goal.rating)}`;
  }
}

/** Une ou deux récompenses sont nommées, au-delà un total suffit. */
export function describeRewards(rewards: readonly { goal: GoalId; rewardCents: number }[]): string {
  if (rewards.length > 2) {
    const total = rewards.reduce((sum, { rewardCents }) => sum + rewardCents, 0);
    return `${rewards.length} objectifs atteints, +${formatMoneyShort(total)}.`;
  }
  return rewards
    .map(({ goal, rewardCents }) => `Objectif atteint : ${describeGoal(goal)}, +${formatMoneyShort(rewardCents)}.`)
    .join(" ");
}

/** « 12 sur 100 », ou rien quand il n'y a qu'une chose à faire. */
export function describeGoalProgress(state: DeepReadonly<GameState>, id: GoalId): string {
  const { value, target } = goalProgressOf(state, id);
  // Arrondi vers le bas : une note de 2,96 ne doit pas s'afficher comme un 3 déjà atteint.
  return target === 1 ? "" : `${decimal(Math.floor(value * 10) / 10)} sur ${decimal(target)}`;
}

const describePurchase = ({ model, building, level }: NextPurchase) =>
  building === null ? models[model] : `${models[model]} niveau ${level}`;

/** Temps qu'il reste avant de pouvoir payer. */
function describeDelay({ missingCents, days }: NextPurchase): string {
  if (missingCents === 0) return "possible maintenant";
  if (days === null) return `il manque ${formatMoneyShort(missingCents)}`;
  return days < 1 ? "dans moins d'un jour" : `dans environ ${count(Math.ceil(days), "jour")}`;
}

export const describeNextPurchase = (next: NextPurchase): { name: string; delay: string; affordable: string } => ({
  name: `${describePurchase(next)}, ${formatMoneyShort(next.priceCents)}`,
  delay: describeDelay(next),
  affordable:
    next.missingCents === 0 || next.affordable === 0
      ? ""
      : next.affordable === 1
        ? "1 autre achat déjà possible"
        : `${next.affordable} autres achats déjà possibles`,
});

/** « 45 min », « 8 h » ou « 8 h 30 min ». */
function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${minutes} min`;
  return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
}

export function describeAbsence({ awayMs, days, visitors, incomeCents, costCents, gainCents }: DeepReadonly<AwayReport>): string {
  return [
    `Pendant votre absence de ${formatDuration(awayMs)}, le parc a tourné ${decimal(days)} jour${days >= 2 ? "s" : ""}`,
    count(visitors, "visiteur"),
    `recettes ${formatMoneyShort(incomeCents)}`,
    `coûts ${formatMoneyShort(costCents)}`,
    `gain ${formatMoneyShort(gainCents)}`,
  ].join(" · ") + ".";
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
    case "goalReached":
      return describeRewards([event]);
    case "cameBack":
      return describeAbsence(event.report);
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

/** Heure affichée dans le parc : « 13 h 20 ». */
export function formatClock(tick: number): string {
  const minutes = balance.openingHour * 60 + Math.floor(tick / balance.ticksPerMinute);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

export const formatSpeed = (speed: number): string => (speed === 0 ? "pause" : speed < 1 ? `x1/${1 / speed}` : `x${speed}`);
