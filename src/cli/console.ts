import type { Result } from "../core/commands.ts";
import { isSeed } from "../core/lib/random.ts";
import { SaveError } from "../core/save.ts";
import { GameSession } from "../core/session.ts";
import { TICKS_PER_DAY, type Speed } from "../core/state.ts";
import {
  describeEvent,
  formatMoney,
  formatTicks,
  parseMoney,
  phases,
  refusals,
  saveProblems,
} from "../text/fr.ts";

export type Files = { read(name: string): string; write(name: string, text: string): void };

const HELP = `Commandes :
  etat              afficher le parc
  jour              ouvrir le parc (ou passer au jour suivant)
  avancer <s>       laisser passer un nombre de secondes
  fin               jouer le reste de la journée
  vitesse <0|1|2|4> changer la vitesse (0 = pause)
  prix <euros>      changer le prix d'entrée
  argent <euros>    fixer la trésorerie (test)
  sauver <nom>      enregistrer la partie dans un fichier
  charger <nom>     reprendre une partie
  nouveau [graine]  recommencer une partie
  aide              afficher cette liste
  quitter           fermer la console`;

/** Console de test. Le temps n'avance que sur demande, pour des essais reproductibles. */
export class TestConsole {
  #session: GameSession;
  #log: string[] = [];
  readonly #files: Files;

  constructor(files: Files, seed = 1) {
    this.#files = files;
    this.#session = this.#listen(GameSession.create(seed));
  }

  run(line: string): string {
    const [name = "", ...rest] = line.trim().split(/\s+/);
    const answer = this.#execute(name.toLowerCase(), rest.join(" "));
    const lines = [...this.#log, answer];
    this.#log = [];
    return lines.filter(Boolean).join("\n");
  }

  #execute(name: string, arg: string): string {
    switch (name) {
      case "":
        return "";
      case "aide":
        return HELP;
      case "etat":
      case "état":
        return this.#status();
      case "jour":
        return this.#report(this.#session.dispatch({ type: "startDay" }));
      case "avancer":
        return this.#advance(arg);
      case "fin":
        return this.#report(this.#session.admin({ type: "finishDay" }));
      case "vitesse":
        return this.#report(
          this.#session.dispatch({ type: "setSpeed", speed: (arg === "" ? NaN : Number(arg)) as Speed }),
        );
      case "prix":
        return this.#report(
          this.#session.dispatch({ type: "setPrice", item: "entry", cents: parseMoney(arg) ?? NaN }),
        );
      case "argent":
        return this.#report(this.#session.admin({ type: "setCash", cents: parseMoney(arg) ?? NaN }));
      case "sauver":
        return this.#save(arg);
      case "charger":
        return this.#load(arg);
      case "nouveau":
        return this.#restart(arg);
      default:
        return `Commande inconnue : ${name}. Tapez « aide ».`;
    }
  }

  #listen(session: GameSession): GameSession {
    session.on((event) => this.#log.push(describeEvent(event)));
    return session;
  }

  #report(result: Result): string {
    return result.ok ? this.#status() : refusals[result.reason];
  }

  #status(): string {
    const { clock, finance } = this.#session.state;
    const speed = clock.speed === 0 ? "pause" : `vitesse x${clock.speed}`;
    return [
      `Jour ${clock.day} · ${phases[clock.phase]} · ${formatTicks(clock.tick)} sur ${formatTicks(TICKS_PER_DAY)} · ${speed}`,
      `Trésorerie ${formatMoney(finance.cashCents)} · entrée ${formatMoney(finance.entryPriceCents)}`,
    ].join("\n");
  }

  #advance(arg: string): string {
    const seconds = Number(arg.replace(",", "."));
    // Une journée dure 3 minutes : au-delà d'une heure, c'est une faute de frappe.
    if (arg === "" || !(seconds >= 0 && seconds <= 3600)) return "Indiquez une durée de 0 à 3600 secondes.";
    if (this.#session.state.clock.phase !== "open") return refusals.notOpen;
    this.#session.advance(seconds * 1000);
    return this.#status();
  }

  #save(name: string): string {
    if (!isFileName(name)) return "Donnez un nom simple, par exemple : sauver essai1";
    try {
      this.#files.write(`${name}.partie.json`, this.#session.save());
      return `Partie enregistrée dans ${name}.partie.json`;
    } catch {
      return `Impossible d'écrire ${name}.partie.json`;
    }
  }

  #load(name: string): string {
    if (!isFileName(name)) return "Donnez un nom simple, par exemple : charger essai1";
    let text: string;
    try {
      text = this.#files.read(`${name}.partie.json`);
    } catch {
      return `Impossible de lire ${name}.partie.json`;
    }
    try {
      this.#session = this.#listen(GameSession.load(text));
      return this.#status();
    } catch (error) {
      if (error instanceof SaveError) return saveProblems[error.problem];
      throw error;
    }
  }

  #restart(arg: string): string {
    const seed = arg === "" ? 1 : Number(arg);
    if (!isSeed(seed)) return "La graine est un nombre entier entre 0 et 4294967295.";
    this.#session = this.#listen(GameSession.create(seed));
    return this.#status();
  }
}

const isFileName = (name: string) => /^[\p{L}\p{N}_-]+$/u.test(name);
