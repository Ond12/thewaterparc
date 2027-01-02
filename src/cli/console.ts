import {
  ATTRACTIONS,
  isAttraction,
  MIN_LEVEL,
  NEEDS,
  priceOf,
  resaleValueOf,
  SERVICES,
  capacityOf,
  upgradePriceOf,
  pointsOf,
  TRAITS,
  type ModelId,
} from "../core/catalog.ts";
import { currentWageOf, wagesOf } from "../core/costs.ts";
import { debuffsOf } from "../core/debuffs.ts";
import { latestReportOf } from "../core/places.ts";
import { busyPercentOf, staffAdviceOf } from "../core/staffing.ts";
import { JOBS, type Job } from "../core/staff.ts";
import { ANIMATIONS, CHARGE_TICKS, type AnimationId } from "../core/animations.ts";
import { MAX_WAITING } from "../core/greeting.ts";
import { goalOf, pendingGoalsOf } from "../core/goals.ts";
import { nextPurchaseOf } from "../core/next.ts";
import type { Result } from "../core/commands.ts";
import { isSeed } from "../core/lib/random.ts";
import { SaveError } from "../core/save.ts";
import type { PearlKind } from "../core/pearls.ts";
import { themedVisitorsOf, type ThemeId } from "../core/season.ts";
import { GameSession } from "../core/session.ts";
import { currentWeatherOf, WEATHERS, type WeatherId } from "../core/weather.ts";
import balance from "../catalog/balance.json" with { type: "json" };
import { SPEEDS, TICK_MS, TICKS_PER_DAY, VARIABLES, type Speed, type Variable } from "../core/state.ts";
import { overallRatingOf } from "../core/reputation.ts";
import { occupancyOf, summarizeVisitors } from "../core/stats.ts";
import { entryPriceOf, expectedVisitors, snackPriceOf } from "../core/systems/visitors.ts";
import { GESTURE_TRIES, TRAINING_KINDS, trainingOf, type StatId, type TrainingKind } from "../core/training.ts";
import {
  animations,
  describeAdvice,
  describeAnimation,
  describeCharge,
  describeCondition,
  describeDebuff,
  describeEffect,
  describeNextWeather,
  describeWeather,
  findWeather,
  weathers,
  traits,
  describeEvent,
  describeGoal,
  describeGoalProgress,
  describeNextPurchase,
  describeWork,
  findAnimation,
  findJob,
  findModel,
  findVariable,
  formatMoney,
  formatOverallRating,
  formatClock,
  formatSpeed,
  jobs,
  listAchievements,
  listBuffs,
  findStat,
  findTheme,
  listSeason,
  listPearls,
  findPearl,
  listTraining,
  models,
  needs,
  parseMoney,
  phases,
  placeRows,
  refusals,
  saveProblems,
  summarizeAchievements,
  summarizePlace,
  variables,
} from "../text/fr.ts";

export type Files = { read(name: string): string; write(name: string, text: string): void };

