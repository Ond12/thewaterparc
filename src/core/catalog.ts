import attractions from "../catalog/attractions.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import services from "../catalog/services.json" with { type: "json" };

export const NEEDS = ["fun", "hunger", "rest", "hygiene"] as const;
export type Need = (typeof NEEDS)[number];

/** Prix et capacité sont ceux de référence : `balance.json` en donne une part à chaque niveau. */
type Model = {
  /** Ce que chaque étoile ajoute à un service. Pour une attraction, voir sa fiche. */
  star?: StarGain;
  priceCents: number;
  /** Prix d'achat fixé à part, pour ne pas freiner le début. Sinon, la part habituelle de `priceCents`. */
  firstPriceCents?: number;
  /** Prix de chaque amélioration comparé à la précédente, dès la deuxième. Sinon, le tableau des niveaux puis `beyond`. */
  upgradePercent?: number;
  capacity: number;
  /** Durée d'une utilisation, en tours. */
  useTicks: number;
  /** De combien chaque besoin baisse après une utilisation. */
  relief: Partial<Record<Need, number>>;
  /** Multiplie la satisfaction gagnée. 1 par défaut. */
  satisfactionFactor?: number;
};

/** Affluence, Places et Plaisir : chaque attraction répartit le même total de points, de 1 à 5 chacun. */
export const TRAITS = ["crowd", "seats", "joy"] as const;
export type Trait = (typeof TRAITS)[number];
export const MAX_POINTS = 5;

/** Ce qu'une attraction a d'unique. Les pourcentages valent 100 quand l'effet ne change rien. */
export type Effects = {
  needsLifeguard: boolean;
  wearPercent: number;
  dirtPercent: number;
  /** Durée de la visite de ceux qui arrivent quand elle est ouverte. */
  stayPercent: number;
  /** Satisfaction ajoutée à chaque arrivée quand elle est ouverte. */
  arrivalJoy: number;
  /** Faim ajoutée à chaque utilisation. */
  hunger: number;
  /** Temps d'utilisation gagné par personne qui attend. */
  racePercent: number;
  /** Chances d'être choisie quand on attend devant une autre attraction. */
  crowdedChoicePercent: number;
  /** Satisfaction perdue dans sa file. */
  queuePenaltyPercent: number;
  /** Son poids dans le prix d'entrée. */
  prestigePercent: number;
  /** Force des animations du parc. */
  animationPercent: number;
  /** Garde tous ses visiteurs sous la pluie. */
  rainproof: boolean;
  /** Visiteurs attirés sous la pluie, comparés à un jour de soleil, si elle les garde. */
  rainPercent: number;
  /** Visiteurs attirés et places. */
  crowdPercent: number;
  /** Repos donné pendant la canicule. */
  heatRestPercent: number;
  /** Satisfaction donnée par chaque passage, en pourcentage de l'ordinaire. */
  joyPercent: number;
  /** Ce que rapporte une vente de snack, en pourcentage du prix ordinaire. */
  salesPercent: number;
};

export const NO_EFFECT: Effects = {
  needsLifeguard: true,
  wearPercent: 100,
  dirtPercent: 100,
  stayPercent: 100,
  arrivalJoy: 0,
  hunger: 0,
  racePercent: 0,
  crowdedChoicePercent: 100,
  queuePenaltyPercent: 100,
  prestigePercent: 100,
  animationPercent: 100,
  rainproof: false,
  rainPercent: 100,
  crowdPercent: 100,
  heatRestPercent: 100,
  joyPercent: 100,
  salesPercent: 100,
};

/** Les effets qui se mesurent : une étoile les change d'autant. */
export type StarGain = Partial<Record<Exclude<keyof Effects, "needsLifeguard" | "rainproof">, number>>;

