import type { RefusalReason } from "../core/commands.ts";
import type { GameEvent } from "../core/events.ts";
import type { SaveProblem } from "../core/save.ts";
import { TICK_MS, type Phase } from "../core/state.ts";

export const phases: Record<Phase, string> = {
  preparation: "Préparation",
  open: "Parc ouvert",
  report: "Bilan du soir",
};

export const refusals: Record<RefusalReason, string> = {
  alreadyOpen: "Le parc est déjà ouvert.",
  notOpen: "Le parc n'est pas ouvert.",
  invalidSpeed: "Vitesse inconnue : choisissez 0, 1, 2 ou 4.",
  invalidAmount: "Montant invalide.",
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
      return `Jour ${event.day} : le parc ferme.`;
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