const HELP = `Commandes :
  etat              afficher le parc
  jour              ouvrir le parc (ou passer au jour suivant)
  avancer <min>     laisser passer des minutes dans le parc
  fin               jouer le reste de la journée
  vitesse <0|1/8|1|2|4|8> changer la vitesse (0 = pause)
  catalogue         voir ce qui s'achète
  parc              voir ce que vous possédez
  acheter <nom>     acheter un élément, par exemple : acheter toboggan droit
  details <n°>      visites, attente et files d'un élément
  ameliorer <n°>    passer un élément au niveau suivant
  vendre <n°>       vendre un élément
  personnel         voir l'équipe et ses salaires
  embaucher <métier> par exemple : embaucher technicien
  renvoyer <métier> renvoyer un employé
  animations        voir les animations et leur jauge
  animer <nom>      lancer une animation, par exemple : animer publicité
  attraper          prendre le pourboire laissé par un visiteur
  accueillir [n]    faire entrer des personnes de la file de l'entrée
  aider <n°>        nettoyer ou réparer un élément soi-même
  meteo [temps]     voir la météo et la prévision, ou la changer (test) : meteo pluie
  recharger         remplir la jauge des animations (test)
  pourboire [doré]  faire apparaître un pourboire (test)
  panne <n°>        mettre une attraction en panne (test)
  salir <n°>        rendre un élément trop sale (test)
  objectifs         voir les objectifs à atteindre et leur récompense
  succes            voir les succès et leurs paliers
  buffs [jours]     voir les buffs, ou ajouter des jours à leurs séries (test)
  saison [thème]    voir la saison, ou fermer le parc et en ouvrir un autre : saison détente
  record <euros>    fixer le meilleur prix d'entrée de la saison (test)
  perles [n]        voir l'huître et les étoiles, ou fixer le nombre de perles (test)
  cueillir          cueillir la perle, au risque de la perdre si elle n'est pas mûre
  etoile <n°>       payer en perles une étoile de plus sur une attraction ou un service
  huitre <perle>    faire mûrir une perle simple, double ou dorée (test)
  formations        voir les chefs d'équipe et leurs stats
  former <stat> <${TRAINING_KINDS.map((kind) => trainingOf(kind).hours).join("|")}> envoyer un chef en formation, par exemple : former soin 5
  geste <0-${GESTURE_TRIES}>       jouer le geste d'adresse au retour, avec ce nombre d'essais réussis
  terminer          finir la formation en cours et reposer les chefs (test)
  absence <heures>  simuler une absence, jeu fermé (test)
  visiteurs         voir qui est dans le parc
  variables         voir les variables des visiteurs (test)
  activer <nom>     remettre une variable, par exemple : activer faim
  desactiver <nom>  couper une variable
  argent <euros>    fixer la trésorerie, ou en ajouter avec un + : argent +500 (test)
  sauver <nom>      enregistrer la partie dans un fichier
  charger <nom>     reprendre une partie
  nouveau [graine]  recommencer une partie
  aide              afficher cette liste
  quitter           fermer la console`;

const MAX_AWAY_HOURS = 8_760;

/** Console de test. Le temps n'avance que sur demande, pour des essais reproductibles. */
export class TestConsole {
  #session: GameSession;
  #log: string[] = [];
  readonly #files: Files;
  /** Entre deux commandes, une partie branchée continue sans rien noter ici. */
  #running = false;

  constructor(files: Files, seed = 1) {
    this.#files = files;
    this.#session = this.#listen(GameSession.create(seed));
  }

  /** Branche la console sur une partie déjà ouverte. Sans fichiers : l'affichage qui l'utilise a sa propre sauvegarde. */
  static attach(session: GameSession): TestConsole {
    const noFiles = () => {
      throw new Error("Pas de fichiers ici.");
    };
    const game = new TestConsole({ read: noFiles, write: noFiles });
    game.#session = game.#listen(session);
    return game;
  }