type Attraction = {
  priceCents: number;
  firstPriceCents?: number;
  /** Ce que vaut un point : une attraction plus chère est plus forte, mais garde ses points faibles. */
  force: number;
  points: Record<Trait, number>;
  /** Part dans le prestige du parc, sur 100. */
  prestigeShare: number;
  useTicks: number;
  /** Besoins soulagés en plus de l'amusement. */
  relief: Partial<Record<Need, number>>;
  effect: Partial<Effects>;
  /** Ce que chaque étoile ajoute à son effet unique. */
  star: StarGain;
};
type AttractionId = keyof typeof attractions;
type ServiceId = keyof typeof services;
export type ModelId = AttractionId | ServiceId;

const details: Record<string, Attraction> = attractions;
const TICKS_PER_HOUR = balance.ticksPerMinute * 60;

/** Traduit les points d'une attraction en chiffres. */
function modelFrom({ priceCents, firstPriceCents, force, points, useTicks, relief }: Attraction): Model {
  const { visitsPerHourPerSeats, baseFun, funPerJoy, baseSatisfaction, satisfactionPerJoy, averageForce } = balance.points;
  const joy = (points.joy * force) / averageForce;
  return {
    priceCents,
    firstPriceCents,
    capacity: Math.round((points.seats * force * visitsPerHourPerSeats * useTicks) / TICKS_PER_HOUR),
    useTicks,
    relief: { fun: Math.round(baseFun + funPerJoy * joy), ...relief },
    satisfactionFactor: baseSatisfaction + satisfactionPerJoy * joy,
  };
}

const models = {
  ...Object.fromEntries(Object.entries(details).map(([id, detail]) => [id, modelFrom(detail)])),
  ...(services as Record<ServiceId, Model>),
} as Record<ModelId, Model>;

export const ATTRACTIONS = Object.keys(attractions) as AttractionId[];
export const SERVICES = Object.keys(services) as ServiceId[];
/** Niveau à l'achat. */
export const MIN_LEVEL = 0;
/** Dernier niveau du tableau. Au-delà, chaque niveau ajoute des places, et une attraction gagne aussi des visiteurs et du prestige. */
export const TOP_LEVEL = balance.levels.length - 1;
/** La limite est technique : les montants doivent rester des entiers exacts. Un élément dont le prix monte doucement va plus loin. */
export const maxLevelOf = (model: ModelId): number =>
  models[model].upgradePercent === undefined ? balance.beyond.maxLevel : balance.beyond.maxServiceLevel;

export const isAttraction = (model: ModelId): boolean => Object.hasOwn(attractions, model);

export const isModelId = (value: unknown): value is ModelId =>
  typeof value === "string" && Object.hasOwn(models, value);

function percent(value: number, rate: number): number {
  return Math.round((value * rate) / 100);
}

/** Croissance composée à partir du dernier niveau du tableau, 1 avant. */
const growth = (percentPerLevel: number, level: number) => (percentPerLevel / 100) ** Math.max(0, level - TOP_LEVEL);

/** Le prix monte plus vite à partir de `steepFromLevel`, ce niveau compris. 1 jusqu'au dernier niveau du tableau. */
export function priceGrowth(level: number): number {
  const { pricePercent, steepFromLevel, steepPricePercent } = balance.beyond;
  const extraLevels = Math.max(0, level - TOP_LEVEL);
  const steepLevels = Math.max(0, level - steepFromLevel + 1);
  return (pricePercent / 100) ** (extraLevels - steepLevels) * (steepPricePercent / 100) ** steepLevels;
}

/** Prestige apporté au parc par une attraction, sans son effet : 0 jusqu'au dernier niveau du tableau, puis de plus en plus. */
export const prestigeOf = (model: ModelId, level: number): number =>
  ((details[model]?.prestigeShare ?? 0) / 100) * (growth(balance.beyond.prestigePercent, level) - 1);

export const pointsOf = (model: ModelId): Record<Trait, number> | null => details[model]?.points ?? null;

/** Effet unique d'un élément, tel qu'il est dans le catalogue. */
export const effectOf = (model: ModelId): Partial<Effects> => details[model]?.effect ?? {};

