import attractions from "../catalog/attractions.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import services from "../catalog/services.json" with { type: "json" };

export const NEEDS = ["fun", "hunger", "rest", "hygiene"] as const;
export type Need = (typeof NEEDS)[number];

/** Prix, coût et capacité sont ceux de référence : `balance.json` en donne une part à chaque niveau. */
type Model = {
  priceCents: number;
  dailyCostCents: number;
  capacity: number;
  /** Visiteurs attirés par jour au niveau de référence. Un service n'attire personne. */
  visitors?: number;
  /** Durée d'une utilisation, en tours. */
  useTicks: number;
  /** De combien chaque besoin baisse après une utilisation. */
  relief: Partial<Record<Need, number>>;
  /** Multiplie la satisfaction gagnée. 1 par défaut. */
  satisfactionFactor?: number;
};
type AttractionId = keyof typeof attractions;
type ServiceId = keyof typeof services;
export type ModelId = AttractionId | ServiceId;

const models: Record<ModelId, Model> = { ...attractions, ...services };

export const ATTRACTIONS = Object.keys(attractions) as AttractionId[];
export const SERVICES = Object.keys(services) as ServiceId[];
/** Niveau à l'achat. */
export const MIN_LEVEL = 0;
/** Dernier niveau du tableau. Au-delà, une attraction gagne du prestige et un service gagne des places. */
export const TOP_LEVEL = balance.levels.length - 1;
/** La limite est technique : les montants doivent rester des entiers exacts. Aucune partie ne l'atteint. */
export const MAX_LEVEL = balance.beyond.maxLevel;

export const isAttraction = (model: ModelId): boolean => Object.hasOwn(attractions, model);

export const isModelId = (value: unknown): value is ModelId =>
  typeof value === "string" && Object.hasOwn(models, value);

const percent = (value: number, rate: number) => Math.round((value * rate) / 100);

/** Croissance composée à partir du dernier niveau du tableau, 1 avant. */
const growth = (percentPerLevel: number, level: number) => (percentPerLevel / 100) ** Math.max(0, level - TOP_LEVEL);

const allVisitors = Object.values(attractions).reduce((sum, { visitors }) => sum + visitors, 0);

/** Prestige apporté au parc par une attraction : 0 jusqu'au dernier niveau du tableau, puis de plus en plus. Plus elle attire de monde, plus elle compte. */
export const prestigeOf = (model: ModelId, level: number): number =>
  ((models[model].visitors ?? 0) / allVisitors) * (growth(balance.beyond.prestigePercent, level) - 1);

function rates(level: number) {
  const found = balance.levels[Math.min(level, TOP_LEVEL)];
  if (!found) throw new RangeError(`Niveau inconnu : ${level}`);
  const { pricePercent, dailyCostPercent } = balance.beyond;
  return {
    ...found,
    pricePercent: found.pricePercent * growth(pricePercent, level),
    dailyCostPercent: found.dailyCostPercent * growth(dailyCostPercent, level),
  };
}

/** Au-delà du tableau, les montants sont arrondis : à l'euro dès 100 €, à dix centimes en dessous. */
function amount(cents: number, rate: number, level: number): number {
  const exact = (cents * rate) / 100;
  if (level <= TOP_LEVEL) return Math.round(exact);
  const step = exact >= 10_000 ? 100 : 10;
  return Math.round(exact / step) * step;
}

const levelPriceOf = (model: ModelId, level: number) => amount(models[model].priceCents, rates(level).pricePercent, level);

/** Prix d'achat, au premier niveau. */
export const priceOf = (model: ModelId): number => levelPriceOf(model, MIN_LEVEL);

export const useTicksOf = (model: ModelId): number => models[model].useTicks;
export const satisfactionFactorOf = (model: ModelId): number => models[model].satisfactionFactor ?? 1;
export const reliefOf = (model: ModelId): Partial<Record<Need, number>> => models[model].relief;

/** Capacité et coût par jour d'un élément à un niveau donné. */
export function statsOf(model: ModelId, level: number): { capacity: number; dailyCostCents: number } {
  const { capacityPercent, dailyCostPercent } = rates(level);
  const extraPoints = isAttraction(model) ? 0 : balance.beyond.serviceCapacityPoints * Math.max(0, level - TOP_LEVEL);
  return {
    capacity: percent(models[model].capacity, capacityPercent + extraPoints),
    dailyCostCents: amount(models[model].dailyCostCents, dailyCostPercent, level),
  };
}

/** Visiteurs attirés par jour, arrondis, avant l'effet de la note. */
export const visitorsOf = (model: ModelId, level: number): number =>
  percent(models[model].visitors ?? 0, rates(level).visitorsPercent);

/** Prix pour passer de ce niveau au suivant, ou null au niveau maximum. */
export function upgradePriceOf(model: ModelId, level: number): number | null {
  return level >= MAX_LEVEL ? null : levelPriceOf(model, level + 1);
}

/** Tout ce qui a été dépensé pour l'élément : achat et améliorations. */
export function spentOn(model: ModelId, level: number): number {
  let spent = 0;
  for (let l = MIN_LEVEL; l <= level; l++) spent += levelPriceOf(model, l);
  return spent;
}

export const resaleValueOf = (model: ModelId, level: number): number => percent(spentOn(model, level), balance.resalePercent);