  run(line: string): string {
    const [name = "", ...rest] = line.trim().split(/\s+/);
    this.#running = true;
    const answer = this.#execute(name.toLowerCase(), rest.join(" "));
    this.#running = false;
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
          this.#session.dispatch({ type: "setSpeed", speed: (SPEEDS.find((speed) => String(speed) === arg || formatSpeed(speed) === `x${arg}`) ?? NaN) as Speed }),
        );
      case "catalogue":
        return [...ATTRACTIONS, ...SERVICES]
          .map((model) => `${models[model]} · ${this.#owns(model) ? "déjà acheté" : formatMoney(priceOf(model))} · ${this.#stats(model, MIN_LEVEL)}${this.#profile(model)}`)
          .join("\n");
      case "parc":
        return this.#park();
      case "acheter":
        return this.#report(this.#session.dispatch({ type: "build", model: findModel(arg) as ModelId }));
      case "ameliorer":
      case "améliorer":
        return this.#report(this.#session.dispatch({ type: "upgrade", building: Number(arg) }));
      case "vendre":
        return this.#report(this.#session.dispatch({ type: "sell", building: Number(arg) }));
      case "personnel":
        return this.#staff();
      case "embaucher":
      case "renvoyer": {
        const result = this.#session.dispatch({ type: name === "embaucher" ? "hire" : "fire", job: findJob(arg) as Job });
        return result.ok ? this.#staff() : refusals[result.reason];
      }
      case "animations":
        return this.#animations();
      case "animer": {
        const result = this.#session.dispatch({ type: "launchAnimation", kind: findAnimation(arg) as AnimationId });
        return result.ok ? this.#animations() : refusals[result.reason];
      }
      case "meteo":
      case "météo": {
        const result: Result = arg === "" ? { ok: true } : this.#session.admin({ type: "setWeather", kind: findWeather(arg) as WeatherId });
        return result.ok ? this.#weather() : refusals[result.reason];
      }
      case "attraper":
        return this.#report(this.#session.dispatch({ type: "catchTip" }));
      case "accueillir": {
        const count = arg === "" ? 1 : Number(arg);
        if (!Number.isInteger(count) || count < 1) return "Indiquez un nombre de personnes, par exemple : accueillir 10.";
        for (let i = 0; i < Math.min(count, MAX_WAITING); i++) {
          const result = this.#session.dispatch({ type: "greet" });
          if (!result.ok) return i === 0 ? refusals[result.reason] : this.#status();
        }
        return this.#status();
      }
      case "aider":
        return this.#report(this.#session.dispatch({ type: "help", building: Number(arg) }));
      case "recharger":
        return this.#report(this.#session.admin({ type: "chargeAnimations" }));
      case "pourboire":
        return this.#report(this.#session.admin({ type: "offerTip", golden: arg === "doré" }));
      case "panne":
        return this.#report(this.#session.admin({ type: "breakDown", building: Number(arg) }));
      case "salir":
        return this.#report(this.#session.admin({ type: "soil", building: Number(arg) }));
      case "objectifs":
        return this.#goals();
      case "succes":
      case "succès":
        return `${summarizeAchievements(this.#session.state)}\n${listAchievements(this.#session.state)}`;
      case "buffs":
        return arg === "" ? listBuffs(this.#session.state) : this.#report(this.#session.admin({ type: "addBuffDays", days: Number(arg) }));
      case "saison": {
        const result: Result = arg === "" ? { ok: true } : this.#session.dispatch({ type: "startSeason", theme: findTheme(arg) as ThemeId });
        return result.ok ? listSeason(this.#session.state) : refusals[result.reason];
      }
      case "record": {
        const result = this.#session.admin({ type: "setSeasonBest", cents: parseMoney(arg) ?? NaN });
        return result.ok ? listSeason(this.#session.state) : refusals[result.reason];
      }
      case "perles":
        return this.#pearls(arg === "" ? { ok: true } : this.#session.admin({ type: "setPearls", count: Number(arg) }));
      case "cueillir":
        return this.#pearls(this.#session.dispatch({ type: "pickPearl" }));
      case "etoile":
      case "étoile":
        return this.#pearls(this.#session.dispatch({ type: "addStar", building: Number(arg) }));
      case "huitre":
      case "huître":
        return this.#pearls(this.#session.admin({ type: "setOyster", kind: findPearl(arg) as PearlKind, ripe: true }));
      case "formations":
        return listTraining(this.#session.state);
      case "former": {
        const [, stat = "", hours = ""] = /^(.*?)\s*(\d*)$/.exec(arg)!;
        const kind = TRAINING_KINDS.find((item) => trainingOf(item).hours === Number(hours));
        return this.#train(this.#session.dispatch({ type: "startTraining", stat: findStat(stat) as StatId, kind: kind as TrainingKind }));
      }
      case "geste":
        return this.#train(this.#session.dispatch({ type: "finishGesture", hits: arg === "" ? NaN : Number(arg) }));
      case "terminer":
        return this.#train(this.#session.admin({ type: "skipTraining" }));
      case "absence": {
        const hours = Number(arg.replace(",", "."));
        if (arg === "" || !(hours >= 0 && hours <= MAX_AWAY_HOURS)) return `Indiquez une durée de 0 à ${MAX_AWAY_HOURS} heures.`;
        this.#session.passTime(hours * 3_600_000);
        return this.#session.comeBack(hours * 3_600_000) ? this.#status() : "Cette absence n'a rien rapporté.";
      }
      case "visiteurs":
        return this.#visitors();
      case "variables":
        return this.#variables();
      case "activer":
      case "desactiver":
      case "désactiver": {
        const variable = findVariable(arg) as Variable;
        const result = this.#session.admin({ type: "setVariable", variable, on: name === "activer" });
        return result.ok ? this.#variables() : refusals[result.reason];
      }
      case "details":
      case "détails": {
        const building = this.#session.state.buildings.find(({ id }) => id === Number(arg));
        if (!building) return refusals.unknownBuilding;
        const report = latestReportOf(this.#session.state, building);
        if (!report) return "Pas encore de chiffres : lancez une journée.";
        return [summarizePlace(report), ...placeRows.map(({ label, value }) => `${label} : ${value(report)}`)].join("\n");
      }
      case "argent": {
        const added = arg.startsWith("+");
        const cents = parseMoney(added ? arg.slice(1) : arg) ?? NaN;
        return this.#report(this.#session.admin({ type: "setCash", cents: cents + (added ? this.#session.state.finance.cashCents : 0) }));
      }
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
    session.on((event) => {
      if (this.#running) this.#log.push(describeEvent(event));
    });
    return session;
  }

  #report(result: Result): string {
    return result.ok ? this.#status() : refusals[result.reason];
  }

  #pearls(result: Result): string {
    return result.ok ? listPearls(this.#session.state) : refusals[result.reason];
  }

  #train(result: Result): string {
    return result.ok ? listTraining(this.#session.state) : refusals[result.reason];
  }

  #status(): string {
    const { clock, finance } = this.#session.state;
    const next = nextPurchaseOf(this.#session.state);
    const { name, delay } = next ? describeNextPurchase(next) : { name: "", delay: "" };
    const speed = clock.speed === 0 ? "pause" : `vitesse ${formatSpeed(clock.speed)}`;
    return [
      `Jour ${clock.day} · ${phases[clock.phase]} · ${formatClock(clock.tick)}, fermeture à ${formatClock(TICKS_PER_DAY)} · ${speed} · météo : ${weathers[currentWeatherOf(this.#session.state)]}`,
      `Trésorerie ${formatMoney(finance.cashCents)} · entrée ${formatMoney(entryPriceOf(this.#session.state))} · snack ${formatMoney(snackPriceOf(this.#session.state))}`,
      ...(next ? [`Prochain achat conseillé : ${name}, ${delay}`] : []),
    ].join("\n");
  }

  #weather(): string {
    const { state } = this.#session;
    const kind = currentWeatherOf(state);
    const list = WEATHERS.map((item) => `${weathers[item]} : ${describeWeather(item)}`);
    return [`Météo : ${weathers[kind]}${state.variables.weather ? `, puis ${describeNextWeather(state.weather)}` : ""}`, ...list].join("\n");
  }

  #owns(model: ModelId): boolean {
    return this.#session.state.buildings.some((building) => building.model === model);
  }

  #profile(model: ModelId): string {
    const points = pointsOf(model);
    return points ? ` · ${TRAITS.map((trait) => `${traits[trait]} ${points[trait]}`).join(", ")} · ${describeEffect(model)}` : "";
  }

  #stats(model: ModelId, level: number): string {
    const attracted = isAttraction(model) ? ` · attire ${themedVisitorsOf(this.#session.state, model, level)} visiteurs` : "";
    return `${capacityOf(model, level)} places${attracted}`;
  }

