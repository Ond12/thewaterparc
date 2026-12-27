import type { RefusalReason } from "../core/commands.ts";
import type { ModelId } from "../core/catalog.ts";
import type { GameEvent } from "../core/events.ts";
import type { SaveProblem } from "../core/save.ts";
import { TICK_MS, type Phase } from "../core/state.ts";

export const phases: Record<Phase, string> = {
  preparation: "Préparation",
  open: "Parc ouvert",
  report: "Bilan du soir",
};

export const models: Record<ModelId, string> = {
  paddlingPool: "Pataugeoire",
  straightSlide: "Toboggan droit",
  lazyRiver: "Rivière lente",
  tubeSlide: "Toboggan à bouées",
  wavePool: "Piscine à vagues",
  deckchairs: "Transats",
  toilets: "Toilettes",
  changingRooms: "Vestiaires",
  snackBar: "Snack",
};

/** Retrouve un modèle par son nom, sans tenir compte des accents ni des majuscules. */
export function findModel(name: string): ModelId | null {
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const entries = Object.entries(models) as [ModelId, string][];
  return entries.find(([, label]) => plain(label) === plain(name))?.[0] ?? null;
}

export const refusals: Record<RefusalReason, string> = {
  alreadyOpen: "Le parc est déjà ouvert.",
  noChangingRooms: "Il faut acheter des vestiaires avant d'ouvrir le parc.",
  notOpen: "Le parc n'est pas ouvert.",
  invalidSpeed: "Vitesse inconnue : choisissez 0, 1, 2 ou 4.",
  invalidAmount: "Montant invalide.",
  unknownModel: "Cet élément n'existe pas dans le catalogue.",
  unknownBuilding: "Cet élément n'est pas dans le parc.",
  maxLevel: "Cet élément est déjà au niveau maximum.",
  notEnoughCash: "Il n'y a pas assez d'argent.",
};

export const saveProblems: Record<SaveProblem, string> = {
  unreadable: "Ce texte n'est pas une sauvegarde lisible.",
  newerVersion: "Cette sauvegarde vient d'une version plus récente du jeu.",
  invalid: "Cette sauvegarde est incomplète ou abîmée.",
};

export function describeEvent(event: GameEvent): string {
  switch (event.type) {
    case "dayStarted":
      return `Jour ${event.day} : le parc ouvre.`;
    case "dayEnded":
      return `Jour ${event.day} : le parc ferme. Coûts du jour : ${formatMoney(event.dailyCostCents)}.`;
    case "built":
      return `Achat : ${models[event.model]} n° ${event.building}, ${formatMoney(event.costCents)}.`;
    case "upgraded":
      return `Amélioration : ${models[event.model]} n° ${event.building} passe au niveau ${event.level}, ${formatMoney(event.costCents)}.`;
    case "sold":
      return `Vente : ${models[event.model]} n° ${event.building}, ${formatMoney(event.refundCents)} récupérés.`;
  }
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const formatMoney = (cents: number): string => euros.format(cents / 100);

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
