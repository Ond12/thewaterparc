import { dailyCostsOf } from "./costs.ts";
import type { Emit } from "./events.ts";
import { recordOf } from "./history.ts";
import type { GameState } from "./state.ts";
import { dayReport } from "./stats.ts";
import { recordDay, updateAchievements } from "./systems/achievements.ts";
import { updateAnimations } from "./systems/animations.ts";
import { updateAttractions } from "./systems/attractions.ts";
import { payDailyCosts } from "./systems/finance.ts";
import { countBuffDays, watchFaults } from "./systems/buffs.ts";
import { updateGreeting } from "./systems/greeting.ts";
import { updateGoals } from "./systems/goals.ts";
import { updateMaintenance } from "./systems/maintenance.ts";
import { updateSeason } from "./systems/season.ts";
import { updateTips } from "./systems/tips.ts";
import { advanceClock, closeDay, isClosingTime } from "./systems/time.ts";
import { sendEveryoneHome, updateArrivals, updateVisitors } from "./systems/visitors.ts";

/** Un tour de simulation. L'ordre des systèmes est fixé ici, et seulement ici. */
export function runTick(state: GameState, emit: Emit): void {
  advanceClock(state);
  updateArrivals(state);
  updateAttractions(state, emit);
  updateMaintenance(state, emit);
  watchFaults(state, emit);
  const ratings = updateVisitors(state);
  updateTips(state, ratings, emit);
  updateAnimations(state, emit);
  updateGreeting(state);
  if (isClosingTime(state)) endDay(state, emit);
  updateGoals(state, emit);
}

function endDay(state: GameState, emit: Emit): void {
  sendEveryoneHome(state);
  const fullCostCents = dailyCostsOf(state);
  const dailyCostCents = payDailyCosts(state, fullCostCents);
  state.today.dailyCostCents = dailyCostCents;
  state.history.push(recordOf(state.today));
  recordDay(state);
  closeDay(state, dayReport(state, dailyCostCents, fullCostCents), emit);
  countBuffDays(state, emit);
  updateSeason(state, emit);
  updateAchievements(state, emit);
}
