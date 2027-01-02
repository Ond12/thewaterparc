import achievementSettings from "../catalog/achievements.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import buffSettings from "../catalog/buffs.json" with { type: "json" };
import { achievementBonusOf, achievementOf, ACHIEVEMENTS, measureOf, TIER_COUNT, tierOf, tiersReachedOf, type AchievementGroup, type AchievementId } from "../core/achievements.ts";
import { animationOf, type AnimationId } from "../core/animations.ts";
import { activeBuffsOf, buffOf, BUFFS, buffStrengthOf, isModelPark, MODEL_PARK, type BuffEffect, type BuffId } from "../core/buffs.ts";
import type { RefusalReason } from "../core/commands.ts";
import { effectOf, NEEDS, starGainOf, type Effects, pointsOf, reliefOf, type ModelId, type Need, type Trait } from "../core/catalog.ts";
import type { Debuff } from "../core/debuffs.ts";
import { starredEffectOf } from "../core/effects.ts";
import type { PeriodUnit } from "../core/history.ts";
import type { AwayReport, DayReport, GameEvent } from "../core/events.ts";
import { goalOf, goalProgressOf, type GoalId } from "../core/goals.ts";
import { bonusOfPearls, EARLY_CHANCE_PERCENT, MAX_PEARL_BONUS, MAX_STARS, PEARL_BONUS_PERCENT, pearlCountOf, pearlStageOf, RIPE_MS, starBlockOf, starPriceOf, type PearlKind, type PearlStage } from "../core/pearls.ts";
import { BONUS_FROM_CENTS, BONUS_PER_EURO, canStartSeason, nextSeasonBonusOf, seasonBestOf, seasonBonusOf, seasonStartCashOf, seasonTargetOf, themeOf, THEMES, type ThemeId } from "../core/season.ts";
import type { StaffAdvice } from "../core/staffing.ts";
import type { Job } from "../core/staff.ts";
import type { NextPurchase } from "../core/next.ts";
import type { Closure, PlaceReport, PlaceStatus } from "../core/places.ts";
import type { SaveProblem } from "../core/save.ts";
import { GESTURE_TRIES, jobOf, MAX_STAT_LEVEL, pointsForLevel, statLevelOf, STATS, statStrengthAt, trainingOf, type StatId, type TrainingKind } from "../core/training.ts";
import { weatherOf, type WeatherId } from "../core/weather.ts";
import { type Activity, type Complaint, type DeepReadonly, type GameState, type Phase, type Variable } from "../core/state.ts";

export const phases: Record<Phase, string> = {
  preparation: "Préparation",
  open: "Parc ouvert",
  report: "Bilan du soir",
};

export const models: Record<ModelId, string> = {
  paddlingPool: "Pataugeoire",
  smallPool: "Petit bassin",
  jacuzzi: "Bains à remous",
  largePool: "Grand bassin",
  playStructure: "Structure de jeux géante",
  sportsPool: "Bassin sportif",
  straightSlide: "Toboggan droit",
  racingSlide: "Toboggan multipiste",
  lazyRiver: "Rivière lente",
  tubeSlide: "Toboggan à bouées",
  freeFall: "Chute libre",
  wavePool: "Piscine à vagues",
  waterCoaster: "Montagnes russes aquatiques",
  deckchairs: "Transats",
  toilets: "Toilettes",
  changingRooms: "Vestiaires",
  snackBar: "Snack",
};

export const jobs: Record<Job, { one: string; many: string; role: string }> = {
  lifeguard: { one: "Maître-nageur", many: "Maîtres-nageurs", role: "chacun surveille une attraction, qui attire alors plus de monde" },
  cleaner: { one: "Agent d'entretien", many: "Agents d'entretien", role: "chacun nettoie l'endroit le plus sale" },
  technician: { one: "Technicien", many: "Techniciens", role: "chacun répare une panne, sinon entretient l'attraction la plus usée" },
};

export const traits: Record<Trait, string> = { crowd: "Affluence", seats: "Places", joy: "Plaisir" };

/** L'effet d'un élément avec ses étoiles, sans ce qui ne le concerne pas. */
function shownEffectOf(model: ModelId, stars: number): Partial<Effects> {
  if (stars === 0) return effectOf(model);
  const all = starredEffectOf(model, stars);
  const keys = Object.keys({ ...effectOf(model), ...starGainOf(model), crowdPercent: 0 }) as (keyof Effects)[];
  return Object.fromEntries(keys.map((key) => [key, all[key]]));
}

/** Ce qu'une attraction a d'unique, avec ses chiffres et ses étoiles. Un service n'a que ce que ses étoiles ajoutent. */
export function describeEffect(model: ModelId, stars = 0): string {
  const attraction = pointsOf(model) !== null;
  const effect = shownEffectOf(model, stars);
  const rest = attraction && reliefOf(model).rest;
  return [
    effect.needsLifeguard === false && "Pas besoin de maître-nageur",
    effect.wearPercent === 0 && "Jamais en panne",
    effect.wearPercent && (effect.wearPercent === 100 ? "S'use comme les autres" : effect.wearPercent > 100 ? `S'use ${formatFactor(effect.wearPercent / 100)} fois plus vite` : `S'use ${formatFactor(100 / effect.wearPercent)} fois moins vite`),
    effect.dirtPercent !== undefined && `Se salit ${formatFactor(100 / effect.dirtPercent)} fois moins vite`,
    effect.stayPercent !== undefined && `Les visiteurs restent ${effect.stayPercent - 100} % plus longtemps`,
    effect.arrivalJoy && `+${effect.arrivalJoy} de satisfaction à l'arrivée`,
    effect.hunger && "Donne faim, donc plus de ventes au snack",
    effect.racePercent && "Plus la file est longue, plus elle va vite",
    effect.queuePenaltyPercent !== undefined && `L'attente y agace ${formatFactor(100 / effect.queuePenaltyPercent)} fois moins`,
    effect.prestigePercent !== undefined && `Compte ${formatFactor(effect.prestigePercent / 100)} fois plus dans le prix d'entrée`,
    effect.animationPercent !== undefined && `Animations ${effect.animationPercent - 100} % plus fortes`,
    rest && (rest >= 60 ? "Repose beaucoup" : effect.heatRestPercent ? "Repose, surtout en canicule" : "Repose"),
    effect.joyPercent && `Chaque pause plaît ${formatFactor(effect.joyPercent / 100)} fois plus`,
    effect.salesPercent && `Chaque vente rapporte ${effect.salesPercent - 100} % de plus`,
    effect.rainproof && (effect.rainPercent ? `+${effect.rainPercent - 100} % de monde sous la pluie` : "garde son monde sous la pluie"),
    effect.crowdedChoicePercent && "désengorge les files",
    effect.crowdPercent !== undefined && `+${effect.crowdPercent - 100} % ${attraction ? "d'affluence et de places" : "de places"}`,
  ]
    .filter((text) => typeof text === "string")
    .map((text, i) => (i === 0 ? text : text[0]!.toLowerCase() + text.slice(1)))
    .join(", ");
}

