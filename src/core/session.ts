import {
  applyAdminCommand,
  applyCommand,
  type AdminCommand,
  type Command,
  type Result,
} from "./commands.ts";
import type { AwayReport, GameEvent } from "./events.ts";
import { deserialize, serialize } from "./save.ts";
import { createState, TICK_MS, type DeepReadonly, type GameState } from "./state.ts";
import { payAbsence } from "./systems/absence.ts";
import { updateAchievements } from "./systems/achievements.ts";
import { updateGoals } from "./systems/goals.ts";
import { growPearl } from "./systems/pearls.ts";
import { passTraining } from "./systems/training.ts";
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

  static create(seed: number): GameSession {
    return new GameSession(createState(seed));
  }

  /** Lève une `SaveError` si le texte n'est pas une partie valide. */
  static load(text: string): GameSession {
    const session = new GameSession(deserialize(text));
    // Une partie d'avant les objectifs ou les succès peut déjà en remplir : ils sont donnés tout de suite, et annoncés à la prochaine action.
    updateGoals(session.#state, session.#queue);
    updateAchievements(session.#state, session.#queue);
    return session;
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
    const result = applyAdminCommand(this.#state, command, () => runTick(this.#state, this.#queue), this.#queue);
    this.#publish();
    return result;
  }

  /** Fait avancer le jeu d'une durée réelle. Sans effet en pause ou quand le parc est fermé. */
  advance(realMs: number): void {
    checkDuration(realMs);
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

  /**
   * À appeler au retour du joueur, avec la durée réelle de son absence : le parc a tourné sans lui.
   * Le moteur ne lit jamais l'heure : c'est l'affichage qui la mesure. Null si l'absence ne rapporte rien.
   */
  comeBack(awayMs: number): AwayReport | null {
    checkDuration(awayMs);
    const report = payAbsence(this.#state, awayMs, this.#queue);
    this.#publish();
    return report;
  }

  /** À appeler avec tout le temps réel écoulé, absences comprises : les formations et la perle avancent aussi en pause et jeu fermé. */
  passTime(realMs: number): void {
    checkDuration(realMs);
    passTraining(this.#state, realMs, this.#queue);
    growPearl(this.#state, realMs, this.#queue);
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

function checkDuration(ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) throw new RangeError("Durée invalide.");
}