/** Ce que chaque étoile ajoute à l'effet unique. Vide pour un service. */
export const starGainOf = (model: ModelId): StarGain => details[model]?.star ?? models[model].star ?? {};

function rates(level: number) {
  const found = balance.levels[Math.min(level, TOP_LEVEL)];
  if (!found) throw new RangeError(`Niveau inconnu : ${level}`);
  const { capacityPoints, visitorsPoints } = balance.beyond;
  const extraLevels = Math.max(0, level - TOP_LEVEL);
  return {
    ...found,
    pricePercent: found.pricePercent * priceGrowth(level),
    capacityPercent: found.capacityPercent + capacityPoints * extraLevels,
    visitorsPercent: found.visitorsPercent + visitorsPoints * extraLevels,
  };
}

/** À l'euro dès 100 €, à dix centimes en dessous. */
function rounded(exact: number): number {
  const step = exact >= 10_000 ? 100 : 10;
  return Math.round(exact / step) * step;
}

/** Les montants du tableau restent exacts, ceux d'après sont arrondis. */
const amount = (cents: number, rate: number, level: number): number =>
  level <= TOP_LEVEL ? percent(cents, rate) : rounded((cents * rate) / 100);

function levelPriceOf(model: ModelId, level: number): number {
  const { priceCents, firstPriceCents, upgradePercent } = models[model];
  if (level === MIN_LEVEL && firstPriceCents !== undefined) return firstPriceCents;
  const firstUpgrade = MIN_LEVEL + 1;
  if (upgradePercent === undefined || level <= firstUpgrade) return amount(priceCents, rates(level).pricePercent, level);
  return rounded(levelPriceOf(model, firstUpgrade) * (upgradePercent / 100) ** (level - firstUpgrade));
}

/** Hausse du prix à chaque amélioration, en pourcentage, pour les éléments qui ont la leur. */
export const upgradePercentOf = (model: ModelId): number | null => models[model].upgradePercent ?? null;

/** Prix d'achat, au premier niveau. */
export const priceOf = (model: ModelId): number => levelPriceOf(model, MIN_LEVEL);

export const useTicksOf = (model: ModelId): number => models[model].useTicks;
/** `joyPercent` : poids du Plaisir, que la météo peut changer. Un service n'a pas de Plaisir. */
export function satisfactionFactorOf(model: ModelId, joyPercent = 100): number {
  const { satisfactionFactor = 1 } = models[model];
  const fromJoy = isAttraction(model) ? satisfactionFactor - balance.points.baseSatisfaction : 0;
  return satisfactionFactor + (fromJoy * (joyPercent - 100)) / 100;
}
export const reliefOf = (model: ModelId): Partial<Record<Need, number>> => models[model].relief;

/** Places d'un élément à un niveau donné. */
export const capacityOf = (model: ModelId, level: number): number => percent(models[model].capacity, rates(level).capacityPercent);

/** Visiteurs attirés par jour, arrondis, avant l'effet de la note. Un service n'attire personne. */
export function visitorsOf(model: ModelId, level: number): number {
  const detail = details[model];
  if (!detail) return 0;
  const visitors = Math.round(detail.points.crowd * detail.force * balance.points.visitorsPerCrowd);
  return percent(visitors, rates(level).visitorsPercent);
}

/** Prix pour passer de ce niveau au suivant, ou null au niveau maximum. */
export function upgradePriceOf(model: ModelId, level: number): number | null {
  return level >= maxLevelOf(model) ? null : levelPriceOf(model, level + 1);
}

/** Tout ce qui a été dépensé pour l'élément : achat et améliorations. */
export function spentOn(model: ModelId, level: number): number {
  let spent = 0;
  for (let l = MIN_LEVEL; l <= level; l++) spent += levelPriceOf(model, l);
  return spent;
}

export const resaleValueOf = (model: ModelId, level: number): number => percent(spentOn(model, level), balance.resalePercent);
