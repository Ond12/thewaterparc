import "./panel.css";
import { TestConsole } from "../cli/console.ts";
import { ANIMATIONS } from "../core/animations.ts";
import { BUFF_KEYS } from "../core/buffs.ts";
import { ATTRACTIONS, maxLevelOf, MIN_LEVEL, SERVICES, type ModelId } from "../core/catalog.ts";
import type { AdminCommand, Command, Result } from "../core/commands.ts";
import { SaveError } from "../core/save.ts";
import { GameSession } from "../core/session.ts";
import { seasonBestOf, seasonTargetOf, THEMES } from "../core/season.ts";
import { MAX_STARS, PEARL_KINDS } from "../core/pearls.ts";
import { JOBS, MAX_PER_JOB } from "../core/staff.ts";
import { VARIABLES, type DeepReadonly, type GameState } from "../core/state.ts";
import { MAX_STAT_LEVEL, MAX_STAT_POINTS, STATS, statLevelOf } from "../core/training.ts";
import { currentWeatherOf, WEATHERS } from "../core/weather.ts";
import { animations, buffNames, describeEvent, describeTraining, formatEuros, jobs, models, parseMoney, pearlNames, refusals, saveProblems, statNames, themeNames, variables, viewBuff, viewOyster, viewSeason, viewStat, weathers } from "../text/fr.ts";
import { buffPicture } from "./buffIcons.ts";

/** Panneau admin du jeu, réservé à la version construite avec `npm run build:jeu:triche`. */
export type Game = {
  session: () => GameSession;
  store: () => void;
  replaceGame: (next: GameSession, message: string) => void;
  playGesture: () => void;
  openTraining: () => void;
  closeMenu: () => void;
  /** Centre la vue sur un emplacement. */
  look: (model: ModelId) => void;
};
type ReadState = DeepReadonly<GameState>;

const COPY_KEY = "thewaterparc.jeu.copieAdmin";
const HOUR = 3_600_000;
const REFRESH_MS = 200;
const MODELS: ModelId[] = [...SERVICES, ...ATTRACTIONS];
/** Le jeu a déjà ses boutons pour ça, et ils gardent son affichage à jour. */
const REFUSED = ["vitesse", "sauver", "charger", "nouveau", "quitter"];
const MAX_LINES = 60;
const OK: Result = { ok: true };

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
const enable = (button: HTMLButtonElement, on: boolean) => {
  if (button.disabled === on) button.disabled = !on;
};
const press = (button: HTMLButtonElement, on: boolean) => button.setAttribute("aria-pressed", String(on));

