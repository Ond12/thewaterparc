import {
  applyAdminCommand,
  applyCommand,
  type AdminCommand,
  type Command,
  type Result,
} from "./commands.ts";
import type { Difficulty } from "./difficulty.ts";
import type { GameEvent } from "./events.ts";
import { deserialize, serialize } from "./save.ts";
import { createState, TICK_MS, type DeepReadonly, type GameState } from "./state.ts";
import { runTick } from "./tick.ts";

type Listener = (event: GameEvent) => void;

/** Seule porte d'entrée du moteur, pour la console, le panneau admin, les tests et le futur affichage. */
export class GameSession {
  readonly #state: GameState;
  readonly #listeners = new Set<Listener>();
  #events: GameEvent[] = [];
  /** Temps de jeu reçu mais pas encore joué, inférieur à un tour. */
  #pendingMs = 0;

  private constructor(state: GameState) {
    this.#state = state;
  }

  static create(seed: number, difficulty?: Difficulty): GameSession {
    return new GameSession(createState(seed, difficulty));
  }

  /** Lève une `SaveError` si le texte n'est pas une partie valide. */
  static load(text: string): GameSession {
    return new GameSession(deserialize(text));
  }

  get state(): DeepReadonly<GameState> {
    return this.#state;
  }

  dispatch(command: Command): Result {
    const result = applyCommand(this.#state, command, this.#queue);
    this.#publish();
    return result;
  }

  admin(command: AdminCommand): Result {
    const result = applyAdminCommand(this.#state, command, () => runTick(this.#state, this.#queue));
    this.#publish();
    return result;
  }

  /** Fait avancer le jeu d'une durée réelle. Sans effet en pause ou quand le parc est fermé. */
  advance(realMs: number): void {
    if (!Number.isFinite(realMs) || realMs < 0) throw new RangeError("Durée invalide.");
    const { clock } = this.#state;
    if (clock.phase !== "open") {
      this.#pendingMs = 0;
      return;
    }
    this.#pendingMs += realMs * clock.speed;
    while (this.#pendingMs >= TICK_MS && clock.phase === "open") {
      this.#pendingMs -= TICK_MS;
      runTick(this.#state, this.#queue);
    }
    if (clock.phase !== "open") this.#pendingMs = 0;
    this.#publish();
  }

  /** Renvoie la fonction qui arrête l'écoute. */
  on(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  save(): string {
    return serialize(this.#state);
  }

  readonly #queue = (event: GameEvent): void => {
    this.#events.push(event);
  };

  /** Les événements partent une fois l'opération finie : un auditeur voit toujours un état complet. */
  #publish(): void {
    const events = this.#events;
    this.#events = [];
    for (const event of events) for (const listener of [...this.#listeners]) listener(event);
  }
}
