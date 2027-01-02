import { achievementOf, isAchievementId, newRecords, recordsFrom } from "./achievements.ts";
import { isAnimationId } from "./animations.ts";
import { BUFF_KEYS, BUFFS, FORCED, newBuffs } from "./buffs.ts";
import { isAttraction, isModelId, maxLevelOf, MIN_LEVEL, NEEDS, spentOn, capacityOf, type ModelId } from "./catalog.ts";
import { isGoalId } from "./goals.ts";
import { FAMILY_EVERY, MAX_WAITING, NEXT_WAITING_TICKS } from "./greeting.ts";
import { recordOf } from "./history.ts";
import { isSeed } from "./lib/random.ts";
import { isPearlKind, newPearls, MAX_STARS, RIPE_MS } from "./pearls.ts";
import { firstSeason, isThemeId } from "./season.ts";
import { JOBS, MAX_PER_JOB, noStaff } from "./staff.ts";
import { resultOf } from "./stats.ts";
import { allVariablesOn, COMPLAINTS, emptyDay, emptyPlace, newActions, newAnimations, newGreeting, PHASES, SAVE_VERSION, SPEEDS, TICKS_PER_DAY, type Building, type DayRecord, type DayStats, type GameState, type Visitor, VARIABLES } from "./state.ts";
import { isStatId, isTrainingKind, MAX_STAT_POINTS, newTraining, STATS, trainingOf, type TrainingKind } from "./training.ts";
import { isWeatherId, newWeather } from "./weather.ts";

export type SaveProblem = "unreadable" | "newerVersion" | "invalid";

export class SaveError extends Error {
  readonly problem: SaveProblem;
  constructor(problem: SaveProblem) {
    super(`Sauvegarde refusée : ${problem}`);
    this.name = "SaveError";
    this.problem = problem;
  }
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function deserialize(text: string): GameState {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveError("unreadable");
  }
  if (!isRecord(data) || !Number.isInteger(data.version)) throw new SaveError("invalid");
  if ((data.version as number) > SAVE_VERSION) throw new SaveError("newerVersion");
  const current = migrate(data);
  if (!isGameState(current)) throw new SaveError("invalid");
  return current;
}

