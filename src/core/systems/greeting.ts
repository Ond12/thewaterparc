import type { Emit } from "../events.ts";
import { FAMILY_EVERY, MAX_WAITING, nextGreetingOf, NEXT_WAITING_TICKS } from "../greeting.ts";
import type { GameState } from "../state.ts";
import { earn } from "./finance.ts";

/** La file de l'entrée se reforme seulement quand le parc est ouvert. */
export function updateGreeting({ greeting }: GameState): void {
  if (greeting.waiting >= MAX_WAITING) return;
  greeting.nextTicks -= 1;
  if (greeting.nextTicks > 0) return;
  greeting.waiting += 1;
  greeting.nextTicks = NEXT_WAITING_TICKS;
}

/** Accueille une personne de la file. Cet argent ne compte pas dans les recettes du jour, et la foule du parc ne change pas. */
export function greet(state: GameState, emit: Emit): boolean {
  const { greeting } = state;
  if (greeting.waiting === 0) return false;
  const { cents, family } = nextGreetingOf(state);
  greeting.waiting -= 1;
  greeting.streak = (greeting.streak + 1) % FAMILY_EVERY;
  earn(state, cents);
  state.records.earnedCents += cents;
  emit({ type: "greeted", cents, family });
  return true;
}
