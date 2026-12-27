import attractions from "../catalog/attractions.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import services from "../catalog/services.json" with { type: "json" };

type Model = { priceCents: number; dailyCostCents: number; capacity: number };
type AttractionId = keyof typeof attractions;
type ServiceId = keyof typeof services;
export type ModelId = AttractionId | ServiceId;

const models: Record<ModelId, Model> = { ...attractions, ...services };

export const ATTRACTIONS = Object.keys(attractions) as AttractionId[];
export const SERVICES = Object.keys(services) as ServiceId[];
export const MAX_LEVEL = balance.levels.length;

export const isModelId = (value: unknown): value is ModelId =>
  typeof value === "string" && Object.hasOwn(models, value);

const percent = (value: number, rate: number) => Math.round((value * rate) / 100);

function rates(level: number) {
  const found = balance.levels[level - 1];
  if (!found) throw new RangeError(`Niveau inconnu : ${level}`);
  return found;
}

export const priceOf = (model: ModelId): number => models[model].priceCents;

/** Capacité et coût par jour d'un élément à un niveau donné. */
export function statsOf(model: ModelId, level: number): { capacity: number; dailyCostCents: number } {
  const { capacityPercent, dailyCostPercent } = rates(level);
  return {
    capacity: percent(models[model].capacity, capacityPercent),
    dailyCostCents: percent(models[model].dailyCostCents, dailyCostPercent),
  };
}

/** Prix pour passer de ce niveau au suivant, ou null au niveau maximum. */
export function upgradePriceOf(model: ModelId, level: number): number | null {
  return level >= MAX_LEVEL ? null : percent(priceOf(model), rates(level + 1).upgradePercent);
}

/** Une part de tout ce qui a été dépensé pour l'élément : achat et améliorations. */
export function resaleValueOf(model: ModelId, level: number): number {
  let spent = priceOf(model);
  for (let l = 1; l < level; l++) spent += upgradePriceOf(model, l) ?? 0;
  return percent(spent, balance.resalePercent);
}
