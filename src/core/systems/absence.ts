import balance from "../../catalog/balance.json" with { type: "json" };
import type { AwayReport, Emit } from "../events.ts";
import { forecastOf } from "../forecast.ts";
import type { GameState } from "../state.ts";
import { updateAchievements } from "./achievements.ts";
import { earn } from "./finance.ts";

const MS_PER_MINUTE = 60_000;

/** En dessous, une absence ne compte pas : le parc reprend comme si de rien n'était. */
export const MIN_AWAY_MS = balance.away.minMinutes * MS_PER_MINUTE;

/**
 * Verse les gains du parc pendant que le jeu était fermé, sans plafond de durée.
 * Le jour en cours, l'historique et les objectifs ne bougent pas, mais les totaux des succès si. Null si l'absence ne rapporte rien.
 */
export function payAbsence(state: GameState, awayMs: number, emit: Emit): AwayReport | null {
  if (awayMs < MIN_AWAY_MS) return null;
  const days = awayMs / (balance.away.minutesPerDay * MS_PER_MINUTE);
  const day = forecastOf(state);
  const incomeCents = Math.round(day.incomeCents * days);
  const costCents = Math.round(day.costCents * days);
  const gainCents = incomeCents - costCents;
  // Une durée absurde donnerait un montant qui n'est plus exact.
  if (gainCents <= 0 || !Number.isSafeInteger(state.finance.cashCents + incomeCents)) return null;
  earn(state, gainCents);
  const report = { awayMs, days, visitors: Math.round(day.visitors * days), incomeCents, costCents, gainCents };
  const { records } = state;
  records.visitors += report.visitors;
  records.earnedCents += gainCents;
  records.awayMs = Math.max(records.awayMs, awayMs);
  emit({ type: "cameBack", report });
  updateAchievements(state, emit);
  return report;
}