/** Convertit une ancienne partie au format actuel, une version à la fois. */
function migrate(data: Record<string, unknown>): Record<string, unknown> {
  let current = data;
  if (current.version === 1) current = { ...current, version: 2, buildings: [], nextBuildingId: 1 };
  if (current.version === 2) {
    const finance = isRecord(current.finance) ? { ...current.finance, snackPriceCents: 500 } : null;
    current = { ...current, version: 3, finance, visitors: [], nextVisitorId: 1, today: emptyDay() };
  }
  if (current.version === 3) current = { ...current, version: 4, variables: allVariablesOn() };
  // Les versions 5 à 16 gardaient une difficulté : elle est retirée plus bas.
  if (current.version === 4) current = { ...current, version: 5 };
  if (current.version === 5) current = { ...current, version: 6, yesterday: null };
  if (current.version === 6) {
    const unknownCost = (day: unknown) => (isRecord(day) ? { ...day, dailyCostCents: null } : day);
    current = { ...current, version: 7, today: unknownCost(current.today), yesterday: unknownCost(current.yesterday) };
  }
  if (current.version === 7) current = { ...current, version: 8, history: historyBefore(current) };
  if (current.version === 8) {
    const withPlaces = (day: unknown) => (isRecord(day) ? { ...day, places: {} } : day);
    current = { ...current, version: 9, today: withPlaces(current.today), yesterday: withPlaces(current.yesterday) };
  }
  if (current.version === 9) current = { ...current, version: 10, history: recordsBefore(current) };
  if (current.version === 10) {
    const { variables } = current;
    current = { ...current, version: 11, variables: isRecord(variables) ? { ...variables, reputation: true } : variables };
  }
  // La version 12 autorise les attractions au-delà du niveau 3 : rien à convertir.
  if (current.version === 11) current = { ...current, version: 12 };
  // Depuis la version 13, le prix d'entrée suit le prestige du parc : il n'est plus gardé.
  if (current.version === 12) current = { ...current, version: 13, finance: withoutEntryPrice(current.finance) };
  // Depuis la version 14, la trésorerie n'est jamais négative : une dette est effacée.
  if (current.version === 13) current = { ...current, version: 14, finance: withoutDebt(current.finance) };
  // La version 15 divise l'entrée et le snack par 10, et tous les autres montants par 20 : le parc attire deux fois moins de monde.
  if (current.version === 14) current = { ...withSmallerAmounts(current), version: 15 };
  // La version 16 ajoute trois bassins : rien à convertir.
  if (current.version === 15) current = { ...current, version: 16 };
  // Depuis la version 17, il n'y a plus qu'une difficulté, celle du catalogue.
  if (current.version === 16) current = { ...withoutDifficulty(current), version: 17 };
  // La version 18 ajoute les objectifs. `GameSession.load` paie ceux déjà remplis.
  if (current.version === 17) current = { ...current, version: 18, goals: [] };
  // Depuis la version 19, le prix du snack suit l'entrée : le réglage, les budgets et leur plainte disparaissent. L'ancienne vitesse x32 devient x1.
  if (current.version === 18) current = { ...withoutSnackPrice(current), version: 19 };
  // La version 20 ajoute le personnel, la propreté et les pannes. Le parc reçoit une équipe à sa taille pour continuer comme avant.
  if (current.version === 19) current = { ...withStaff(current), version: 20 };
  // La version 21 ajoute les animations, avec une jauge pleine, les pourboires et le coup de main.
  if (current.version === 20) current = { ...current, version: 21, animations: newAnimations(), ...newActions() };
  // Depuis la version 22, chaque élément ne s'achète qu'une fois.
  if (current.version === 21) current = { ...withoutDoubles(current), version: 22 };
  // La version 23 ajoute cinq attractions et les effets uniques.
  if (current.version === 22) {
    const { variables } = current;
    current = { ...current, version: 23, variables: isRecord(variables) ? { ...variables, effects: true } : variables };
  }
  // La version 24 ajoute la météo.
  if (current.version === 23) {
    const { seed, variables } = current;
    const weather = isSeed(seed) ? newWeather(seed) : null;
    current = { ...current, version: 24, weather, variables: isRecord(variables) ? { ...variables, weather: true } : variables };
  }
  // La version 25 ajoute les succès. `GameSession.load` donne ceux déjà remplis.
  if (current.version === 24) current = { ...withAchievements(current), version: 25 };
  // La version 26 ajoute les buffs. Les séries déjà comptées pour les succès continuent.
  if (current.version === 25) current = { ...withBuffs(current), version: 26 };
  // La version 27 ajoute les formations des chefs d'équipe.
  if (current.version === 26) {
    const { variables } = current;
    current = { ...current, version: 27, training: newTraining(), variables: isRecord(variables) ? { ...variables, training: true } : variables };
  }
  // La version 28 ajoute l'accueil à l'entrée, avec une file déjà formée.
  if (current.version === 27) current = { ...current, version: 28, greeting: newGreeting() };
  // La version 29 ajoute les saisons. Le meilleur prix d'entrée repart de celui du parc actuel.
  if (current.version === 28) {
    const { variables } = current;
    current = { ...current, version: 29, season: firstSeason(), variables: isRecord(variables) ? { ...variables, seasons: true } : variables };
  }
  // Depuis la version 30, le joueur ne choisit plus la vitesse : l'objectif « passer en x2 » disparaît.
  if (current.version === 29) {
    const { goals } = current;
    current = { ...current, version: 30, goals: Array.isArray(goals) ? goals.filter((id) => id !== "speed") : goals };
  }
  // La version 31 ajoute l'huître, ses perles et les étoiles.
  if (current.version === 30) {
    const { seed, variables } = current;
    current = { ...current, version: 31, pearls: isSeed(seed) ? newPearls(seed) : null, variables: isRecord(variables) ? { ...variables, pearls: true } : variables };
  }
  // La version 32 ajoute le pourboire doré.
  if (current.version === 31) {
    const { tips } = current;
    current = { ...current, version: 32, tips: isRecord(tips) && isRecord(tips.offered) ? { ...tips, offered: { ...tips.offered, golden: false } } : tips };
  }
  // La version 33 ajoute les succès des perles et des étoiles.
  if (current.version === 32) current = { ...withPearlRecords(current), version: 33 };
  return current;
}