  #park(): string {
    const { buildings } = this.#session.state;
    const occupancy = occupancyOf(this.#session.state);
    const debuffs = debuffsOf(this.#session.state);
    if (buildings.length === 0) return "Le parc est vide. Tapez « catalogue » pour voir ce qui s'achète.";
    return buildings
      .map((building) => {
        const { id, model, level } = building;
        const upgrade = upgradePriceOf(model, level);
        return [
          `n° ${id} ${models[model]}`,
          `niveau ${level}`,
          this.#stats(model, level),
          ...debuffs.get(id)!.map(describeDebuff),
          describeCondition(building, isAttraction(model)),
          `${occupancy.get(id)?.using ?? 0} dedans, ${occupancy.get(id)?.queue.length ?? 0} en file`,
          upgrade === null ? "niveau maximum" : `amélioration ${formatMoney(upgrade)}`,
          `revente ${formatMoney(resaleValueOf(model, level))}`,
        ].join(" · ");
      })
      .join("\n");
  }

  #staff(): string {
    const { state } = this.#session;
    const advice = staffAdviceOf(state);
    return [
      ...JOBS.map((job) =>
        [
          `${jobs[job].many} : ${state.staff[job]}`,
          `${formatMoney(currentWageOf(state, job))} par jour chacun`,
          describeWork(busyPercentOf(state, job)),
          ...advice.filter((item) => item.job === job).map(describeAdvice),
        ]
          .filter(Boolean)
          .join(" · "),
      ),
      `Salaires : ${formatMoney(wagesOf(state))} par jour`,
    ].join("\n");
  }