/** À quoi sert un service, qui n'a pas d'effet unique. */
export const serviceRoles: Partial<Record<ModelId, string>> = {
  changingRooms: "Chaque visite commence ici. Sans eux, le parc reste fermé.",
  toilets: "Répond au besoin d'hygiène des visiteurs.",
  snackBar: "Nourrit les visiteurs et rapporte un peu.",
  deckchairs: "Repose les visiteurs.",
};

/** Sur la fiche d'un élément : à quoi il sert, puis ce que ses étoiles ajoutent. */
export const describeCard = (model: ModelId, stars: number): string => {
  const effect = describeEffect(model, stars);
  return [serviceRoles[model], serviceRoles[model] && effect ? `${effect}.` : effect].filter(Boolean).join(" ");
};

/** « en panne » ou « trop sale », après le mot « fermé ». */
export const closures: Record<Closure, string> = { broken: "en panne", dirty: "trop sale" };

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function findVariable(name: string): Variable | null {
  const entries = Object.entries(variables) as [Variable, { name: string }][];
  return entries.find(([, label]) => plain(label.name) === plain(name))?.[0] ?? null;
}

/** Retrouve un métier par son nom, au singulier ou au pluriel. */
export function findJob(name: string): Job | null {
  const entries = Object.entries(jobs) as [Job, { one: string; many: string }][];
  return entries.find(([, { one, many }]) => [one, many].some((label) => plain(label) === plain(name)))?.[0] ?? null;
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
  invalidDays: "Nombre de jours invalide.",
  unknownModel: "Cet élément n'existe pas dans le catalogue.",
  alreadyOwned: "Vous avez déjà cet élément : améliorez-le pour agrandir le parc.",
  unknownBuilding: "Cet élément n'est pas dans le parc.",
  maxLevel: "Cet élément est déjà au niveau maximum.",
  invalidLevel: "Ce niveau n'existe pas.",
  notEnoughCash: "Il n'y a pas assez d'argent.",
  unknownVariable: "Variable inconnue : tapez « variables » pour voir la liste.",
  unknownJob: "Ce métier n'existe pas : tapez « personnel » pour voir la liste.",
  staffFull: "Il y a déjà le maximum d'employés pour ce métier.",
  nobodyToFire: "Il n'y a personne à renvoyer pour ce métier.",
  alreadyClosed: "Cet élément est déjà fermé.",
  neverBreaks: "Cet élément ne tombe jamais en panne.",
  variableOff: "Cette variable est coupée : activez-la d'abord.",
  unknownAnimation: "Cette animation n'existe pas : tapez « animations » pour voir la liste.",
  animationNotReady: "La jauge des animations n'est pas encore pleine.",
  noAttraction: "Il faut une attraction pour lancer une animation.",
  noTip: "Il n'y a pas de pourboire à attraper.",
  nobodyWaiting: "Plus personne à accueillir : la file de l'entrée se reforme.",
  tipAlreadyThere: "Un pourboire attend déjà.",
  nothingToFix: "Rien à nettoyer ni à réparer ici.",
  unknownBuff: "Ce buff ou ce réglage n'existe pas.",
  unknownWeather: "Ce temps n'existe pas : tapez « meteo » pour voir la liste.",
  unknownTraining: "Cette formation n'existe pas : tapez « formations » pour voir la liste.",
  noChief: "Embauchez d'abord quelqu'un dans ce métier : son chef d'équipe pourra se former.",
  bonusWaiting: "Le geste d'adresse du chef de retour attend encore.",
  trainingRunning: "Un chef est déjà en formation.",
  chiefResting: "Ce chef se repose encore de sa dernière formation.",
  maxStat: "Cette stat est déjà au maximum.",
  noGesture: "Aucun chef n'attend de geste d'adresse.",
  invalidHits: `Indiquez un nombre d'essais réussis, de 0 à ${GESTURE_TRIES}.`,
  unknownTheme: "Ce thème n'existe pas : tapez « saison » pour voir la liste.",
  pearlNotReady: "La perle est encore trop petite pour être cueillie.",
  unknownPearl: "Cette perle n'existe pas : simple, double ou dorée.",
  notEnoughPearls: "Il n'y a pas assez de perles.",
  maxStars: "Toutes ses étoiles sont déjà gagnées.",
  seasonNotReady: "Le prix d'entrée n'est pas encore assez haut pour une nouvelle saison.",
  helpNotReady: "Reprenez votre souffle avant le prochain coup de main.",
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
const MS_PER_HOUR = 3_600_000;
const percent = (value: number) => `${decimal(value, 0)} %`;
const count = (value: number, unit: string) => `${decimal(value)} ${unit}${value > 1 ? "s" : ""}`;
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
  { label: "Temps fermé", hint: "Part de la journée en panne ou trop sale", value: ({ closedPercent }) => percent(closedPercent) },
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
  lifeguards: { name: "Surveillance", whenOff: "Les attractions attirent autant de monde sans maître-nageur." },
  cleanliness: { name: "Propreté", whenOff: "Tout redevient propre et le reste." },
  breakdowns: { name: "Pannes", whenOff: "Tout est réparé, plus rien ne s'use." },
  effects: { name: "Effets uniques", whenOff: "Chaque attraction perd son effet unique." },
  weather: { name: "Météo", whenOff: "Il fait toujours soleil." },
  buffs: { name: "Buffs", whenOff: "Aucun buff n'agit, et les séries de jours attendent." },
  training: { name: "Formations", whenOff: "Les stats des équipes n'agissent plus, et les formations attendent." },
  seasons: { name: "Saisons", whenOff: "Le bonus et le thème de la saison n'agissent plus." },
  pearls: { name: "Perles", whenOff: "Les perles gardées et les étoiles n'agissent plus, et l'huître attend." },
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
  dirt: "trop de saleté",
  breakdown: "une attraction en panne",
};

