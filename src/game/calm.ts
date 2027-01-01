import { capacityOf } from "../core/catalog.ts";
import { TICKS_PER_DAY, type DeepReadonly, type GameState } from "../core/state.ts";
import { occupancyOf } from "../core/stats.ts";

/** Un nombre affiché ne change que si le vrai s'en écarte de plus d'un quart, et d'au moins une personne. */
const STEP = 0.25;
/** Une affluence s'oublie en quelques journées de jeu. */
const MEMORY_TICKS = 4 * TICKS_PER_DAY;

type Peak = { value: number; shown: number };
export type QueueSize = "none" | "short" | "medium" | "long";

/** Monte aussitôt avec la foule, redescend lentement. */
function follow(peak: Peak, now: number, passed: number): void {
  peak.value = Math.max(now, peak.value * Math.exp(-passed / MEMORY_TICKS));
  if (peak.value < 0.5) peak.shown = 0;
  else if (Math.abs(peak.value - peak.shown) > Math.max(1, peak.shown * STEP) || peak.shown === 0) peak.shown = Math.round(peak.value);
}
/** 7, 15, 40 : un nombre rond se lit d'un coup d'œil. */
const roundOff = (value: number): number => (value < 10 ? value : value < 50 ? Math.round(value / 5) * 5 : Math.round(value / 10) * 10);

/**
 * Ce que la fiche d'un lieu peut afficher sans défiler. Une journée passe en quelques secondes et la file bouge à chaque tour :
 * on montre jusqu'où elle est montée ces derniers temps, en nombres ronds.
 */
export class Calm {
  readonly #places = new Map<number, { queue: Peak; using: Peak }>();
  #now = 0;

  /** À appeler à chaque image, même quand aucune fiche n'est ouverte. */
  update(state: DeepReadonly<GameState>): void {
    const now = state.clock.day * TICKS_PER_DAY + state.clock.tick;
    const passed = Math.max(0, now - this.#now);
    if (passed === 0 && this.#places.size === state.buildings.length) return;
    this.#now = now;
    const occupancy = occupancyOf(state);
    for (const { id } of state.buildings) {
      const { using = 0, queue = [] } = occupancy.get(id) ?? {};
      const place = this.#places.get(id) ?? { queue: { value: 0, shown: 0 }, using: { value: 0, shown: 0 } };
      this.#places.set(id, place);
      follow(place.queue, queue.length, passed);
      follow(place.using, using, passed);
    }
    for (const id of this.#places.keys()) if (!state.buildings.some((building) => building.id === id)) this.#places.delete(id);
  }

  /** Une autre partie commence : rien de l'ancienne ne compte. */
  clear(): void {
    this.#places.clear();
    this.#now = 0;
  }

  crowdOf({ id, model, level }: DeepReadonly<GameState["buildings"][number]>): { using: number; queue: number; size: QueueSize } {
    const capacity = capacityOf(model, level);
    const place = this.#places.get(id);
    // Une seule personne, c'est quelqu'un qui passe la porte.
    const longest = place?.queue.shown ?? 0;
    const queue = longest > 1 ? longest : 0;
    const size = queue === 0 ? "none" : queue < capacity / 2 ? "short" : queue < capacity * 1.5 ? "medium" : "long";
    return { using: Math.min(capacity, place?.using.shown ?? 0), queue: roundOff(queue), size };
  }
}