/** Les perles déjà cueillies : celles en réserve, et celles payées pour les étoiles. */
function withPearlRecords(data: Record<string, unknown>): Record<string, unknown> {
  const { pearls, records } = data;
  // Une partie abîmée reste telle quelle : elle sera refusée ensuite.
  if (!arePearls(pearls) || !isRecord(records)) return data;
  const { held, stars } = pearls as GameState["pearls"];
  const spent = Object.values(stars).reduce((sum, count) => sum + (count * (count + 1)) / 2, 0);
  return { ...data, records: { ...records, pearls: held + spent, goldenPearls: 0, lostPearls: 0 } };
}

function withBuffs(data: Record<string, unknown>): Record<string, unknown> {
  const { records, today, yesterday, variables } = data;
  const withCounts = (day: unknown) => (isRecord(day) ? { ...day, bonusRest: 0, hungry: 0 } : day);
  const buffs = newBuffs();
  if (hasAll(records, ["soundStreak", "ratingStreak"], isCount)) {
    const { soundStreak, ratingStreak } = records as Pick<GameState["records"], "soundStreak" | "ratingStreak">;
    Object.assign(buffs.days, { oiledMachines: soundStreak, wordOfMouth: ratingStreak });
  }
  return { ...data, buffs, today: withCounts(today), yesterday: withCounts(yesterday), variables: isRecord(variables) ? { ...variables, buffs: true } : variables };
}

function withAchievements(data: Record<string, unknown>): Record<string, unknown> {
  const { history, today, yesterday } = data;
  const withBonus = (day: unknown) => (isRecord(day) ? { ...day, bonusCents: 0 } : day);
  const days = Array.isArray(history) ? history.filter(isDayRecord) : [];
  return { ...data, achievements: {}, records: recordsFrom(days), today: withBonus(today), yesterday: withBonus(yesterday) };
}

/**
 * Garde le meilleur exemplaire de chaque élément. Un service prend le niveau qui conserve les places de tous ses doubles.
 * Une attraction en double n'attirait personne : elle est remboursée en entier.
 */
function withoutDoubles(data: Record<string, unknown>): Record<string, unknown> {
  const { buildings, finance, visitors } = data;
  // Un parc abîmé reste tel quel : il sera refusé ensuite.
  if (!areBuildings(buildings, Infinity) || !isRecord(finance) || !Array.isArray(visitors)) return data;
  const kept = new Map<ModelId, Building>();
  for (const building of buildings) {
    const best = kept.get(building.model);
    if (!best || building.level > best.level) kept.set(building.model, building);
  }
  let refundCents = 0;
  for (const [model, best] of kept) {
    const all = buildings.filter((building) => building.model === model);
    if (all.length === 1) continue;
    if (isAttraction(model)) {
      for (const { level } of all.filter((building) => building !== best)) refundCents += spentOn(model, level);
      continue;
    }
    const seats = all.reduce((sum, { level }) => sum + capacityOf(model, level), 0);
    let { level } = best;
    while (level < maxLevelOf(model) && capacityOf(model, level) < seats) level += 1;
    kept.set(model, { ...best, level });
  }
  const list = [...kept.values()].sort((a, b) => a.id - b.id);
  const ids = new Set(list.map(({ id }) => id));
  const settled = (visitor: unknown) =>
    isRecord(visitor) && isRecord(visitor.activity) && "building" in visitor.activity && !ids.has(visitor.activity.building as number)
      ? { ...visitor, activity: { kind: "idle" } }
      : visitor;
  return { ...data, buildings: list, finance: { ...finance, cashCents: (finance.cashCents as number) + refundCents }, visitors: visitors.map(settled) };
}

