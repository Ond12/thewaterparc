import type { ModelId } from "../core/catalog.ts";
import { models } from "../text/fr.ts";
import { NoteStore, type Access, type Note } from "./notes.ts";
import { shortStage, STAGES, stageOf } from "./stages.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

const STATUS: Record<Access, string> = {
  opening: "Ouverture des commentaires…",
  slow: "Les commentaires tardent à s'ouvrir.",
  ready: "",
  absent: "Commentaires indisponibles ici. Ouvre la page sur claude.ai, connecté à ton compte.",
};
const HINT = "Touche le dessin pour montrer un endroit.";
const stageName = ({ fromLevel }: Pick<Note, "fromLevel">) => (fromLevel === null ? "Toutes les étapes" : shortStage(fromLevel));

type Spot = NonNullable<Note["spot"]>;
type Where = { model: ModelId; level: number };

/** Le formulaire, la liste et les repères posés sur le dessin. */
export class Comments {
  readonly #where: () => Where;
  readonly #go: (model: ModelId, level: number) => void;
  readonly #store = new NoteStore(() => this.show());
  #spot: Spot | null = null;
  #editing: Note | null = null;
  #saving = false;
  #removing: string | null = null;
  #pins: { button: HTMLElement; spot: Spot }[] = [];
  /** Le bâtiment du brouillon : en changer retire le repère, qui n'aurait plus de sens. */
  #model: ModelId | null = null;