  #animations(): string {
    const { chargeTicks, running } = this.#session.state.animations;
    return [
      ...ANIMATIONS.map((id) => `${animations[id]} · ${describeAnimation(id)}`),
      `Animation ${describeCharge(CHARGE_TICKS - chargeTicks)}${running ? ` · en cours : ${animations[running.kind]}` : ""}`,
    ].join("\n");
  }

  #goals(): string {
    const { state } = this.#session;
    const pending = pendingGoalsOf(state);
    if (pending.length === 0) return "Tous les objectifs sont atteints.";
    return pending
      .map((id) => [describeGoal(id), describeGoalProgress(state, id), `+${formatMoney(goalOf(id).rewardCents)}`].filter(Boolean).join(" · "))
      .join("\n");
  }

  #variables(): string {
    const { variables: switches } = this.#session.state;
    return VARIABLES.map((key) => `${variables[key].name} : ${switches[key] ? "activé" : "désactivé"}`).join("\n");
  }

  #visitors(): string {
    const { state } = this.#session;
    const summary = summarizeVisitors(state);
    const lines = [
      `${state.today.arrivals} arrivés sur ${expectedVisitors(state)} attendus · ${state.today.departures} partis · note moyenne ${formatOverallRating(overallRatingOf(state))}`,
    ];
    if (summary) {
      lines.push(
        `${summary.present} présents : ${summary.walking} en marche, ${summary.queueing} en file, ${summary.using} en activité`,
        `Satisfaction ${Math.round(summary.satisfaction)} sur 100 · besoins : ${NEEDS.map((need) => `${needs[need].toLowerCase()} ${Math.round(summary.needs[need])}`).join(", ")}`,
      );
    }
    return lines.join("\n");
  }

  #advance(arg: string): string {
    const minutes = Number(arg.replace(",", "."));
    const day = TICKS_PER_DAY / balance.ticksPerMinute;
    if (arg === "" || !(minutes >= 0 && minutes <= day)) return `Indiquez une durée de 0 à ${day} minutes.`;
    if (this.#session.state.clock.phase !== "open") return refusals.notOpen;
    this.#session.advance(minutes * balance.ticksPerMinute * TICK_MS);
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