/** La même chose en un mot, pour un tableau serré. */
export const complaintNames: Record<Complaint, string> = { ...needs, queue: "Attente", dirt: "Saleté", breakdown: "Pannes" };

export const formatRating = (rating: number | null): string =>
  rating === null ? "aucune note" : `${rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} sur 5`;

/** Note moyenne du parc. Deux décimales, car elle bouge peu d'un jour à l'autre. */
export const formatOverallRating = (rating: number | null): string =>
  rating === null ? "–" : `${rating.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/5`;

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
    `salaires ${formatMoney(report.dailyCostCents)}${report.dailyCostCents < report.fullCostCents ? ` (réduits, au lieu de ${formatMoney(report.fullCostCents)})` : ""}`,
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
    case "hire":
      return `Embaucher : ${jobs[goal.job].one}`;
    case "attractions":
      return goal.count === 1 ? "Acheter une attraction" : `Avoir ${goal.count} attractions`;
    case "level":
      return `Une attraction au niveau ${goal.level}`;
    case "visitors":
      return `Avoir ${goal.count} visiteurs en tout`;
    case "rating":
      return `Finir un jour noté ${decimal(goal.rating)}`;
    case "open":
      return "Ouvrir le parc";
    case "days":
      return goal.count === 1 ? "Finir une première journée" : `Finir ${goal.count} journées`;
    case "greet":
      return `Accueillir ${goal.count} personnes`;
    case "animation":
      return "Lancer une animation";
    case "tips":
      return "Ramasser un pourboire";
    case "helps":
      return "Donner un coup de main";
    case "training":
      return "Envoyer un chef en formation";
    case "buffs":
      return "Obtenir un premier buff";
  }
}