function withStaff(data: Record<string, unknown>): Record<string, unknown> {
  const { buildings, today, yesterday, visitors, variables } = data;
  const list = Array.isArray(buildings) ? buildings.filter(isRecord) : [];
  const attractions = new Set(list.map(({ model }) => model).filter((model) => isModelId(model) && isAttraction(model))).size;
  const withComplaints = (item: unknown) =>
    isRecord(item) && isRecord(item.complaints) ? { ...item, complaints: { ...item.complaints, dirt: 0, breakdown: 0 } } : item;
  const withDay = (day: unknown) => {
    const changed = withComplaints(day);
    if (!isRecord(changed) || !isRecord(changed.places)) return changed;
    const places = Object.entries(changed.places).map(([id, place]) => [id, isRecord(place) ? { ...place, dirtyTicks: 0, brokenTicks: 0 } : place]);
    return { ...changed, places: Object.fromEntries(places), staff: noStaff(), work: noStaff() };
  };
  return {
    ...data,
    staff: { lifeguard: attractions, cleaner: Math.ceil(list.length / 4), technician: Math.floor(attractions / 3) },
    buildings: Array.isArray(buildings)
      ? buildings.map((item) => (isRecord(item) ? { ...item, cleanliness: 100, tooDirty: false, wear: 0, repairTicks: null } : item))
      : buildings,
    today: withDay(today),
    yesterday: withDay(yesterday),
    visitors: Array.isArray(visitors) ? visitors.map(withComplaints) : visitors,
    variables: isRecord(variables) ? { ...variables, lifeguards: true, cleanliness: true, breakdowns: true } : variables,
  };
}

function withoutEntryPrice(finance: unknown): unknown {
  if (!isRecord(finance)) return finance;
  const { entryPriceCents: _, ...others } = finance;
  return others;
}

const divided = (value: unknown, by: number) => (typeof value === "number" ? Math.round(value / by) + 0 : value);

function withSmallerAmounts(data: Record<string, unknown>): Record<string, unknown> {
  const change = (value: unknown, divisors: Record<string, number>) =>
    isRecord(value)
      ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key in divisors ? divided(item, divisors[key]!) : item]))
      : value;
  const smallerDay = (day: unknown) => {
    const changed = change(day, { entryIncomeCents: 20, snackIncomeCents: 20, dailyCostCents: 20 });
    if (!isRecord(changed) || !isRecord(changed.places)) return changed;
    const places = Object.entries(changed.places).map(([id, place]) => [id, change(place, { incomeCents: 20 })]);
    return { ...changed, places: Object.fromEntries(places) };
  };
  const { finance, today, yesterday, history, visitors } = data;
  return {
    ...data,
    finance: change(finance, { cashCents: 20, snackPriceCents: 10 }),
    today: smallerDay(today),
    yesterday: smallerDay(yesterday),
    history: Array.isArray(history) ? history.map((day) => change(day, { resultCents: 20 })) : history,
    visitors: Array.isArray(visitors) ? visitors.map((visitor) => change(visitor, { snackBudgetCents: 10 })) : visitors,
  };
}

function withoutDifficulty(data: Record<string, unknown>): Record<string, unknown> {
  const { difficulty: _, ...others } = data;
  return others;
}

const without = (value: unknown, key: string): unknown =>
  isRecord(value) ? Object.fromEntries(Object.entries(value).filter(([name]) => name !== key)) : value;

function withoutSnackPrice(data: Record<string, unknown>): Record<string, unknown> {
  const { clock, finance, today, yesterday, visitors, variables } = data;
  const withoutComplaint = (item: unknown) =>
    isRecord(item) ? { ...item, complaints: without(item.complaints, "snackPrice") } : item;
  return {
    ...data,
    clock: isRecord(clock) ? { ...clock, speed: convertedSpeed(clock.speed) } : clock,
    finance: without(finance, "snackPriceCents"),
    today: withoutComplaint(today),
    yesterday: withoutComplaint(yesterday),
    visitors: Array.isArray(visitors) ? visitors.map((item) => without(withoutComplaint(item), "snackBudgetCents")) : visitors,
    variables: without(variables, "price"),
  };
}

