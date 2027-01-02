import type { ModelId } from "../catalog.ts";
import type { Emit } from "../events.ts";
import { nextRandom } from "../lib/random.ts";
import { drawPearlKind, EARLY_CHANCE_PERCENT, EARLY_MS, pearlCountOf, pearlStageOf, RIPE_MS, starPriceOf, type PearlKind } from "../pearls.ts";
import type { GameState } from "../state.ts";

/** Laisse passer un temps réel. Une perle mûre attend : rien ne pousse de plus, et rien ne se perd. */
export function growPearl(state: GameState, realMs: number, emit: Emit): void {
  const { pearls, variables } = state;
  if (!variables.pearls || pearls.leftMs === 0) return;
  pearls.leftMs = Math.max(0, pearls.leftMs - realMs);
  if (pearls.leftMs === 0) emit({ type: "pearlRipe", kind: pearls.kind });
}

/** Une perle mûre est toujours bonne. Cueillie trop tôt, elle peut ne rien donner. L'huître recommence aussitôt. */
export function pickPearl(state: GameState, emit: Emit): void {
  const { pearls, records } = state;
  const { kind } = pearls;
  const kept = pearlStageOf(state) === "ripe" || nextRandom(pearls) * 100 < EARLY_CHANCE_PERCENT;
  if (kept) {
    const [low, high] = pearlCountOf(kind);
    const count = low + Math.floor(nextRandom(pearls) * (high - low + 1));
    pearls.held += count;
    records.pearls += count;
    if (kind === "golden") records.goldenPearls += 1;
    emit({ type: "pearlPicked", kind, count });
  } else {
    records.lostPearls += 1;
    emit({ type: "pearlLost" });
  }
  pearls.kind = drawPearlKind(pearls);
  pearls.leftMs = RIPE_MS;
}

export function addStar(state: GameState, model: ModelId, emit: Emit): void {
  const { pearls } = state;
  const cost = starPriceOf(state, model)!;
  pearls.held -= cost;
  pearls.stars[model] = cost;
  emit({ type: "starAdded", model, stars: cost, cost });
}

/** Pour les tests : l'huître porte tout de suite cette perle. */
export function setOyster(state: GameState, kind: PearlKind, ripe: boolean, emit: Emit): void {
  Object.assign(state.pearls, { kind, leftMs: ripe ? 0 : EARLY_MS });
  if (ripe) emit({ type: "pearlRipe", kind });
}