export function preparePanel(game: Game): void {
  /** Remet chaque valeur affichée à jour. */
  const refreshers: ((state: ReadState) => void)[] = [];
  const status = make("p", "status");
  status.setAttribute("role", "status");
  const say = (text: string) => setText(status, text);

  const admin = (command: AdminCommand): Result => game.session().admin(command);
  const play = (command: Command): Result => game.session().dispatch(command);

  /** Fait l'action, la sauvegarde et dit ce qui s'est passé. Un texte rendu par l'action remplace `done`. */
  function perform(done: string, action: () => Result | string): void {
    const result = action();
    game.store();
    refresh();
    say(typeof result === "string" ? result : result.ok ? done : refusals[result.reason]);
  }
  function button(text: string, done: string, action: () => Result | string, label = ""): HTMLButtonElement {
    const element = make("button", "", text);
    if (label) element.setAttribute("aria-label", label);
    element.addEventListener("click", () => perform(done, action));
    return element;
  }
  function group(...buttons: HTMLElement[]): HTMLElement {
    const box = make("div", "group");
    box.append(...buttons);
    return box;
  }
  /** Une ligne « nom, −, valeur, + ». */
  function stepper(name: string, view: (state: ReadState) => string, change: (step: 1 | -1) => Result, canChange: (state: ReadState, step: 1 | -1) => boolean): HTMLElement {
    const row = make("li");
    const value = make("output");
    const say = () => `${name} : ${view(game.session().state)}`;
    const minus = button("−", "", () => describe(change(-1), say), `${name}, baisser`);
    const plus = button("+", "", () => describe(change(1), say), `${name}, monter`);
    row.append(make("span", "name", name), minus, value, plus);
    refreshers.push((state) => {
      setText(value, view(state));
      enable(minus, canChange(state, -1));
      enable(plus, canChange(state, 1));
    });
    return row;
  }
  const describe = (result: Result, say: () => string) => (result.ok ? say() : refusals[result.reason]);
  /** Enchaîne des commandes, et s'arrête au premier refus. */
  function all<T>(items: readonly T[], run: (item: T) => Result): Result {
    for (const item of items) {
      const result = run(item);
      if (!result.ok) return result;
    }
    return OK;
  }

  function moneyAndTime(): HTMLElement[] {
    const cash = make("strong");
    refreshers.push(({ finance }) => setText(cash, formatEuros(finance.cashCents)));
    const cashTitle = make("h3", "", "Argent : ");
    cashTitle.append(cash);
    const setCash = (cents: number) => admin({ type: "setCash", cents });
    const add = (euros: number, text: string) => button(text, `${text} ajoutés.`, () => setCash(game.session().state.finance.cashCents + euros * 100));
    const form = make("form");
    const input = make("input");
    Object.assign(input, { placeholder: "Montant exact, en euros", autocomplete: "off", inputMode: "decimal" });
    input.setAttribute("aria-label", "Montant exact, en euros");
    form.append(input, make("button", "", "Fixer"));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      perform("Montant changé.", () => setCash(parseMoney(input.value) ?? NaN));
    });

    const day = make("h3");
    refreshers.push(({ clock }) => setText(day, `Temps : jour ${clock.day}`));
    /** Les journées sont vraiment jouées, une par image affichée : un grand parc demande un quart de seconde par jour. */
    let busy = false;
    const days = (count: number) => () => {
      if (busy) return "Des journées se jouent déjà.";
      const session = game.session();
      let done = 0;
      const next = () => {
        busy = false;
        if (game.session() !== session) return;
        const result = session.state.clock.phase === "open" ? OK : play({ type: "startDay" });
        if (!result.ok) return perform("", () => result);
        admin({ type: "finishDay" });
        done += 1;
        busy = done < count;
        perform(busy ? `${done} jours joués sur ${count}…` : `${count > 1 ? `${count} jours joués` : "1 jour joué"}.`, () => OK);
        if (busy) setTimeout(next);
      };
      busy = true;
      setTimeout(next);
      return "C'est parti…";
    };
    const away = (hours: number) => button(`${hours} h`, "", () => {
      game.session().passTime(hours * HOUR);
      const report = game.session().comeBack(hours * HOUR);
      return report ? describeEvent({ type: "cameBack", report: { ...report } }) : "Cette absence n'a rien rapporté.";
    }, `Absence de ${hours} h`);

    return [
      cashTitle,
      group(add(1_000, "+1 000 €"), add(100_000, "+100 000 €"), add(10_000_000, "+10 M€"), button("Vider", "Caisse vidée.", () => setCash(0))),
      form,
      day,
      group(button("Finir la journée", "Journée finie.", () => admin({ type: "finishDay" })), button("+1 jour", "", days(1)), button("+7 jours", "", days(7)), button("+30 jours", "", days(30))),
      make("h3", "", "Simuler une absence, jeu fermé"),
      group(away(1), away(5), away(8), away(24)),
      make("h3", "", "Partie : gardez une copie avant vos essais"),
      group(
        button("Garder une copie", "", () => {
          try {
            localStorage.setItem(COPY_KEY, game.session().save());
            return `Copie gardée, jour ${game.session().state.clock.day}. Elle remplace la précédente.`;
          } catch {
            return "Le navigateur refuse de garder la copie.";
          }
        }),
        button("Revenir à la copie", "", () => {
          try {
            const text = localStorage.getItem(COPY_KEY);
            if (text === null) return "Aucune copie gardée.";
            game.replaceGame(GameSession.load(text), "Partie d'avant les essais retrouvée.");
            return `Copie reprise, jour ${game.session().state.clock.day}.`;
          } catch (error) {
            return error instanceof SaveError ? saveProblems[error.problem] : "Le navigateur refuse de lire la copie.";
          }
        }),
      ),
    ];
  }

  function buildings(): HTMLElement[] {
    const levelOf = (state: ReadState, model: ModelId) => state.buildings.find((item) => item.model === model)?.level ?? null;
    const everything = (level: number | null) => () => all(MODELS, (model) => admin({ type: "setLevel", model, level }));
    const list = make("ul", "places");
    for (const model of MODELS) {
      const row = stepper(
        models[model],
        (state) => {
          const level = levelOf(state, model);
          return level === null ? "absent" : `niv. ${level}`;
        },
        (step) => {
          const level = levelOf(game.session().state, model);
          const next = level === null ? MIN_LEVEL : level + step;
          return admin({ type: "setLevel", model, level: next < MIN_LEVEL ? null : next });
        },
        (state, step) => {
          const level = levelOf(state, model);
          return step === 1 ? level === null || level < maxLevelOf(model) : level !== null;
        },
      );
      const trouble = (type: "breakDown" | "soil", text: string, done: string) =>
        button(text, `${models[model]} : ${done}.`, () => admin({ type, building: game.session().state.buildings.find((item) => item.model === model)?.id ?? 0 }), `${text} : ${models[model]}`);
      const see = make("button", "", "Voir");
      see.setAttribute("aria-label", `Voir : ${models[model]}`);
      see.addEventListener("click", () => game.look(model));
      const breakdown = trouble("breakDown", "Panne", "en panne");
      const dirt = trouble("soil", "Salir", "trop sale");
      refreshers.push((state) => {
        const owned = levelOf(state, model) !== null;
        enable(breakdown, owned && ATTRACTIONS.includes(model as (typeof ATTRACTIONS)[number]));
        enable(dirt, owned);
      });
      row.append(breakdown, dirt, see);
      list.append(row);
    }
    return [
      make("h3", "", "Tout le parc, gratuitement"),
      group(...[0, 5, 10, 14, 20].map((level) => button(`Niv. ${level}`, `Tout est au niveau ${level}.`, everything(level), `Tout au niveau ${level}`)), button("Tout retirer", "Le parc est vide.", everything(null))),
      group(button("Tout réparer et nettoyer", "Tout est propre et en marche.", () => admin({ type: "restore" }))),
      make("h3", "", "Un par un"),
      list,
    ];
  }

  function team(): HTMLElement[] {
    const staff = make("ul");
    for (const job of JOBS) {
      staff.append(
        stepper(
          jobs[job].many,
          (state) => String(state.staff[job]),
          (step) => play({ type: step === 1 ? "hire" : "fire", job }),
          (state, step) => (step === 1 ? state.staff[job] < MAX_PER_JOB : state.staff[job] > 0),
        ),
      );
    }
    const training = make("p", "line");
    refreshers.push((state) => setText(training, describeTraining(state)));
    const stats = make("ul");
    for (const stat of STATS) {
      stats.append(
        stepper(
          statNames[stat],
          (state) => `${viewStat(state, stat).level}`,
          (step) => admin({ type: "setStat", stat, level: Math.min(MAX_STAT_LEVEL, Math.max(0, statLevelOf(game.session().state, stat) + step)) }),
          (state, step) => (step === 1 ? state.training.points[stat] < MAX_STAT_POINTS : state.training.points[stat] > 0),
        ),
      );
    }
    const every = (level: number) => () => all(STATS, (stat) => admin({ type: "setStat", stat, level }));
    return [
      make("h3", "", "Formations"),
      training,
      group(
        button("Finir la formation", "Formation finie, chefs reposés.", () => admin({ type: "skipTraining" })),
        button("Jouer le geste", "Un chef est revenu : son geste est ouvert.", () => {
          const { training } = game.session().state;
          const stat = STATS.find((item) => training.points[item] < MAX_STAT_POINTS) ?? STATS[0]!;
          const result = admin({ type: "offerGesture", stat });
          if (result.ok) game.playGesture();
          return result;
        }),
      ),
      group(button("Lancer une formation", "Choisissez une stat, puis une durée.", () => (game.openTraining(), OK))),
      make("h3", "", "Niveaux des stats"),
      group(button("Tout au max", "Toutes les stats sont au maximum.", every(MAX_STAT_LEVEL)), button("Tout à 0", "Toutes les stats sont à zéro.", every(0))),
      stats,
      make("h3", "", "Équipes : sans employé, une stat n'agit pas"),
      staff,
    ];
  }

  function events(): HTMLElement[] {
    const weather = WEATHERS.map((kind) => {
      const element = button(weathers[kind], `Météo : ${weathers[kind]}.`, () => admin({ type: "setWeather", kind }));
      refreshers.push((state) => press(element, currentWeatherOf(state) === kind));
      return element;
    });
    const launch = ANIMATIONS.map((kind) =>
      button(animations[kind], `${animations[kind]} : c'est parti.`, () => {
        admin({ type: "chargeAnimations" });
        return play({ type: "launchAnimation", kind });
      }),
    );
    return [
      make("h3", "", "Météo"),
      group(...weather),
      make("h3", "", "Lancer une animation, jauge pleine ou non"),
      group(...launch, button("Remplir la jauge", "Jauge pleine.", () => admin({ type: "chargeAnimations" }))),
      make("h3", "", "Actions du joueur"),
      group(
        button("Pourboire", "Un billet attend dans une allée.", () => admin({ type: "offerTip" })),
        button("Pourboire doré", "Une liasse dorée attend dans une allée.", () => admin({ type: "offerTip", golden: true })),
        button("Coup de main prêt", "Le prochain coup de main est prêt.", () => admin({ type: "readyHelp" })),
        button("File d'accueil pleine", "La file de l'entrée est pleine.", () => admin({ type: "fillGreeting", family: false })),
        button("Famille au prochain clic", "Le prochain accueil est une famille.", () => admin({ type: "fillGreeting", family: true })),
      ),
      make("h3", "", "Succès et objectifs"),
      group(
        button("Tous les succès", "Tous les succès sont débloqués.", () => admin({ type: "setAchievements", all: true })),
        button("Effacer les succès", "Succès effacés. Ceux déjà mérités reviennent.", () => admin({ type: "setAchievements", all: false })),
        button("Tous les objectifs", "Tous les objectifs sont atteints, sans paiement.", () => admin({ type: "setGoals", all: true })),
        button("Effacer les objectifs", "Objectifs effacés. Ceux déjà mérités sont repayés.", () => admin({ type: "setGoals", all: false })),
      ),
    ];
  }

  function buffs(): HTMLElement[] {
    const modes = [
      { mode: null, name: "Normal", done: "normal, il se gagne avec sa série" },
      { mode: "on", name: "Illimité", done: "toujours actif, à sa force maximum" },
      { mode: "off", name: "Désactivé", done: "désactivé" },
    ] as const;
    const everyone = modes.map(({ mode, name, done }) => {
      const element = button(name, `Tous les buffs : ${done}.`, () => all(BUFF_KEYS, (buff) => admin({ type: "forceBuff", buff, mode })), `Tous les buffs : ${name}`);
      refreshers.push((state) => press(element, BUFF_KEYS.every((buff) => (state.buffs.forced?.[buff] ?? null) === mode)));
      return element;
    });
    const list = make("ul", "buffs");
    for (const buff of BUFF_KEYS) {
      const row = make("li");
      const gain = make("span", "gain");
      refreshers.push((state) => {
        const view = viewBuff(state, buff);
        setText(gain, view.active ? view.gain : "pas actif");
        gain.classList.toggle("active", view.active);
      });
      row.append(
        buffPicture(buff),
        make("span", "name", buffNames[buff]),
        gain,
        ...modes.map(({ mode, name, done }) => {
          const element = button(name, `${buffNames[buff]} : ${done}.`, () => admin({ type: "forceBuff", buff, mode }), `${buffNames[buff]} : ${name}`);
          refreshers.push((state) => press(element, (state.buffs.forced?.[buff] ?? null) === mode));
          return element;
        }),
      );
      list.append(row);
    }
    return [
      make("h3", "", "Tous les buffs à la fois"),
      group(...everyone),
      make("h3", "", "Un par un"),
      list,
      make("h3", "", "Séries de jours, pour les buffs en normal"),
      group(
        button("+1 jour", "1 jour ajouté à toutes les séries.", () => admin({ type: "addBuffDays", days: 1 }), "Buffs, 1 jour de plus"),
        button("+5 jours", "5 jours ajoutés à toutes les séries.", () => admin({ type: "addBuffDays", days: 5 }), "Buffs, 5 jours de plus"),
        button("Remettre à zéro", "Toutes les séries repartent de zéro.", () => admin({ type: "resetBuffs" }), "Remettre les séries à zéro"),
      ),
    ];
  }

  function seasons(): HTMLElement[] {
    const current = make("p", "line");
    const progress = make("p", "line");
    refreshers.push((state) => {
      const view = viewSeason(state);
      setText(current, view.current);
      setText(progress, view.progress);
    });
    const record = (euros: number) => button(`${euros} €`, `Meilleur prix d'entrée de la saison : ${euros} €.`, () => admin({ type: "setSeasonBest", cents: euros * 100 }), `Record de la saison à ${euros} €`);
    return [
      make("h3", "", "Saison en cours"),
      current,
      progress,
      make("h3", "", "Meilleur prix d'entrée de la saison"),
      group(...[2, 3, 4, 6, 10].map(record)),
      make("h3", "", "Nouvelle saison tout de suite, au record ou au minimum"),
      group(
        ...THEMES.map((theme) =>
          button(themeNames[theme], `Nouvelle saison : ${themeNames[theme]}.`, () => {
            const { state } = game.session();
            admin({ type: "setSeasonBest", cents: Math.max(seasonBestOf(state), seasonTargetOf(state)) });
            return play({ type: "startSeason", theme });
          }, `Nouvelle saison : ${themeNames[theme]}`),
        ),
      ),
      group(button("Revenir à la saison 1", "Saison 1, sans bonus ni thème. Le parc reste.", () => admin({ type: "resetSeasons" }))),
    ];
  }

  function pearls(): HTMLElement[] {
    const oyster = make("p", "line");
    refreshers.push((state) => {
      const view = viewOyster(state);
      setText(oyster, `${view.name}. ${view.state}.`);
    });
    const starsOf = (state: ReadState, model: ModelId) => state.pearls.stars[model] ?? 0;
    const purse = make("ul");
    purse.append(
      stepper(
        "Perles en réserve",
        (state) => String(state.pearls.held),
        (step) => admin({ type: "setPearls", count: game.session().state.pearls.held + step }),
        (state, step) => step === 1 || state.pearls.held > 0,
      ),
    );
    const list = make("ul");
    for (const model of MODELS) {
      list.append(
        stepper(
          models[model],
          (state) => `${starsOf(state, model)} sur ${MAX_STARS}`,
          (step) => admin({ type: "setStars", model, stars: starsOf(game.session().state, model) + step }),
          (state, step) => (step === 1 ? starsOf(state, model) < MAX_STARS : starsOf(state, model) > 0),
        ),
      );
    }
    const every = (stars: number) => () => all(MODELS, (model) => admin({ type: "setStars", model, stars }));
    return [
      make("h3", "", "Huître"),
      oyster,
      group(...PEARL_KINDS.map((kind) => button(`${pearlNames[kind]} mûre`, `${pearlNames[kind]} mûre dans l'huître.`, () => admin({ type: "setOyster", kind, ripe: true })))),
      group(button("Perle cueillable trop tôt", "3 h avant d'être mûre : la cueillir est risqué.", () => admin({ type: "setOyster", kind: game.session().state.pearls.kind, ripe: false }))),
      make("h3", "", "Perles"),
      purse,
      group(button("+20 perles", "20 perles ajoutées.", () => admin({ type: "setPearls", count: game.session().state.pearls.held + 20 }))),
      make("h3", "", "Étoiles"),
      group(button("Toutes au maximum", "Toutes les installations ont 5 étoiles.", every(MAX_STARS)), button("Aucune étoile", "Plus aucune étoile.", every(0))),
      list,
    ];
  }

  function rules(): HTMLElement[] {
    const switches = VARIABLES.map((variable) => {
      const { name, whenOff } = variables[variable];
      const element = button(name, "", () => {
        const on = !game.session().state.variables[variable];
        return describe(admin({ type: "setVariable", variable, on }), () => (on ? `${name} : activé.` : `${name} : coupé. ${whenOff}`));
      });
      refreshers.push((state) => press(element, state.variables[variable]));
      return element;
    });
    return [
      make("h3", "", "Règles du jeu : bleu = active"),
      group(...switches),
      group(button("Tout activer", "Toutes les règles sont actives.", () => all(VARIABLES, (variable) => admin({ type: "setVariable", variable, on: true })))),
    ];
  }

  let focusConsole = () => {};
  function commands(): HTMLElement[] {
    const log = make("pre", "", "Tapez « aide » pour voir toutes les commandes.");
    log.setAttribute("role", "log");
    log.tabIndex = 0;
    const form = make("form");
    const input = make("input");
    Object.assign(input, { placeholder: "argent +5000", autocomplete: "off", autocapitalize: "off", spellcheck: false });
    input.setAttribute("aria-label", "Commande");
    form.append(input, make("button", "main", "OK"));
    focusConsole = () => input.focus();

    let attached: { session: GameSession; console: TestConsole } | null = null;
    const past: string[] = [];
    let at = 0;
    function run(line: string): void {
      const name = line.trim().split(/\s+/)[0]!.toLowerCase();
      if (!name) return;
      const session = game.session();
      if (attached?.session !== session) attached = { session, console: TestConsole.attach(session) };
      let answer = REFUSED.includes(name) ? "Utilisez les boutons du jeu pour ça." : attached.console.run(line);
      if (name === "aide") answer = answer.split("\n").filter((text) => !REFUSED.includes(text.trim().split(/\s+/)[0]!)).join("\n");
      game.store();
      log.textContent = [...log.textContent!.split("\n"), `> ${line}`, ...answer.split("\n")].slice(-MAX_LINES).join("\n");
      log.scrollTop = log.scrollHeight;
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (input.value.trim()) past.push(input.value);
      at = past.length;
      run(input.value);
      input.value = "";
    });
    input.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      if (step === 0) return;
      event.preventDefault();
      at = Math.min(past.length, Math.max(0, at + step));
      input.value = past[at] ?? "";
    });
    return [log, form];
  }

  const box = make("section", "window");
  box.id = "admin";
  box.hidden = true;
  box.setAttribute("aria-label", "Panneau admin");
  const title = make("h2");
  const close = make("button", "", "×");
  close.setAttribute("aria-label", "Fermer");
  title.append(make("span", "", "Panneau admin"), close);
  const tabs = make("div", "tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Panneau admin");
  const pages = make("div", "pages");
  const shown = Object.entries({ "Argent, temps": moneyAndTime, Bâtiments: buildings, Formations: team, Événements: events, Buffs: buffs, Perles: pearls, Saisons: seasons, Règles: rules, Console: commands }).map(([name, fill], i) => {
    const tab = make("button", "", name);
    const page = make("div", "page");
    Object.assign(tab, { id: `admin-tab-${i}` }).setAttribute("role", "tab");
    Object.assign(page, { id: `admin-page-${i}` }).setAttribute("role", "tabpanel");
    tab.setAttribute("aria-controls", page.id);
    page.setAttribute("aria-labelledby", tab.id);
    page.append(...fill());
    tab.addEventListener("click", () => showTab(i));
    tab.addEventListener("keydown", ({ key }) => {
      const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
      if (step === 0) return;
      const next = (i + step + shown.length) % shown.length;
      showTab(next);
      shown[next]!.tab.focus();
    });
    return { tab, page };
  });
  tabs.append(...shown.map(({ tab }) => tab));
  pages.append(...shown.map(({ page }) => page));
  box.append(title, tabs, pages, status);
  document.body.append(box);

  function showTab(index: number): void {
    shown.forEach(({ tab, page }, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      page.hidden = i !== index;
    });
    pages.scrollTop = 0;
    say("");
  }
  showTab(0);

  function refresh(): void {
    const { state } = game.session();
    for (const update of refreshers) update(state);
  }
  setInterval(() => {
    if (!box.hidden) refresh();
  }, REFRESH_MS);

  const show = (on: boolean) => {
    box.hidden = !on;
    press(open, on);
    if (!on) return;
    game.closeMenu();
    refresh();
    if (!shown.at(-1)!.page.hidden) focusConsole();
  };
  close.addEventListener("click", () => show(false));
  // La touche ² d'un clavier français, à gauche du 1. F2 pour les autres.
  addEventListener("keydown", (event) => {
    // Échap ferme d'abord la fenêtre ouverte par-dessus.
    if (event.key === "Escape" && !box.hidden && !document.querySelector("dialog[open]")) return show(false);
    if (event.code !== "Backquote" && event.key !== "F2") return;
    event.preventDefault();
    show(box.hidden !== false);
  });
  const open = make("button", "", "Admin");
  open.id = "admin-open";
  open.addEventListener("click", () => show(box.hidden !== false));
  document.getElementById("side")!.prepend(open);
  press(open, false);
}