/** Les vitesses plus lentes que l'ancien x32 passent à la vitesse normale. */
function convertedSpeed(speed: unknown): unknown {
  if (![0, 1, 2, 4, 8, 16, 32, 64].includes(speed as number)) return NaN;
  return speed === 0 ? 0 : speed === 64 ? 2 : 1;
}

function withoutDebt(finance: unknown): unknown {
  if (!isRecord(finance) || typeof finance.cashCents !== "number") return finance;
  return { ...finance, cashCents: Math.max(0, finance.cashCents) };
}

/** Avant la version 10, l'historique ne gardait que le résultat. Les deux derniers jours se complètent avec leurs chiffres. */
function recordsBefore({ clock, history, today, yesterday }: Record<string, unknown>): unknown {
  if (!Array.isArray(history)) return history;
  const records = history.map((resultCents: unknown) => ({ resultCents, visitors: null, rating: null }) as DayRecord);
  const recent = isRecord(clock) && clock.phase === "report" ? [today, yesterday] : [yesterday];
  recent.forEach((day, i) => {
    const record = records.at(-1 - i);
    if (record && isDayStats(day)) Object.assign(record, recordOf(day), { resultCents: record.resultCents });
  });
  return records;
}

/** Les jours passés sont inconnus, sauf ceux dont la partie garde encore les chiffres. */
function historyBefore({ clock, today, yesterday }: Record<string, unknown>): (number | null)[] {
  const closed = isRecord(clock) ? closedDaysOf(clock) : 0;
  // Une partie abîmée peut annoncer un nombre de jours absurde : elle sera refusée ensuite.
  if (!Number.isSafeInteger(closed) || closed < 1 || closed > 100_000) return [];
  const history = Array<number | null>(closed).fill(null);
  const recent = isRecord(clock) && clock.phase === "report" ? [today, yesterday] : [yesterday];
  recent.forEach((day, i) => {
    if (closed - 1 - i >= 0 && hasDayFigures(day)) history[closed - 1 - i] = resultOf({ ...day, bonusCents: 0 });
  });
  return history;
}

const closedDaysOf = ({ day, phase }: Record<string, unknown>) => (day as number) - (phase === "report" ? 0 : 1);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGameState(data: Record<string, unknown>): data is GameState {
  const { version, seed, rng, clock, finance, buildings, nextBuildingId, visitors, nextVisitorId, today, variables } = data;
  if (version !== SAVE_VERSION || !isSeed(seed) || !isSeed(rng)) return false;
  if (!isRecord(clock) || !isRecord(finance)) return false;
  const { day, tick, phase, speed } = clock;
  if (!Number.isSafeInteger(day) || (day as number) < 1) return false;
  if (!Number.isSafeInteger(tick) || !isTickOf(phase, tick as number)) return false;
  if (!(SPEEDS as readonly unknown[]).includes(speed)) return false;
  const { cashCents } = finance;
  return (
    isCount(cashCents) &&
    Number.isSafeInteger(nextBuildingId) &&
    areBuildings(buildings, nextBuildingId as number) &&
    new Set(buildings.map(({ model }) => model)).size === buildings.length &&
    Number.isSafeInteger(nextVisitorId) &&
    areVisitors(visitors, nextVisitorId as number, new Set(buildings.map(({ id }) => id))) &&
    (phase === "open" || visitors.length === 0) &&
    isDayStats(today) &&
    (data.yesterday === null || isDayStats(data.yesterday)) &&
    Array.isArray(data.history) &&
    data.history.length === closedDaysOf(clock) &&
    data.history.every(isDayRecord) &&
    areGoals(data.goals) &&
    areAchievements(data.achievements) &&
    hasAll(data.records, Object.keys(newRecords()), isPositive) &&
    areBuffs(data.buffs) &&
    areAnimations(data.animations) &&
    areTips(data.tips) &&
    isWeather(data.weather) &&
    isTraining(data.training) &&
    arePearls(data.pearls) &&
    isGreeting(data.greeting) &&
    isSeason(data.season) &&
    hasAll(data.help, ["waitTicks"], isCount) &&
    hasAll(data.staff, JOBS, (count) => isCount(count) && (count as number) <= MAX_PER_JOB) &&
    hasAll(variables, VARIABLES, (value) => typeof value === "boolean")
  );
}