/** Où aller dans le jeu pour remplir un objectif, en une ligne courte. */
export function hintGoal(id: GoalId): string {
  const goal = goalOf(id);
  switch (goal.kind) {
    case "own":
      return "Boutique du bas : Services";
    case "attractions":
      return "Boutique : Bassins, Glisse, Famille";
    case "hire":
      return "Gérer, puis Personnel";
    case "level":
      return "Touchez une attraction : Améliorer";
    case "visitors":
      return "Laissez le parc ouvert";
    case "rating":
      return "Peu d'attente, propre, sans panne";
    case "open":
      return "Bouton Ouvrir, en haut à droite";
    case "days":
      return "La journée avance en haut";
    case "greet":
      return "Bouton Accueillir, en bas à droite";
    case "animation":
      return "Bouton Animer, en bas";
    case "tips":
      return "Touchez le billet dans une allée";
    case "helps":
      return "Touchez un lieu sale : Nettoyer";
    case "training":
      return "Gérer, Personnel : Formations";
    case "buffs":
      return "Quelques jours de suite sans faute";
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

export const achievementGroups: Record<AchievementGroup, string> = {
  building: "Construction",
  visitors: "Fréquentation",
  money: "Argent",
  rating: "Note et satisfaction",
  team: "Équipe et entretien",
  actions: "Actions et fidélité",
  pearls: "Perles et étoiles",
  secret: "Secrets",
};

export const tierNames = ["bronze", "argent", "or", "diamant", "maître", "légende"] as const;

/** Un nom par succès, ou un par palier quand il change en grandissant. */
const achievementNames: Record<AchievementId, string | readonly string[]> = {
  firstSplash: "Premier plouf",
  thrills: "Sensations fortes",
  relaxation: "Détente totale",
  fullPark: "Parc complet",
  perfectionist: "Perfectionniste",
  allAtTheTop: "Tout au top",
  crowd: ["Petite foule", "Petite foule", "Marée humaine", "Marée humaine", "Marée humaine", "Marée humaine"],
  fame: ["Bain de foule", "Bain de foule", "Bain de foule", "Phénomène mondial", "Phénomène mondial", "Phénomène mondial"],
  piggyBank: "Tirelire",
  millionaire: "Millionnaire",
  goldenDay: "Journée en or",
  luxuryEntry: "Entrée de luxe",
  goodAddress: "Bonne adresse",
  fiveStars: "Cinq étoiles",
  safeBet: "Valeur sûre",
  noWaiting: "Zéro attente",
  boss: "Patron",
  spotless: "Nickel",
  unbreakable: "Increvable",
  handyman: "Mains dans le cambouis",
  showman: "Showman",
  tipHunter: "Chasseur de pourboires",
  welcomeBack: "De retour",
  centenary: "Centenaire",
  pearlDiver: "Pêcheur de perles",
  rarePearl: "Perle rare",
  necklace: "Collier de perles",
  starrySky: "Ciel étoilé",
  constellation: "Constellation",
  alone: "Seul au monde",
  allForTheSnack: "Tout pour le snack",
  underTheRain: "Sous l'orage",
  heatStroke: "Coup de chaud",
  tooEager: "Trop pressé",
};

/** `tier` : 1 pour le premier palier. */
export function nameAchievement(id: AchievementId, tier: number): string {
  const name = achievementNames[id];
  return typeof name === "string" ? name : name[tier - 1]!;
}

/** Ce qu'il faut faire pour atteindre ce palier. */
export function describeAchievement(id: AchievementId, tier: number): string {
  const step = achievementOf(id).steps[tier - 1]!;
  switch (id) {
    case "firstSplash":
      return "Avoir une attraction";
    case "thrills":
      return "Avoir la chute libre et les montagnes russes aquatiques";
    case "relaxation":
      return "Avoir les bains à remous et la rivière lente";
    case "fullPark":
      return `Avoir ${step} attractions`;
    case "perfectionist":
      return `Une attraction au niveau ${step}`;
    case "allAtTheTop":
      return `Toutes les attractions au niveau ${step}`;
    case "crowd":
      return `${count(step, "visiteur")} en un jour`;
    case "fame":
      return `${count(step, "visiteur")} en tout`;
    case "piggyBank":
      return `${formatMoneyShort(step)} en caisse`;
    case "millionaire":
      return `${formatMoneyShort(step)} gagnés en tout`;
    case "goldenDay":
      return `${formatMoneyShort(step)} de gain en un jour`;
    case "luxuryEntry":
      return `Un prix d'entrée de ${formatMoneyShort(step)}`;
    case "goodAddress":
    case "fiveStars":
      return `Une note de ${decimal(step)} sur une journée`;
    case "safeBet":
      return `${count(step, "jour")} de suite avec une note de 4`;
    case "noWaiting":
      return `${count(step, "visiteur")} en un jour, sans point bloquant`;
    case "boss":
      return `${count(step, "employé")} le même jour`;
    case "spotless":
      return `${count(step, "jour")} de suite sans lieu fermé pour saleté`;
    case "unbreakable":
      return `${count(step, "jour")} de suite sans panne`;
    case "handyman":
      return `${count(step, "coup")} de main`;
    case "showman":
      return `${count(step, "spectacle")}`;
    case "tipHunter":
      return `${count(step, "pourboire")} attrapés`;
    case "welcomeBack":
      return `Revenir après ${decimal(step / MS_PER_HOUR)} h d'absence`;
    case "centenary":
      return `Atteindre le jour ${decimal(step)}`;
    case "pearlDiver":
      return `${count(step, "perle")} cueillies en tout`;
    case "rarePearl":
      return "Cueillir une perle dorée";
    case "necklace":
      return `Garder ${count(step, "perle")} en réserve`;
    case "starrySky":
      return `${count(step, "étoile")} en tout dans le parc`;
    case "constellation":
      return step === 1 ? `Une installation à ${MAX_STARS} étoiles` : `${count(step, "installation")} à ${MAX_STARS} étoiles`;
    case "tooEager":
      return "Perdre une perle cueillie trop tôt";
    case "alone":
      return `${count(step, "jour")} de suite sans aucun employé`;
    case "allForTheSnack":
      return `Un snack au niveau ${step} ou plus, au-dessus de toutes les attractions`;
    case "underTheRain":
      return `Une note de ${decimal(step)} un jour de pluie`;
    case "heatStroke":
      return `${count(step, "visiteur")} un jour de canicule, sans point bloquant`;
  }
}

/** « 45 sur 100 », vers le prochain palier. Vide quand il n'y a qu'une chose à faire. */
function formatProgress(id: AchievementId, value: number, step: number): string {
  if (step === 1) return "";
  const { measure } = achievementOf(id);
  // Arrondi vers le bas : un palier ne doit jamais s'afficher comme atteint avant de l'être.
  if (measure === "awayMs") return `${decimal(Math.floor((10 * value) / MS_PER_HOUR) / 10)} h sur ${decimal(step / MS_PER_HOUR)}`;
  if (measure.endsWith("Cents")) return `${formatMoneyShort(value < 10_000 ? value : value - (value % 100))} sur ${formatMoneyShort(step)}`;
  if (measure === "rating" || measure === "rainRating") return `${decimal(value, 2)} sur ${decimal(step)}`;
  return `${decimal(Math.floor(value))} sur ${decimal(step)}`;
}

export type AchievementView = { name: string; goal: string; progress: string; ratio: number; tier: number; tiers: number; hidden: boolean };

/** Tout ce qu'une ligne de la liste affiche : le prochain palier, ou le dernier quand tout est atteint. */
export function viewAchievement(state: DeepReadonly<GameState>, id: AchievementId): AchievementView {
  const { group, steps } = achievementOf(id);
  const tier = tierOf(state, id);
  const done = tier === steps.length;
  if (group === "secret" && tier === 0) return { name: "Succès secret", goal: "Caché jusqu'au déblocage", progress: "", ratio: 0, tier, tiers: steps.length, hidden: true };
  const shown = done ? tier : tier + 1;
  const value = measureOf(state, id);
  return {
    name: nameAchievement(id, shown),
    goal: describeAchievement(id, shown),
    progress: done ? "atteint" : formatProgress(id, value, steps[tier]!),
    ratio: done ? 1 : Math.min(1, value / steps[tier]!),
    tier,
    tiers: steps.length,
    hidden: false,
  };
}

const formatBonus = (percent: number) => `${decimal(percent)} % de recettes`;

export const summarizeAchievements = (state: DeepReadonly<GameState>): string =>
  `${count(tiersReachedOf(state), "palier")} sur ${TIER_COUNT}, +${formatBonus(achievementBonusOf(state))}`;

/** Un ou deux paliers sont nommés, au-delà leur nombre suffit. */
export function describeTiers(reached: readonly { achievement: AchievementId; tier: number }[]): string {
  if (reached.length > 2) return `${reached.length} paliers de succès atteints, +${formatBonus(reached.length * achievementSettings.bonusPercent)}.`;
  return reached
    .map(({ achievement, tier }) => {
      const medal = achievementOf(achievement).steps.length > 1 ? `, ${tierNames[tier - 1]}` : "";
      return `Succès : ${nameAchievement(achievement, tier)}${medal}, +${formatBonus(achievementSettings.bonusPercent)}.`;
    })
    .join(" ");
}

export type TrophyView = { tier: number; title: string; name: string; goal: string; bonus: string; total: string };

/** Ce qu'affiche l'annonce encadrée du jeu. Au-delà de deux paliers à la fois, une seule annonce les réunit. */
export function viewTrophies(state: DeepReadonly<GameState>, reached: readonly { achievement: AchievementId; tier: number }[]): TrophyView[] {
  const total = `Bonus total : +${formatBonus(achievementBonusOf(state))}`;
  // Un succès à palier unique porte la médaille d'or, comme dans la liste.
  const medalOf = ({ achievement, tier }: { achievement: AchievementId; tier: number }) => (achievementOf(achievement).steps.length > 1 ? tier : 3);
  if (reached.length <= 2)
    return reached.map((one) => ({
      tier: medalOf(one),
      title: achievementOf(one.achievement).steps.length > 1 ? `Succès ${tierNames[one.tier - 1]}` : "Succès",
      name: nameAchievement(one.achievement, one.tier),
      goal: describeAchievement(one.achievement, one.tier),
      bonus: `+${formatBonus(achievementSettings.bonusPercent)}`,
      total,
    }));
  const names = [...new Set(reached.map(({ achievement, tier }) => nameAchievement(achievement, tier)))];
  return [
    {
      tier: Math.max(...reached.map(medalOf)),
      title: "Succès",
      name: `${reached.length} paliers d'un coup`,
      goal: names.length > 3 ? `${names.slice(0, 2).join(", ")} et ${names.length - 2} autres` : names.join(", "),
      bonus: `+${formatBonus(reached.length * achievementSettings.bonusPercent)}`,
      total,
    },
  ];
}

/** Une ligne par succès, pour la console. */
export const listAchievements = (state: DeepReadonly<GameState>): string =>
  ACHIEVEMENTS.map((id) => {
    const { name, goal, progress, tier, tiers } = viewAchievement(state, id);
    return [name, goal, progress, `${tier}/${tiers}`].filter(Boolean).join(" · ");
  }).join("\n");

export const buffNames: Record<BuffId | "modelPark", string> = {
  oiledMachines: "Mécanique huilée",
  sparklingPark: "Parc étincelant",
  wordOfMouth: "Bouche-à-oreille",
  guardedSwim: "Baignade surveillée",
  expressQueue: "File express",
  unitedTeam: "Équipe soudée",
  fullBellies: "Ventres pleins",
  modelPark: "Parc modèle",
};

/** Ce qu'il faut tenir, après « 10 jours ». */
const buffRules: Record<BuffId, string> = {
  oiledMachines: "sans panne",
  sparklingPark: "sans lieu sale",
  wordOfMouth: `avec une note de ${decimal(buffSettings.minRating)}`,
  guardedSwim: "avec tout surveillé",
  expressQueue: "sans point bloquant",
  unitedTeam: "sans renvoi",
  fullBellies: "sans affamés",
};

const buffFaults: Record<BuffId, string> = {
  oiledMachines: "une panne",
  sparklingPark: `un lieu sous ${buffSettings.minCleanliness} % de propreté`,
  wordOfMouth: `une note du jour sous ${decimal(buffSettings.minRating)}`,
  guardedSwim: "une attraction sans surveillance à la fermeture du parc",
  expressQueue: "un point bloquant dans la journée",
  unitedTeam: "un renvoi",
  fullBellies: `plus de ${buffSettings.maxHungryPercent} % de visiteurs partis affamés`,
};

export function describeStrength(effect: BuffEffect, strength: number): string {
  const value = decimal(strength);
  switch (effect) {
    case "income":
      return `+${value} % de recettes`;
    case "visitors":
      return `+${value} % de visiteurs`;
    case "satisfaction":
      return `+${value} de satisfaction`;
    case "patience":
      return `+${value} % de patience`;
    case "wages":
      return `−${value} % de salaires`;
    case "tips":
      return `+${value} % de pourboires`;
  }
}

/** « 10 jours sans panne ». */
export const describeBuffRule = (id: BuffId): string => `${count(buffOf(id).startDays, "jour")} ${buffRules[id]}`;
export const describeBuffFault = (id: BuffId): string => buffFaults[id];

/** Comment l'obtenir, en une ou deux phrases courtes. */
export function describeBuffHow(id: BuffId | "modelPark"): string {
  if (id === "modelPark") return `Gardez ${MODEL_PARK.activeBuffs} autres buffs actifs en même temps.`;
  const days = `${count(buffOf(id).startDays, "jour")} de suite`;
  switch (id) {
    case "oiledMachines":
      return `Aucune panne pendant ${days}. Embauchez des techniciens.`;
    case "sparklingPark":
      return `Aucun lieu sous ${buffSettings.minCleanliness} % de propreté pendant ${days}. Embauchez des agents d'entretien ou touchez Nettoyer.`;
    case "wordOfMouth":
      return `Une note du jour de ${decimal(buffSettings.minRating)} ou plus, ${days}. Peu d'attente, un parc propre et sans panne.`;
    case "guardedSwim":
      return `Un maître-nageur partout où il en faut, ${days}.`;
    case "expressQueue":
      return `Aucune attente trop longue pendant ${days}. Améliorez les lieux où l'on fait la queue.`;
    case "unitedTeam":
      return `Au moins un employé et aucun renvoi pendant ${days}.`;
    case "fullBellies":
      return `Pas plus de ${buffSettings.maxHungryPercent} % de visiteurs partis affamés, ${days}. Ouvrez un snack et améliorez-le.`;
  }
}

/** `gain` : ce que le buff donne, sans la règle. */
export type BuffView = { name: string; effect: string; gain: string; progress: string; ratio: number; active: boolean; hint: string };

/** Un buff réglé au panneau admin le dit, à la place de sa série. */
function forcedText({ buffs, variables }: DeepReadonly<GameState>, id: BuffId | "modelPark"): string | null {
  const forced = variables.buffs ? buffs.forced?.[id] : undefined;
  return forced === "on" ? "illimité" : forced === "off" ? "désactivé" : null;
}

/** Tout ce qu'une ligne de la liste affiche : la série en cours, puis la force du buff une fois actif. */
export function viewBuff(state: DeepReadonly<GameState>, id: BuffId | "modelPark"): BuffView {
  if (id === "modelPark") {
    const { activeBuffs, effect, strength } = MODEL_PARK;
    const active = isModelPark(state);
    const found = activeBuffsOf(state).length;
    const text = describeStrength(effect, strength);
    return {
      name: buffNames[id],
      effect: active ? text : `${activeBuffs} buffs actifs : ${text}`,
      gain: text,
      progress: forcedText(state, id) ?? (active ? "actif" : `${found} sur ${activeBuffs}`),
      ratio: active ? 1 : Math.min(1, found / activeBuffs),
      active,
      hint: `${text} tant que ${activeBuffs} buffs sont actifs en même temps.`,
    };
  }
  const { effect, startDays, start, perDay, max } = buffOf(id);
  const days = state.buffs.days[id];
  const strength = buffStrengthOf(state, id);
  const active = strength > 0;
  return {
    name: buffNames[id],
    effect: active ? describeStrength(effect, strength) : `${describeBuffRule(id)} : ${describeStrength(effect, start)}`,
    gain: active ? describeStrength(effect, strength) : `${describeStrength(effect, start)} (max. ${decimal(max)})`,
    progress: forcedText(state, id) ?? (active ? (strength === max ? "maximum" : `max. ${decimal(max)}`) : `${Math.min(days, startDays)} sur ${startDays} j`),
    ratio: active ? strength / max : Math.min(1, days / startDays),
    active,
    hint: `${describeBuffRule(id)} : ${describeStrength(effect, start)}, puis ${decimal(perDay)} de plus par jour, ${decimal(max)} au plus. Série en cours : ${count(days, "jour")}. Perdu si : ${buffFaults[id]}.`,
  };
}

/** Une ligne par buff, pour la console. */
export const listBuffs = (state: DeepReadonly<GameState>): string =>
  [...BUFFS, "modelPark" as const]
    .map((id) => {
      const { name, effect, progress, active } = viewBuff(state, id);
      return `${active ? "✓" : "·"} ${name} · ${effect} · ${progress}`;
    })
    .join("\n");

export const statNames: Record<StatId, string> = {
  vigilance: "Vigilance",
  welcome: "Accueil",
  speed: "Rapidité",
  care: "Soin",
  repair: "Réparation",
  prevention: "Prévention",
};
export const trainingNames: Record<TrainingKind, string> = { course: "Stage", longCourse: "Grande formation", seminar: "Séminaire" };
export const chiefs: Record<Job, string> = { lifeguard: "Chef des maîtres-nageurs", cleaner: "Chef de l'entretien", technician: "Chef des techniciens" };

export function describeStat(stat: StatId, level: number): string {
  const value = decimal(statStrengthAt(stat, level));
  switch (stat) {
    case "vigilance":
      return `+${value} % de visiteurs`;
    case "welcome":
      return `+${value} de satisfaction`;
    case "speed":
      return `nettoyage +${value} %`;
    case "care":
      return `saleté −${value} %`;
    case "repair":
      return `réparation +${value} %`;
    case "prevention":
      return `usure −${value} %`;
  }
}

/** « 4 h 12 min », jamais « 0 min » tant qu'il reste du temps. */
export const formatLeft = (ms: number): string => formatDuration(Math.ceil(ms / 60_000) * 60_000);

export type StatView = { name: string; level: string; effect: string; progress: string; ratio: number };
/** Une stat, ce qu'elle fait maintenant (ou au niveau 1), et le chemin jusqu'au niveau suivant. */
export function viewStat(state: DeepReadonly<GameState>, stat: StatId): StatView {
  const points = state.training.points[stat];
  const level = statLevelOf(state, stat);
  const from = pointsForLevel(level);
  const top = level === MAX_STAT_LEVEL;
  const size = top ? 1 : pointsForLevel(level + 1) - from;
  return {
    name: statNames[stat],
    level: `niv. ${level}`,
    effect: level === 0 ? `Niv. 1 : ${describeStat(stat, 1)}` : capitalize(describeStat(stat, level)),
    progress: top ? "max." : `${points - from}/${size}`,
    ratio: top ? 1 : (points - from) / size,
  };
}
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Où en est un chef d'équipe. */
export function describeChief({ staff, training }: DeepReadonly<GameState>, job: Job): string {
  const { running, returned, restMs } = training;
  if (running && jobOf(running.stat) === job) return "en formation";
  if (returned && jobOf(returned.stat) === job) return "de retour";
  if (staff[job] === 0) return "à embaucher";
  return restMs[job] > 0 ? `repos ${formatLeft(restMs[job])}` : "disponible";
}

export function describeTraining({ training: { running, returned } }: DeepReadonly<GameState>): string {
  if (running) return `${trainingNames[running.kind]}, ${statNames[running.stat]} : encore ${formatLeft(running.leftMs)}`;
  if (returned) return `De retour ! Un geste pour gagner jusqu'à +${trainingOf(returned.kind).bonus} en ${statNames[returned.stat]}`;
  return "Aucune formation en cours";
}

export const describeTrainingKind = (kind: TrainingKind): string => `${trainingOf(kind).hours} h, +${trainingOf(kind).points}`;

export const findStat = (name: string): StatId | null => STATS.find((stat) => plain(statNames[stat]) === plain(name)) ?? null;

/** Pour la console : une ligne par stat. */
export const listTraining = (state: DeepReadonly<GameState>): string =>
  [
    describeTraining(state),
    ...STATS.map((stat) => {
      const { name, level, effect, progress } = viewStat(state, stat);
      return `${chiefs[jobOf(stat)]} (${describeChief(state, jobOf(stat))}) · ${name} · ${level} · ${effect} · ${progress}`;
    }),
  ].join("\n");

/** Ce qui manque ou ce qui est de trop dans l'équipe, en une phrase. */
export function describeAdvice({ reason, count: number }: StaffAdvice): string {
  const places = (unit: string) => count(number, unit);
  switch (reason) {
    case "unguarded":
      return `Il en manque : ${places("attraction")} sans surveillance`;
    case "spare":
      return `${number} de trop : une seule personne par attraction suffit`;
    case "dirty":
      return `Il en manque : ${places("fermeture")} pour saleté`;
    case "broken":
      return `Il en manque : ${places("attraction")} en panne`;
  }
}

/** Occupation d'un métier : attractions surveillées, ou part du temps de travail. */
export const describeWork = (percentBusy: number | null): string =>
  percentBusy === null ? "" : `occupés ${percent(percentBusy)} du temps`;

export const describeCondition = ({ cleanliness, wear }: { cleanliness: number; wear: number }, wears: boolean): string =>
  `propreté ${percent(cleanliness)}${wears ? ` · usure ${percent(wear)}` : ""}`;

/** Un malus et ce qu'il coûte au parc. */
export function describeDebuff(debuff: Debuff): string {
  switch (debuff.kind) {
    case "broken":
    case "tooDirty":
      return `${debuff.kind === "broken" ? "En panne" : "Trop sale"} : fermé${debuff.losesVisitors ? ", n'attire plus personne" : ""}`;
    case "dirty":
      return `Sale : −${debuff.satisfactionLoss} de satisfaction par visite`;
    case "unguarded":
      return `Sans surveillance : −${percent(debuff.visitorsLostPercent)} de visiteurs`;
  }
}

/** Le malus en quelques mots, pour une étiquette. */
export function nameDebuff(debuff: Debuff): string {
  switch (debuff.kind) {
    case "broken":
      return "En panne : fermé";
    case "tooDirty":
      return "Trop sale : fermé";
    case "dirty":
      return `Sale : −${debuff.satisfactionLoss} satisfaction`;
    case "unguarded":
      return `Sans surveillance : −${percent(debuff.visitorsLostPercent)}`;
  }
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

export const themeNames: Record<ThemeId, string> = { family: "Familles", thrills: "Sensations fortes", relax: "Détente" };
const themeModels: Record<ThemeId, string> = {
  family: "la pataugeoire, la structure de jeux et la rivière lente",
  thrills: "les toboggans et les montagnes russes aquatiques",
  relax: "les bassins, les vagues et les bains à remous",
};
export const describeTheme = (id: ThemeId): string => `+${themeOf(id).visitorsPercent - 100} % de visiteurs attirés par ${themeModels[id]}`;
export const findTheme = (name: string): ThemeId | null => THEMES.find((id) => plain(themeNames[id]) === plain(name)) ?? null;

export const seasonLost = "Repart de zéro : l'argent, les attractions, les services, le personnel, les buffs et la note.";
export const seasonKept = "Reste : les succès, les formations, les perles, les étoiles, les objectifs déjà atteints et leur récompense, donnée dès l'ouverture.";

export type SeasonView = { name: string; price: string; current: string; progress: string; gain: string; ratio: number };

/** Où en est la saison, et ce que rapporterait la suivante. */
export function viewSeason(state: DeepReadonly<GameState>): SeasonView {
  const { number, theme } = state.season;
  const [best, target] = [seasonBestOf(state), seasonTargetOf(state)];
  const next = nextSeasonBonusOf(state);
  return {
    current: `Saison ${number}${theme ? `, ${themeNames[theme]}` : ""} : ${number === 1 ? "pas encore de bonus" : `+${seasonBonusOf(state)} % de recettes`}`,
    name: `Saison ${number}`,
    price: `${formatMoney(best)} sur ${formatMoneyShort(target)}`,
    progress: canStartSeason(state) ? `Record de la saison : ${formatMoney(best)} l'entrée` : `Entrée : ${formatMoney(best)} sur ${formatMoney(target)}`,
    gain: canStartSeason(state)
      ? `Une nouvelle saison donnerait +${next} % de recettes et ${formatMoneyShort(seasonStartCashOf(state))} au départ. Chaque euro d'entrée de plus ajoute ${BONUS_PER_EURO} %.`
      : `À ${formatMoney(target)} l'entrée, vous pourrez ouvrir un nouveau parc avec un bonus permanent : +${BONUS_PER_EURO} % de recettes par euro au-dessus de ${formatMoneyShort(BONUS_FROM_CENTS)}.`,
    ratio: Math.min(1, best / target),
  };
}

/** Pour la console. */
export function listSeason(state: DeepReadonly<GameState>): string {
  const { current, progress, gain } = viewSeason(state);
  return [current, progress, gain, seasonLost, seasonKept, ...THEMES.map((id) => `${themeNames[id]} : ${describeTheme(id)}`)].join("\n");
}

export const pearlNames: Record<PearlKind, string> = { single: "Perle simple", double: "Perle double", golden: "Perle dorée" };
export const findPearl = (name: string): PearlKind | null => ({ simple: "single", double: "double", doree: "golden" } as const)[plain(name)] ?? null;

function describePearlCount(kind: PearlKind): string {
  const [low, high] = pearlCountOf(kind);
  return low === high ? count(low, "perle") : `${low} à ${high} perles`;
}

export type OysterView = { stage: PearlStage; name: string; state: string; ratio: number; held: string; bonus: string };

/** Ce que porte l'huître, et ce que rapportent les perles gardées. */
export function viewOyster(state: DeepReadonly<GameState>): OysterView {
  const { kind, leftMs, held } = state.pearls;
  const stage = pearlStageOf(state);
  const left = formatLeft(leftMs);
  return {
    stage,
    name: `${pearlNames[kind]} : ${describePearlCount(kind)}`,
    state: stage === "ripe" ? "Mûre, elle vous attend" : stage === "early" ? `Mûre dans ${left}, ou ${EARLY_CHANCE_PERCENT} % de chances maintenant` : `Mûre dans ${left}`,
    ratio: 1 - leftMs / RIPE_MS,
    held: `${count(held, "perle")} en réserve`,
    bonus: `+${bonusOfPearls(held)} % de recettes`,
  };
}

export const pearlRule = `Chaque perle gardée donne +${PEARL_BONUS_PERCENT} % de recettes, jusqu'à +${MAX_PEARL_BONUS} %. Dépensée, elle donne une étoile à une attraction ou à un service, pour toujours.`;

const starGains: Record<keyof ReturnType<typeof starGainOf>, string> = {
  crowdPercent: "",
  rainPercent: "plus de monde sous la pluie",
  dirtPercent: "se salit moins vite",
  wearPercent: "s'use moins vite",
  stayPercent: "visites plus longues",
  arrivalJoy: "visiteurs plus contents",
  hunger: "plus de ventes au snack",
  racePercent: "file plus rapide",
  crowdedChoicePercent: "désengorge mieux les files",
  heatRestPercent: "repose mieux en canicule",
  joyPercent: "pauses plus agréables",
  salesPercent: "ventes plus chères",
  queuePenaltyPercent: "l'attente agace moins",
  prestigePercent: "compte plus dans le prix d'entrée",
  animationPercent: "animations plus fortes",
};

/** Ce que chaque étoile ajoute à cet élément. */
export function describeStarGain(model: ModelId): string {
  const extra = (Object.keys(starGainOf(model)) as (keyof typeof starGains)[]).map((key) => starGains[key]).filter(Boolean);
  return [`+${starredEffectOf(model, 1).crowdPercent - 100} % ${pointsOf(model) ? "d'affluence et de places" : "de places"}`, ...extra].join(", ");
}

export type StarView = { stars: number; price: string; ready: boolean; label: string };

export function viewStars(state: DeepReadonly<GameState>, model: ModelId): StarView {
  const stars = state.pearls.stars[model] ?? 0;
  const price = starPriceOf(state, model);
  return { stars, price: price === null ? "Maximum" : count(price, "perle"), ready: starBlockOf(state, model) === null, label: `${stars} sur ${MAX_STARS}` };
}

/** Pour la console. */
export function listPearls(state: DeepReadonly<GameState>): string {
  const { name, state: progress, held, bonus } = viewOyster(state);
  return [
    `${name}. ${progress}.`,
    `${held} : ${bonus}`,
    ...state.buildings.map(({ id, model }) => {
      const { label, price } = viewStars(state, model);
      return `${id}. ${models[model]} : étoiles ${label} · suivante : ${price} · ${describeEffect(model, state.pearls.stars[model])}`;
    }),
  ].join("\n");
}

export const animations: Record<AnimationId, string> = { advertising: "Publicité", show: "Spectacle", cleanup: "Grand ménage" };

export function describeAnimation(id: AnimationId): string {
  const { days, visitorsPercent, satisfaction, cleans } = animationOf(id);
  const effects = [
    ...(cleans ? ["tout est propre et réparé"] : []),
    ...(visitorsPercent > 0 ? [`+${percent(visitorsPercent)} de visiteurs`] : []),
    ...(satisfaction > 0 ? [`+${satisfaction} de satisfaction`] : []),
  ];
  return [...effects, ...(days > 0 ? [count(days, "jour")] : [])].join(", ");
}

export const weathers: Record<WeatherId, string> = { sun: "Soleil", clouds: "Nuages", heatwave: "Canicule", rain: "Pluie" };

/** Ce que ce temps change, ou « journée normale ». */
export function describeWeather(kind: WeatherId): string {
  const { visitorsPercent, needPercent, joyPercent, queuePenaltyPercent } = weatherOf(kind);
  const change = visitorsPercent - 100;
  const faster = NEEDS.filter((need) => needPercent[need]).map((need) => needs[need].toLowerCase());
  const effects = [
    ...(change === 0 ? [] : [`${change > 0 ? "+" : "−"}${percent(Math.abs(change))} de visiteurs`]),
    ...(faster.length > 0 ? [`${faster.join(" et ")} montent plus vite`] : []),
    ...(joyPercent > 100 ? ["le Plaisir compte plus"] : []),
    ...(queuePenaltyPercent < 100 ? ["l'attente agace moins"] : []),
  ];
  return effects.join(", ") || "journée normale";
}

/** Le changement de temps à venir, par exemple « Pluie dans 2 jours ». */
export const describeNextWeather = ({ daysLeft, next }: DeepReadonly<GameState["weather"]>): string =>
  `${weathers[next.kind]} ${daysLeft === 1 ? "demain" : `dans ${daysLeft} jours`}`;

export const findWeather = (name: string): WeatherId | null =>
  (Object.keys(weathers) as WeatherId[]).find((kind) => plain(weathers[kind]) === plain(name)) ?? null;

/** « prête », ou le temps d'ouverture qu'il manque. */
export function describeCharge(missingTicks: number): string {
  if (missingTicks <= 0) return "prête";
  const days = Math.ceil(missingTicks / balance.ticksPerDay);
  return `prête dans ${count(days, "jour")}`;
}

export const findAnimation = (name: string): AnimationId | null =>
  (Object.keys(animations) as AnimationId[]).find((id) => plain(animations[id]) === plain(name)) ?? null;

export function describeAbsence({ awayMs, days, visitors, incomeCents, costCents, gainCents }: DeepReadonly<AwayReport>): string {
  return [
    `Pendant votre absence de ${formatDuration(awayMs)}, le parc a tourné ${decimal(days)} jour${days >= 2 ? "s" : ""}`,
    count(visitors, "visiteur"),
    `recettes ${formatMoneyShort(incomeCents)}`,
    `salaires ${formatMoneyShort(costCents)}`,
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
      return `Achat : ${models[event.model]}, ${formatMoney(event.costCents)}.`;
    case "upgraded":
      return `Amélioration : ${models[event.model]} passe au niveau ${event.level}, ${formatMoney(event.costCents)}.`;
    case "sold":
      return `Vente : ${models[event.model]}, ${formatMoney(event.refundCents)} récupérés${event.aidCents > 0 ? `, plus une aide de ${formatMoney(event.aidCents)} pour pouvoir rouvrir` : ""}.`;
    case "hired":
      return `Embauche : ${jobs[event.job].one}, ${event.count} en tout.`;
    case "fired":
      return `Renvoi : ${jobs[event.job].one}, ${event.count} en tout.`;
    case "closed":
      return `Fermé : ${models[event.model]}, ${closures[event.cause]}.`;
    case "reopened":
      return `Rouvert : ${models[event.model]}.`;
    case "animationReady":
      return "Une animation est prête à être lancée.";
    case "animationStarted":
      return `Animation lancée : ${animations[event.kind]}, ${describeAnimation(event.kind)}.`;
    case "animationEnded":
      return `Animation terminée : ${animations[event.kind]}.`;
    case "tipOffered":
      if (event.golden) return `Un pourboire doré de ${formatMoneyShort(event.cents)} ! Il vous attend dans une allée.`;
      return `Un visiteur content laisse un pourboire de ${formatMoneyShort(event.cents)}.`;
    case "tipCaught":
      return `Pourboire ${event.golden ? "doré " : ""}attrapé : +${formatMoneyShort(event.cents)}.`;
    case "tipLost":
      return "Le pourboire a disparu.";
    case "greeted":
      return `${event.family ? "Une famille accueillie" : "Un visiteur accueilli"} : +${formatMoneyShort(event.cents)}.`;
    case "weatherChanged":
      return `Météo : ${weathers[event.kind]} pour ${count(event.days, "jour")}, ${describeWeather(event.kind)}.`;
    case "goalReached":
      return describeRewards([event]);
    case "achievementReached":
      return describeTiers([event]);
    case "buffStarted":
      return `Buff actif : ${buffNames[event.buff]}, ${event.buff === "modelPark" ? describeStrength(MODEL_PARK.effect, MODEL_PARK.strength) : describeStrength(buffOf(event.buff).effect, buffOf(event.buff).start)}.`;
    case "buffLost":
      return `Buff perdu : ${buffNames[event.buff]}.`;
    case "trainingStarted":
      return `${chiefs[jobOf(event.stat)]} : départ en formation, ${statNames[event.stat]}, ${trainingOf(event.kind).hours} h.`;
    case "trainingEnded":
      return `${chiefs[jobOf(event.stat)]} de retour : +${event.points} en ${statNames[event.stat]}.`;
    case "gestureDone":
      return `Geste d'adresse : ${event.hits} sur ${GESTURE_TRIES}, +${event.points} en ${statNames[event.stat]}.`;
    case "statRaised":
      return `${statNames[event.stat]} niveau ${event.level} : ${describeStat(event.stat, event.level)}.`;
    case "pearlRipe":
      return `${pearlNames[event.kind]} mûre : l'huître vous attend.`;
    case "pearlPicked":
      return `${pearlNames[event.kind]} cueillie : +${count(event.count, "perle")}.`;
    case "pearlLost":
      return "Trop tôt : la perle est perdue. Une autre commence à pousser.";
    case "starAdded":
      return `${models[event.model]} : étoile ${event.stars} sur ${MAX_STARS}.`;
    case "seasonReady":
      return `Entrée à ${formatMoney(event.bestCents)} : vous pouvez ouvrir une nouvelle saison (Gérer, Nouvelle saison).`;
    case "seasonStarted":
      return `Saison ${event.number}, ${themeNames[event.theme]} : un nouveau parc, avec +${event.bonusPercent} % de recettes.`;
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
