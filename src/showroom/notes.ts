import { isModelId, type ModelId } from "../core/catalog.ts";
import { STAGES } from "./stages.ts";

/** Un commentaire sur un dessin. */
export type Note = {
  id: string;
  model: ModelId;
  /** Premier niveau de l'étape visée (voir STAGES), ou null pour toutes les étapes. */
  fromLevel: number | null;
  /** Endroit montré, en pixels de dessin depuis le coin arrière de l'emplacement. */
  spot: { x: number; y: number } | null;
  text: string;
  createdAt: number;
  /** Mis par Claude une fois le dessin changé, avec sa réponse. */
  done: boolean;
  answer: string;
};
export type NoteDraft = Pick<Note, "model" | "fromLevel" | "spot" | "text">;

type Snapshot = { id: string; data(): Record<string, unknown> | undefined };
type Doc = { set(data: object): Promise<void>; update(data: object): Promise<void>; delete(): Promise<void> };
type Database = {
  collection(path: string): {
    doc(id?: string): Doc;
    onSnapshot(next: (all: { docs: Snapshot[]; metadata: { fromCache: boolean } }) => void, error: (problem: { code: string }) => void): () => void;
  };
};
type Hot = { ready?(start: (data: Record<string, unknown>) => void): void; data?: Record<string, unknown>; snapshot(read: () => unknown): void };
declare global {
  interface Window {
    /** Fourni par claude.ai quand la page est en ligne. */
    claude?: { use(name: string): Promise<unknown>; hot?: Hot };
  }
}

const COLLECTION = "notes";
const SLOW_MS = 10_000;

/** Lit un document sans lui faire confiance. Null s'il ne ressemble pas à un commentaire. */
export function readNote(id: string, data: Record<string, unknown> | undefined): Note | null {
  if (!data || !isModelId(data.model) || typeof data.text !== "string") return null;
  const { fromLevel, createdAt, answer } = data;
  const spot = data.spot as { x?: unknown; y?: unknown } | null | undefined;
  return {
    id,
    model: data.model,
    fromLevel: typeof fromLevel === "number" && STAGES.includes(fromLevel) ? fromLevel : null,
    spot: Number.isFinite(spot?.x) && Number.isFinite(spot?.y) ? { x: spot!.x as number, y: spot!.y as number } : null,
    text: data.text,
    createdAt: typeof createdAt === "number" ? createdAt : 0,
    done: data.done === true,
    answer: typeof answer === "string" ? answer : "",
  };
}

export type Access = "opening" | "slow" | "ready" | "absent";

/** Les commentaires gardés avec la page, sur claude.ai. */
export class NoteStore {
  notes: readonly Note[] = [];
  access: Access = "opening";
  #db: Database | null = null;
  readonly #changed: () => void;

  constructor(changed: () => void) {
    this.#changed = changed;
  }

  async open(): Promise<void> {
    const slow = setTimeout(() => this.#become("slow"), SLOW_MS);
    const close = () => {
      clearTimeout(slow);
      this.#become("absent");
    };
    try {
      this.#db = ((await window.claude?.use("db")) ?? null) as Database | null;
    } catch {
      this.#db = null;
    }
    if (!this.#db) return close();
    this.#db.collection(COLLECTION).onSnapshot(({ docs, metadata }) => {
      this.notes = docs.flatMap((item) => readNote(item.id, item.data()) ?? []).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
      if (!metadata.fromCache) {
        clearTimeout(slow);
        this.access = "ready";
      }
      this.#changed();
    }, close);
  }
  #become(access: Access): void {
    this.access = access;
    this.#changed();
  }

  add = (draft: NoteDraft): Promise<void> => this.#at().set({ ...draft, createdAt: Date.now(), done: false, answer: "" });
  /** Un commentaire modifié est de nouveau à faire. */
  change = (id: string, draft: NoteDraft): Promise<void> => this.#at(id).update({ ...draft, done: false, answer: "" });
  remove = (id: string): Promise<void> => this.#at(id).delete();
  #at(id?: string): Doc {
    if (!this.#db) throw new Error("Commentaires absents");
    return this.#db.collection(COLLECTION).doc(id);
  }
}