const areGoals = (list: unknown) => Array.isArray(list) && list.every(isGoalId) && new Set(list).size === list.length;

const areAchievements = (value: unknown) =>
  isRecord(value) && Object.entries(value).every(([id, tier]) => isAchievementId(id) && isCount(tier) && tier !== 0 && (tier as number) <= achievementOf(id).steps.length);

const areBuffs = (value: unknown) =>
  isRecord(value) &&
  hasAll(value.days, BUFFS, isCount) &&
  Array.isArray(value.lostToday) &&
  value.lostToday.every((id) => (BUFFS as unknown[]).includes(id)) &&
  new Set(value.lostToday).size === value.lostToday.length &&
  (value.forced === undefined || (isRecord(value.forced) && Object.entries(value.forced).every(([id, mode]) => (BUFF_KEYS as readonly string[]).includes(id) && (FORCED as readonly unknown[]).includes(mode))));
const isPositive = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0;

const areAnimations = (value: unknown) =>
  isRecord(value) &&
  isCount(value.chargeTicks) &&
  (value.running === null || (isRecord(value.running) && isAnimationId(value.running.kind) && isCount(value.running.ticksLeft) && value.running.ticksLeft !== 0));

const areTips = (value: unknown) =>
  isRecord(value) &&
  isCount(value.waitTicks) &&
  (value.offered === null || (hasAll(value.offered, ["cents", "ticksLeft"], isCount) && (value.offered as { ticksLeft: number }).ticksLeft > 0 && typeof (value.offered as { golden?: unknown }).golden === "boolean"));

const isGreeting = (value: unknown) =>
  hasAll(value, ["waiting", "nextTicks", "streak"], isCount) &&
  (value as GameState["greeting"]).waiting <= MAX_WAITING &&
  (value as GameState["greeting"]).nextTicks <= NEXT_WAITING_TICKS &&
  (value as GameState["greeting"]).streak < FAMILY_EVERY;

const isSeason = (value: unknown) =>
  hasAll(value, ["number", "recordCents", "bestCents", "pastDays"], isCount) &&
  (value as GameState["season"]).number >= 1 &&
  ((value as GameState["season"]).number === 1 ? (value as GameState["season"]).theme === null : isThemeId((value as GameState["season"]).theme));

const isWeather = (value: unknown) =>
  isRecord(value) &&
  isSeed(value.rng) &&
  isPeriod(value.kind, value.daysLeft) &&
  isRecord(value.next) &&
  isPeriod(value.next.kind, value.next.days);

const isCourse = (value: unknown): value is Record<string, unknown> => isRecord(value) && isStatId(value.stat) && isTrainingKind(value.kind);

const isTraining = (value: unknown) =>
  isRecord(value) &&
  hasAll(value.points, STATS, (points) => isCount(points) && (points as number) <= MAX_STAT_POINTS) &&
  hasAll(value.restMs, JOBS, isPositive) &&
  (value.returned === null || isCourse(value.returned)) &&
  (value.running === null ||
    (isCourse(value.running) && isPositive(value.running.leftMs) && value.running.leftMs !== 0 && (value.running.leftMs as number) <= trainingOf(value.running.kind as TrainingKind).durationMs));

const arePearls = (value: unknown) =>
  isRecord(value) &&
  isSeed(value.rng) &&
  isPearlKind(value.kind) &&
  isPositive(value.leftMs) &&
  (value.leftMs as number) <= RIPE_MS &&
  isCount(value.held) &&
  isRecord(value.stars) &&
  Object.entries(value.stars).every(([model, stars]) => isModelId(model) && isCount(stars) && (stars as number) <= MAX_STARS);

