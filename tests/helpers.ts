import { GOALS } from "../src/core/goals.ts";
import { GameSession } from "../src/core/session.ts";

/** Partie dont les objectifs sont déjà payés : la caisse ne bouge que par le parc et les achats. */
export function startWithoutGoals(seed: number): GameSession {
  return GameSession.load(JSON.stringify({ ...GameSession.create(seed).state, goals: GOALS }));
}

/** Coupe le personnel, la propreté, les pannes et les effets uniques, pour tester le reste sans eux. */
export function withoutUpkeep(session: GameSession): GameSession {
  for (const variable of ["lifeguards", "cleanliness", "breakdowns", "effects"] as const) session.admin({ type: "setVariable", variable, on: false });
  return session;
}