  constructor(where: () => Where, go: (model: ModelId, level: number) => void) {
    this.#where = where;
    this.#go = go;
    el("note-form").addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#save();
    });
    el("note-text").addEventListener("input", () => this.#showForm());
    el("note-cancel").addEventListener("click", () => this.#clear());
    el("tab-figures").addEventListener("click", () => this.#openTab(false));
    el("tab-notes").addEventListener("click", () => this.#openTab(true));
    this.#restore();
    void this.#store.open();
  }

  /** Une nouvelle version de la page la recharge : le brouillon la traverse. */
  #restore(): void {
    const hot = window.claude?.hot;
    const start = (saved: Record<string, unknown> | undefined) => {
      if (typeof saved?.text !== "string" || !saved.text) return;
      el<HTMLTextAreaElement>("note-text").value = saved.text;
      el<HTMLSelectElement>("note-scope").value = saved.all ? "all" : "stage";
      this.#openTab(true);
      this.show();
    };
    hot?.snapshot(() => ({ text: el<HTMLTextAreaElement>("note-text").value, all: el<HTMLSelectElement>("note-scope").value === "all" }));
    if (hot?.ready) hot.ready(start);
    else start(hot?.data);
  }

  #openTab(notes: boolean): void {
    el("figures-page").hidden = notes;
    el("notes-page").hidden = !notes;
    el("tab-figures").setAttribute("aria-pressed", String(!notes));
    el("tab-notes").setAttribute("aria-pressed", String(notes));
  }

  /** Un endroit touché sur le dessin. */
  point(spot: Spot): void {
    this.#openTab(true);
    if (this.#store.access !== "ready") return;
    this.#spot = spot;
    this.#showPins();
    this.#showForm();
    el("note-text").focus();
  }

  #clear(): void {
    this.#spot = this.#editing = null;
    el<HTMLTextAreaElement>("note-text").value = "";
    this.#say("");
    this.show();
  }
  #say(text: string): void {
    el("note-message").textContent = text || STATUS[this.#store.access] || HINT;
  }

  async #save(): Promise<void> {
    const text = el<HTMLTextAreaElement>("note-text").value.trim();
    if (!text || this.#saving || this.#store.access !== "ready") return;
    const { model, level } = this.#where();
    const draft = { model, text, spot: this.#spot, fromLevel: el<HTMLSelectElement>("note-scope").value === "all" ? null : STAGES[stageOf(level)]! };
    this.#saving = true;
    this.#showForm();
    try {
      await (this.#editing ? this.#store.change(this.#editing.id, draft) : this.#store.add(draft));
      this.#clear();
      this.#say("Commentaire enregistré.");
    } catch {
      this.#say("Pas enregistré. Ton texte est toujours là : réessaie.");
    } finally {
      this.#saving = false;
      this.#showForm();
    }
  }

  #edit(note: Note): void {
    this.#open(note);
    this.#editing = note;
    this.#spot = note.spot;
    el<HTMLTextAreaElement>("note-text").value = note.text;
    el<HTMLSelectElement>("note-scope").value = note.fromLevel === null ? "all" : "stage";
    this.#say("");
    this.show();
    el("note-text").focus();
  }
  async #remove(note: Note): Promise<void> {
    if (this.#removing !== note.id) {
      this.#removing = note.id;
      return this.#showLists();
    }
    this.#removing = null;
    try {
      await this.#store.remove(note.id);
      if (this.#editing?.id === note.id) this.#clear();
    } catch {
      this.#say("Pas supprimé. Réessaie.");
      this.#showLists();
    }
  }
  /** Montre le dessin dont parle le commentaire. */
  #open(note: Note): void {
    const { level } = this.#where();
    this.#go(note.model, note.fromLevel === null || STAGES[stageOf(level)] === note.fromLevel ? level : note.fromLevel);
    this.#openTab(true);
  }

  #card(note: Note, title: string): HTMLElement {
    const item = make("li", "", note.done ? "done" : "");
    const head = make("button", "", "note-head");
    head.append(make("strong", title), make("span", note.done ? `${stageName(note)}, fait` : stageName(note)));
    head.addEventListener("click", () => this.#open(note));
    item.append(head, make("p", note.text));
    if (note.answer) item.append(make("p", `Claude : ${note.answer}`, "answer"));
    const actions = make("div");
    const edit = make("button", "Modifier");
    edit.addEventListener("click", () => this.#edit(note));
    const remove = make("button", this.#removing === note.id ? "Confirmer" : "Supprimer");
    remove.addEventListener("click", () => void this.#remove(note));
    actions.append(edit, remove);
    item.append(actions);
    return item;
  }

  /** À appeler quand le bâtiment ou le niveau change. */
  show(): void {
    const { model } = this.#where();
    if (this.#model !== null && this.#model !== model) {
      this.#spot = null;
      if (this.#editing && this.#editing.model !== model) {
        this.#editing = null;
        el<HTMLTextAreaElement>("note-text").value = "";
      }
    }
    this.#model = model;
    this.#showForm();
    this.#showLists();
    this.#showPins();
    if (!this.#saving) this.#say("");
  }

  #showForm(): void {
    const ready = this.#store.access === "ready";
    const text = el<HTMLTextAreaElement>("note-text");
    text.disabled = !ready;
    el<HTMLSelectElement>("note-scope").disabled = !ready;
    el("note-stage").textContent = `Cette étape (${shortStage(STAGES[stageOf(this.#where().level)]!)})`;
    const save = el<HTMLButtonElement>("note-save");
    save.disabled = !ready || this.#saving || !text.value.trim();
    save.textContent = this.#editing ? "Enregistrer" : "Ajouter";
    el<HTMLButtonElement>("note-cancel").disabled = !this.#editing && !this.#spot && !text.value;
  }

  #here = (): Note[] => this.#store.notes.filter(({ model }) => model === this.#where().model);

  #showLists(): void {
    const { notes, access } = this.#store;
    const here = this.#here();
    const left = (list: readonly Note[]) => list.filter(({ done }) => !done).length;
    el("tab-notes").textContent = `Commentaires (${left(here)})`;
    el("view-notes").textContent = `Commentaires (${left(notes)})`;
    const empty = (text: string) => make("li", access === "ready" ? text : STATUS[access], "empty");
    el("note-list").replaceChildren(...(here.length ? here.map((note, i) => this.#card(note, `N° ${i + 1}`)) : [empty("Aucun commentaire sur ce bâtiment.")]));
    // Les plus récents d'abord, et ce qui est fait à la fin.
    const all = [...notes].reverse().sort((a, b) => Number(a.done) - Number(b.done));
    el("all-notes").replaceChildren(...(all.length ? all.map((note) => this.#card(note, models[note.model])) : [empty("Aucun commentaire. Choisis un bâtiment, puis touche son dessin.")]));
  }

  #showPins(): void {
    const from = STAGES[stageOf(this.#where().level)];
    this.#pins = [];
    this.#here().forEach((note, i) => {
      if (!note.spot || note.done || note.id === this.#editing?.id || (note.fromLevel !== null && note.fromLevel !== from)) return;
      const button = make("button", String(i + 1), "pin");
      button.title = note.text;
      button.setAttribute("aria-label", `Commentaire ${i + 1} : ${note.text}`);
      button.addEventListener("click", () => {
        this.#openTab(true);
        const card = el("note-list").children[i];
        card?.scrollIntoView({ block: "nearest" });
        card?.querySelector<HTMLElement>(".note-head")?.focus({ preventScroll: true });
      });
      this.#pins.push({ button, spot: note.spot });
    });
    if (this.#spot) this.#pins.push({ button: make("span", "?", "pin draft"), spot: this.#spot });
    el("pins").replaceChildren(...this.#pins.map(({ button }) => button));
  }

  /** À chaque image : les repères suivent le zoom et le déplacement. `at` donne la place à l'écran, en pixels CSS. */
  movePins(at: (spot: Spot) => readonly [number, number]): void {
    for (const { button, spot } of this.#pins) {
      const [x, y] = at(spot);
      button.style.transform = `translate(${x}px, ${y}px)`;
    }
  }
}