const isPeriod = (kind: unknown, days: unknown) => isWeatherId(kind) && isCount(days) && days !== 0;

const isCount = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const isLevel = (value: unknown) => typeof value === "number" && value >= 0 && value <= 100;
const hasAll = (value: unknown, keys: readonly string[], check: (item: unknown) => boolean) =>
  isRecord(value) && keys.every((key) => check(value[key]));

function isDayStats(value: unknown): value is DayStats {
  return hasDayFigures(value) && isCount(value.bonusCents) && isCount(value.bonusRest) && isCount(value.hungry) && isRecord(value.places) && Object.values(value.places).every(isPlace) && hasAll(value.staff, JOBS, isCount) && hasAll(value.work, JOBS, isCount);
}

const isDayRecord = (value: unknown): value is DayRecord =>
  isRecord(value) &&
  (value.resultCents === null || Number.isSafeInteger(value.resultCents)) &&
  (value.visitors === null || isCount(value.visitors)) &&
  (value.rating === null || (typeof value.rating === "number" && value.rating >= 1 && value.rating <= 5));

const isPlace = (value: unknown) => hasAll(value, Object.keys(emptyPlace()), isCount);

/** Les chiffres de base d'une journée, sans le détail de chaque élément. */
function hasDayFigures(value: unknown): value is DayStats {
  if (!isRecord(value) || (value.dailyCostCents !== null && !isCount(value.dailyCostCents))) return false;
  return (
    hasAll(value, ["arrivals", "departures", "ratingSum", "entryIncomeCents", "snackIncomeCents"], isCount) &&
    hasAll(value.complaints, COMPLAINTS, isCount)
  );
}

function areVisitors(list: unknown, nextId: number, buildings: Set<number>): list is Visitor[] {
  if (!Array.isArray(list)) return false;
  let previous = 0;
  for (const item of list) {
    if (!isRecord(item) || !Number.isSafeInteger(item.id) || (item.id as number) <= previous) return false;
    if (!hasAll(item.needs, NEEDS, isLevel) || !isLevel(item.satisfaction)) return false;
    if (item.lastBuilding !== null && !isCount(item.lastBuilding)) return false;
    if (!isCount(item.leaveAt)) return false;
    if (!hasAll(item.complaints, COMPLAINTS, isCount) || !isActivity(item.activity, buildings)) return false;
    previous = item.id as number;
  }
  return nextId > previous;
}

function isActivity(value: unknown, buildings: Set<number>): boolean {
  if (!isRecord(value)) return false;
  const inBuilding = buildings.has(value.building as number);
  switch (value.kind) {
    case "idle":
      return true;
    case "walking":
    case "using":
      return inBuilding && isCount(value.ticksLeft);
    case "queueing":
      return inBuilding && isCount(value.since);
    case "strolling":
    case "leaving":
      return isCount(value.ticksLeft);
    default:
      return false;
  }
}

function areBuildings(list: unknown, nextId: number): list is Building[] {
  if (!Array.isArray(list)) return false;
  // Les numéros sont donnés dans l'ordre d'achat : ils sont donc croissants, et tous sous le prochain.
  let previous = 0;
  for (const item of list) {
    if (!isRecord(item) || !isModelId(item.model)) return false;
    const { id, level } = item as { id: number; level: number };
    if (!Number.isSafeInteger(id) || id <= previous) return false;
    if (!Number.isInteger(level) || level < MIN_LEVEL || level > maxLevelOf(item.model)) return false;
    if (!isLevel(item.cleanliness) || !isLevel(item.wear) || typeof item.tooDirty !== "boolean") return false;
    if (item.repairTicks !== null && !(isPositive(item.repairTicks) && isAttraction(item.model))) return false;
    previous = id;
  }
  return nextId > previous;
}

function isTickOf(phase: unknown, tick: number): boolean {
  if (!(PHASES as readonly unknown[]).includes(phase)) return false;
  if (phase === "preparation") return tick === 0;
  if (phase === "open") return tick >= 0 && tick < TICKS_PER_DAY;
  return tick === TICKS_PER_DAY;
}
