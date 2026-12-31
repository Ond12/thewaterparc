import thresholds from "../catalog/analysis.json" with { type: "json" };
import animationSettings from "../catalog/animations.json" with { type: "json" };
import achievementSettings from "../catalog/achievements.json" with { type: "json" };
import buffSettings from "../catalog/buffs.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import maintenance from "../catalog/maintenance.json" with { type: "json" };
import staffing from "../catalog/staff.json" with { type: "json" };
import greetingSettings from "../catalog/greeting.json" with { type: "json" };
import tipSettings from "../catalog/tips.json" with { type: "json" };
import settings from "../catalog/visitors.json" with { type: "json" };
import attractions from "../catalog/attractions.json" with { type: "json" };
import { ATTRACTIONS, MIN_LEVEL, NEEDS, pointsOf, prestigeOf, priceGrowth, TRAITS, priceOf, reliefOf, satisfactionFactorOf, SERVICES, upgradePercentOf, upgradePriceOf, statsOf, TOP_LEVEL, useTicksOf, visitorsOf, type ModelId } from "../core/catalog.ts";
import { ANIMATIONS, animationOf, runningAnimationOf } from "../core/animations.ts";
import { forecastOf } from "../core/forecast.ts";
import { BUFFS, buffOf, MODEL_PARK } from "../core/buffs.ts";
import { incomeBonusOf } from "../core/income.ts";
import { TIER_COUNT, tiersReachedOf } from "../core/achievements.ts";
import { GOALS, goalOf } from "../core/goals.ts";
import { reputationFactorOf } from "../core/reputation.ts";
import { TICK_MS, type DeepReadonly, type GameState } from "../core/state.ts";
import { buildingCostsOf, currentWageOf, wagesOf } from "../core/costs.ts";
import { JOBS } from "../core/staff.ts";
import { GESTURE_TRIES, jobOf, MAX_STAT_LEVEL, pointsForLevel, STATS, statLevelOf, TRAINING_KINDS, trainingOf } from "../core/training.ts";
import { cappedCostsOf } from "../core/systems/finance.ts";
import { breakdownRiskOf } from "../core/systems/maintenance.ts";
import { tipValueOf } from "../core/tips.ts";
import weatherSettings from "../catalog/weather.json" with { type: "json" };
import { currentWeatherOf, frequencyOf, weatherOf, WEATHERS } from "../core/weather.ts";
import { attendanceOf, snackPriceOf } from "../core/systems/visitors.ts";
import { animations, buffNames, describeBuffFault, describeBuffRule, describeStrength, describeEffect, describeGoal, formatClock, formatEuros, formatFactor, formatMoneyShort as formatMoney, formatWait, jobs, models, needs, chiefs, describeStat, statNames, trainingNames, placeStatuses, traits, weathers } from "../text/fr.ts";

type Row = [label: string, ...values: string[]];

const number = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
const perMinute = (perTick: number) => `${number(perTick * balance.ticksPerMinute)} par min`;
const range = ([low = 0, high = 0]: number[], format: (value: number) => string) => `${format(low)} à ${format(high)}`;

function table(title: string, head: string[], rows: Row[], note?: string): HTMLElement {
  const section = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = title;
  const scroll = document.createElement("div");
  scroll.className = "scroll";
  const grid = document.createElement("table");
  const fill = (row: HTMLTableRowElement, tag: "th" | "td", texts: string[]) => {
    for (const text of texts) {
      const cell = document.createElement(tag);
      cell.textContent = text;
      row.append(cell);
    }
  };
  if (head.length > 0) fill(grid.createTHead().insertRow(), "th", head);
  const body = grid.createTBody();
  for (const row of rows) fill(body.insertRow(), "td", row);
  scroll.append(grid);
  section.append(heading, scroll);
  if (note) {
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = note;
    section.append(hint);
  }
  return section;
}

function liveCalculation(state: DeepReadonly<GameState>): HTMLElement {
  const { attracted, base, prestige, entryPriceCents, rating, reputationFactor, animationFactor, weatherFactor, buffFactor, trainingFactor, expected } = attendanceOf(state);
  const bonus = incomeBonusOf(state);
  const income = Math.round(expected * entryPriceCents * (1 + bonus / 100));
  const factor = (1 + bonus / 100).toLocaleString("fr-FR", { maximumFractionDigits: 3 });
  const fullCosts = buildingCostsOf(state) + wagesOf(state);
  const costs = cappedCostsOf(fullCosts, income);
  const { neutralRating, perStar, days } = settings.reputation;
  const ratingDetail = !state.variables.reputation
    ? "effet de la note coupé"
    : rating === null
      ? "pas encore de note"
      : `1 + (${number(rating)} − ${number(neutralRating)}) × ${number(perStar)}, note des ${days} derniers jours`;
  return table(
    "Calcul de votre parc",
    ["Étape", "Calcul", "Résultat"],
    [
      ["Visiteurs attirés", attracted.map(({ model, visitors, guarded }) => `${models[model]} ${number(visitors)}${guarded ? "" : " (sans surveillance)"}`).join(" + ") || "aucune attraction", number(base)],
      ["Effet de la note", ratingDetail, `× ${number(reputationFactor)}`],
      ["Effet de l'animation", runningAnimationOf(state) ? animations[state.animations.running!.kind] : "aucune en cours", `× ${number(animationFactor)}`],
      ["Effet de la météo", weathers[currentWeatherOf(state)], `× ${number(weatherFactor)}`],
      ["Effet des buffs", "sur les visiteurs", `× ${number(buffFactor)}`],
      ["Effet de la vigilance", "formation des maîtres-nageurs, attractions surveillées", `× ${number(trainingFactor)}`],
      ["Visiteurs attendus", `${number(base)} × ${number(reputationFactor)} × ${number(animationFactor)} × ${number(weatherFactor)} × ${number(buffFactor)} × ${number(trainingFactor)}`, number(expected)],
      ["Prix d'entrée", `${formatMoney(balance.entryPriceCents)} × prestige ${formatFactor(prestige)}`, formatMoney(entryPriceCents)],
      ["Bonus de recettes", `succès : ${number(achievementSettings.bonusPercent)} % × ${tiersReachedOf(state)} paliers, plus les buffs et les saisons passées`, `× ${factor}`],
      ["Entrées prévues", `${number(expected)} × ${formatMoney(entryPriceCents)} × ${factor}`, formatMoney(income)],
      ["Coûts du jour", `installations ${formatMoney(buildingCostsOf(state))} + salaires ${formatMoney(wagesOf(state))}`, `− ${formatMoney(fullCosts)}`],
      ["Coûts payés", `au plus ${balance.maxCostPercent} % des recettes`, `− ${formatMoney(costs)}`],
      ["Gain prévu", "par jour, sans compter le snack", formatMoney(income - costs)],
    ],
    "Le nombre réel de visiteurs varie un peu, car chaque arrivée est tirée au hasard.",
  );
}

function catalogTable(): HTMLElement {
  const describeRelief = (model: ModelId) =>
    NEEDS.flatMap((need) => {
      const value = reliefOf(model)[need];
      return value === undefined ? [] : [`${needs[need]} −${value}`];
    }).join(", ") + (satisfactionFactorOf(model) === 1 ? "" : `, satisfaction × ${number(satisfactionFactorOf(model))}`) || "–";
  const section = table(
    `Attractions et services à l'achat, niveau ${MIN_LEVEL}`,
    ["Élément", "Prix", "Coût par jour", "Places", "Durée", "Effet sur les besoins"],
    [...ATTRACTIONS, ...SERVICES].map((model) => [
      models[model],
      formatMoney(priceOf(model)),
      formatMoney(statsOf(model, MIN_LEVEL).dailyCostCents),
      String(statsOf(model, MIN_LEVEL).capacity),
      formatWait(useTicksOf(model)),
      describeRelief(model),
    ]),
  );
  section.className = "double";
  return section;
}

function pointsTable(): HTMLElement {
  const { visitorsPerCrowd, visitsPerHourPerSeats, baseFun, funPerJoy, baseSatisfaction, satisfactionPerJoy, averageForce } = balance.points;
  const section = table(
    "Points des attractions",
    ["Attraction", "Force", ...TRAITS.map((trait) => traits[trait]), "Prestige", "Effet unique"],
    ATTRACTIONS.map((model) => {
      const { force, prestigeShare } = attractions[model as keyof typeof attractions];
      return [models[model], number(force), ...TRAITS.map((trait) => String(pointsOf(model)![trait])), String(prestigeShare), describeEffect(model)];
    }),
    `Chaque attraction répartit 9 points. Au niveau 1, un point d'Affluence attire ${number(visitorsPerCrowd)} × la force en visiteurs par jour, et un point de Places laisse passer ${number(visitsPerHourPerSeats)} × la force en visiteurs par heure. Plaisir ajusté = points × force ÷ ${averageForce} : une visite baisse l'amusement de ${baseFun} + ${funPerJoy} × ce plaisir, et la satisfaction gagnée est multipliée par ${number(baseSatisfaction)} + ${number(satisfactionPerJoy)} × ce plaisir. Bassin sportif : +${attractions.sportsPool.effect.hunger} de faim par visite. Toboggan multipiste : ${attractions.racingSlide.effect.racePercent} % de temps en moins par personne en file, 50 % au plus. Rivière lente : ${attractions.lazyRiver.effect.crowdedChoicePercent / 100} fois plus de chances d'être choisie quand une autre attraction a une file.`,
  );
  section.className = "double";
  return section;
}

function buffTable(): HTMLElement {
  const { activeBuffs, effect, strength } = MODEL_PARK;
  const section = table(
    "Buffs d'un parc bien tenu",
    ["Buff", "Série à tenir", "Effet au départ", "Par jour", "Maximum", "Perdu si"],
    [
      ...BUFFS.map((id): Row => {
        const buff = buffOf(id);
        return [buffNames[id], describeBuffRule(id), describeStrength(buff.effect, buff.start), number(buff.perDay), number(buff.max), describeBuffFault(id)];
      }),
      [buffNames.modelPark, `${activeBuffs} buffs actifs ensemble`, describeStrength(effect, strength), "–", number(strength), `moins de ${activeBuffs} buffs actifs`],
    ],
    `Une série perdue repart de zéro. Une panne, un lieu sale ou un renvoi coupe le buff aussitôt ; les autres séries se jugent le soir. Une journée sans visiteur ne compte pas. Un visiteur est affamé quand sa faim atteint ${settings.urgentNeed} : la série accepte ${buffSettings.maxHungryPercent} % de départs affamés.`,
  );
  section.className = "double";
  return section;
}

/** Le tableau des visiteurs va un peu plus loin que les premiers niveaux, pour montrer la suite. */
const SHOWN_LEVELS = [0, 1, 2, 3, 5, 10];
const SERVICE_LEVELS = [1, 2, 3, 5, 10, 20];

/** Tout ce que le moteur utilise pour ses calculs, lu directement dans les fichiers du catalogue. */
export function parameterSections(state: DeepReadonly<GameState>): HTMLElement[] {
  return [
    liveCalculation(state),
    catalogTable(),
    pointsTable(),
    table(
      "Améliorations et vente",
      ["Niveau", "Prix", "Places", "Coût par jour", "Visiteurs"],
      balance.levels.map(({ pricePercent, capacityPercent, dailyCostPercent, visitorsPercent }, i) => [
        i === MIN_LEVEL ? `${i} (achat)` : String(i),
        `${pricePercent} %`,
        `${capacityPercent} %`,
        `${dailyCostPercent} %`,
        `${visitorsPercent} %`,
      ]),
      `100 % = prix de référence de l'élément. Exception : l'achat coûte ${formatMoney(priceOf("changingRooms"))} pour les vestiaires et ${formatMoney(priceOf("smallPool"))} pour le petit bassin, pour un début plus facile. La vente rend ${balance.resalePercent} % de tout ce qui a été dépensé pour l'élément.`,
    ),
    table(
      `Après le niveau ${TOP_LEVEL}, sans limite`,
      ["Niveau", "Prix", "Coût par jour", "Places", "Visiteurs", "Prestige"],
      [TOP_LEVEL, TOP_LEVEL + 1, 5, 6, 10, 20, 30].map((level) => [
        String(level),
        `× ${formatFactor(priceGrowth(level))}`,
        `× ${formatFactor((balance.beyond.dailyCostPercent / 100) ** (level - TOP_LEVEL))}`,
        `${balance.levels[TOP_LEVEL]!.capacityPercent + balance.beyond.capacityPoints * (level - TOP_LEVEL)} %`,
        `${balance.levels[TOP_LEVEL]!.visitorsPercent + balance.beyond.visitorsPoints * (level - TOP_LEVEL)} %`,
        `+${number(prestigeOf("paddlingPool", level))} à +${number(prestigeOf("waterCoaster", level))}`,
      ]),
      `Prix et coût comparés au niveau ${TOP_LEVEL}. Prix : +${balance.beyond.pricePercent - 100} % par niveau, puis +${balance.beyond.steepPricePercent - 100} % à partir du niveau ${balance.beyond.steepFromLevel}. Coût : +${balance.beyond.dailyCostPercent - 100} % par niveau. Places : +${balance.beyond.capacityPoints} points par niveau. Visiteurs : +${balance.beyond.visitorsPoints} points par niveau. Un service n'attire personne et n'a pas de prestige. Prestige apporté : de la pataugeoire aux montagnes russes aquatiques, selon la colonne Prestige du tableau des points, sans l'effet unique. Le prestige du parc vaut 1 plus la somme de ces apports. Il multiplie le prix d'entrée et celui du snack.`,
    ),
    table(
      "Prix pour atteindre un niveau, services",
      ["Service", ...SERVICE_LEVELS.map((level) => `Niv. ${level}`), "Hausse"],
      SERVICES.map((model) => [
        models[model],
        ...SERVICE_LEVELS.map((level) => formatEuros(upgradePriceOf(model, level - 1)!)),
        upgradePercentOf(model) === null ? "tableaux" : `+${upgradePercentOf(model)! - 100} %`,
      ]),
      "Un service qui a sa propre hausse la suit à chaque niveau, à la place des colonnes Prix des deux tableaux des niveaux. Ses places et son coût par jour, eux, suivent ces tableaux.",
    ),
    table(
      "Visiteurs attirés par jour",
      ["Attraction", ...SHOWN_LEVELS.map((level) => `Niv. ${level}`)],
      ATTRACTIONS.map((model) => [models[model], ...SHOWN_LEVELS.map((level) => number(visitorsOf(model, level)))]),
      "Chaque attraction s'achète une seule fois. Le niveau des services ne change pas la fréquentation.",
    ),
    table(
      "Effet de la note sur la fréquentation",
      ["Note sur 5", "Visiteurs"],
      [1, 2, 3, settings.reputation.neutralRating, 4, 5].map((rating) => [number(rating), `× ${number(reputationFactorOf(rating))}`]),
      `Moyenne des ${settings.reputation.days} derniers jours avec des visiteurs. Sans note, il n'y a pas d'effet.`,
    ),
    table(
      "Besoins, de 0 à 100",
      ["Besoin", "À l'arrivée", "Montée"],
      NEEDS.map((need) => [
        needs[need],
        range(settings.startNeeds[need], number),
        perMinute(settings.needPerTick[need]),
      ]),
    ),
    table(
      "Satisfaction, de 0 à 100",
      [],
      [
        ["À l'arrivée", number(settings.startSatisfaction)],
        ["Gain par point de besoin satisfait", `+${number(settings.satisfactionPerRelief)}`],
        ["Un besoin gêne à partir de", number(settings.urgentNeed)],
        ["Perte par besoin qui gêne", `−${perMinute(settings.urgentPenaltyPerTick)}`],
        ["Attente acceptée dans une file", formatWait(settings.patienceTicks)],
        ["Perte ensuite", `−${perMinute(settings.queuePenaltyPerTick)}`],
        ["Abandon de la file après", formatWait(settings.giveUpTicks)],
        ["Plainte comptée après une gêne de", formatWait(settings.minComplaintTicks)],
      ],
      "Note du visiteur, sur 5 : 1 + satisfaction ÷ 25, arrondi.",
    ),
    table(
      "Comportement des visiteurs",
      [],
      [
        ["Durée de la visite", range(settings.stayTicks, formatWait)],
        ["Marche entre deux lieux", range(settings.walkTicks, formatWait)],
        ["Promenade quand rien ne tente", formatWait(settings.strollTicks)],
        ["Marche vers la sortie", formatWait(settings.leaveTicks)],
        ["Un besoin est ignoré sous", number(settings.calmNeed)],
        ["Envie de refaire le même lieu", `× ${number(settings.repeatFactor)}`],
      ],
    ),
    table(
      "État des installations",
      [],
      [
        [placeStatuses.blocked, `attente moyenne d'au moins ${formatWait(thresholds.blockedWaitTicks)}, ou un abandon`],
        [placeStatuses.busy, `une file au moins ${thresholds.busyQueuePercent} % du temps`],
        [placeStatuses.quiet, `moins de ${thresholds.quietFillPercent} % des places occupées`],
        [placeStatuses.smooth, "dans les autres cas"],
      ],
      `Calculé sur la veille pendant les ${formatWait(thresholds.minTicks)} qui suivent l'ouverture.`,
    ),
    table(
      "Personnel",
      ["Métier", "Salaire", "Par jour"],
      JOBS.map((job) => [
        jobs[job].one,
        `${formatFactor(staffing.jobs[job].wagePercent / 100)} × l'entrée`,
        formatMoney(currentWageOf(state, job)),
      ]),
      `${JOBS.map((job) => `${jobs[job].one} : ${jobs[job].role}.`).join(" ")} Sans maître-nageur, une attraction attire ${100 - staffing.unguardedVisitorsPercent} % de visiteurs en moins. Embaucher ne coûte rien, mais une journée commencée est due. Les salaires comptent dans les coûts du jour, donc dans leur limite. Au plus ${staffing.maxPerJob} employés par métier.`,
    ),
    table(
      "Formations",
      ["Formation", "Durée réelle", "Points", "Geste réussi"],
      TRAINING_KINDS.map((kind) => {
        const { hours, points, bonus } = trainingOf(kind);
        return [trainingNames[kind], `${hours} h`, `+${points}`, `+${bonus} au plus`];
      }),
      `Une seule formation à la fois. Elle avance aussi en pause et jeu fermé. Au retour, le geste d'adresse se joue en ${GESTURE_TRIES} essais, et le chef se repose aussi longtemps que sa formation a duré.`,
    ),
    table(
      "Stats des équipes",
      ["Stat", "Chef", "Par niveau", `Niveau ${MAX_STAT_LEVEL}`, "Votre niveau"],
      STATS.map((stat) => [statNames[stat], chiefs[jobOf(stat)], describeStat(stat, 1), describeStat(stat, MAX_STAT_LEVEL), String(statLevelOf(state, stat))]),
      `Le premier niveau demande ${pointsForLevel(1)} points, et chaque niveau suivant ${pointsForLevel(1)} de plus que le précédent. La Vigilance ne joue que sur les attractions surveillées, l'Accueil à l'arrivée de chaque visiteur. Sans employé du métier, l'effet s'arrête mais le niveau reste.`,
    ),
    table(
      "Propreté, de 0 à 100",
      [],
      [
        ["Perte par utilisation", `${number(maintenance.dirtPerUse)} ÷ nombre de places`],
        ["Un lieu déplaît sous", `${maintenance.unpleasantBelow}, −${maintenance.unpleasantPenalty} de satisfaction par passage, plainte comptée comme ${formatWait(maintenance.unpleasantWeightTicks)} de gêne`],
        ["Fermeture sous", number(maintenance.closeBelow)],
        ["Réouverture à partir de", number(maintenance.reopenAt)],
        ["Un agent nettoie", `+${perMinute(maintenance.cleaningPerTick)}, sous ${maintenance.cleanBelow}`],
        ["Chaque nuit", `${maintenance.nightCleaningPercent} % de la saleté disparaît, tout rouvre`],
      ],
      "Chaque agent va à l'endroit le plus sale. Les services se salissent aussi.",
    ),
    table(
      "Pannes des attractions",
      [],
      [
        ["Usure par utilisation", `${number(maintenance.wearPerUse)} ÷ nombre de places`],
        ["Risque de panne, sur une journée entière", `aucun jusqu'à ${maintenance.safeWear} d'usure, ` + [20, 50, 100].map((wear) => `${number(Math.round(1000 * (1 - (1 - breakdownRiskOf(wear)) ** balance.ticksPerDay)) / 10)} % à ${wear} d'usure`).join(", ")],
        ["Réparation par un technicien", `${formatWait(maintenance.repairTicks)}, usure remise à 0`],
        ["Entretien par un technicien", `−${perMinute(maintenance.upkeepPerTick)} d'usure, au-dessus de ${maintenance.upkeepAboveWear}`],
        ["Visiteurs présents lors d'une panne", `−${maintenance.breakdownPenalty} de satisfaction, plainte comptée comme ${formatWait(maintenance.breakdownWeightTicks)} de gêne`],
        ["Sans technicien", "réparée pendant la nuit"],
      ],
      "Une attraction fermée n'attire plus personne tant qu'elle n'a pas rouvert.",
    ),
    table(
      "Météo",
      ["Temps", "Fréquence", "Effet"],
      WEATHERS.map((kind) => {
        const { visitorsPercent, needPercent, joyPercent, queuePenaltyPercent } = weatherOf(kind);
        const effects = [
          `visiteurs × ${number(visitorsPercent / 100)}`,
          ...NEEDS.flatMap((need) => (needPercent[need] ? [`${needs[need].toLowerCase()} × ${number(needPercent[need] / 100)}`] : [])),
          ...(joyPercent === 100 ? [] : [`poids du Plaisir × ${number(joyPercent / 100)}`]),
          ...(queuePenaltyPercent === 100 ? [] : [`agacement dans les files × ${number(queuePenaltyPercent / 100)}`]),
        ];
        return [weathers[kind], `${Math.round(100 * frequencyOf(kind))} % des jours`, effects.join(", ")];
      }),
      `Un temps dure de ${weatherSettings.periodDays.join(" à ")} jours, puis change toujours. Une partie commence par ${weatherSettings.firstDays} jours de soleil. Les bains à remous gardent tous leurs visiteurs sous la pluie. La rivière lente repose ${attractions.lazyRiver.effect.heatRestPercent / 100} fois plus pendant la canicule. Les pourboires et les gains pendant l'absence comptent une journée de soleil.`,
    ),
    table(
      "Animations",
      ["Animation", "Effet", "Durée"],
      ANIMATIONS.map((id) => {
        const { days, visitorsPercent, satisfaction, cleans } = animationOf(id);
        const effects = [
          ...(visitorsPercent > 0 ? [`${visitorsPercent} % de visiteurs en plus`] : []),
          ...(cleans ? ["tout est réparé et propre"] : []),
          ...(satisfaction > 0 ? [`+${satisfaction} de satisfaction par visiteur`] : []),
        ];
        return [animations[id], effects.join(", "), `${number(days)} j`];
      }),
      `La jauge se remplit en ${number(animationSettings.chargeDays)} jours d'ouverture et sert à une seule animation. Elle est pleine au début de la partie. Le jeu fermé, les animations ne comptent pas.`,
    ),
    table(
      "Pourboires",
      [],
      [
        ["Valeur", `${tipSettings.incomePercent} % des recettes d'une journée ordinaire, au moins ${formatMoney(tipSettings.minCents)} : ${formatMoney(tipValueOf(state))}`],
        ["Laissé par", `un visiteur qui part avec une note de ${tipSettings.minRating} ou plus`],
        ["Attente entre deux", `${number(tipSettings.waitDays)} jour d'ouverture`],
        ["Reste à attraper pendant", `${number(tipSettings.staysDays)} jour d'ouverture`],
      ],
      "Cet argent ne compte pas dans les recettes du jour.",
    ),
    table(
      "Accueil à l'entrée",
      [],
      [
        ["Un accueil", `${number(greetingSettings.incomePercent)} % des recettes d'une journée ordinaire, au moins ${formatMoney(greetingSettings.minCents)}`],
        ["Une famille", `un accueil sur ${greetingSettings.familyEvery}, payé ${greetingSettings.familyFactor} fois plus`],
        ["File de l'entrée", `${greetingSettings.maxWaiting} personnes au plus, ${greetingSettings.arrivalsPerDay} de plus par jour d'ouverture`],
      ],
      "Un clic par personne. Cet argent ne compte pas dans les recettes du jour, et ces personnes ne s'ajoutent pas à la foule du parc.",
    ),
    table(
      "Coup de main du joueur",
      [],
      [
        ["Nettoyer", `+${maintenance.helpCleaning} de propreté, sous ${maintenance.helpBelow}`],
        ["Réparer", `${formatWait(maintenance.helpRepairTicks)} de travail sur ${formatWait(maintenance.repairTicks)}`],
        ["Attente entre deux", formatWait(maintenance.helpWaitTicks)],
      ],
      "Seulement quand le parc est ouvert.",
    ),
    table(
      "Objectifs",
      ["Objectif", "Récompense", "État"],
      GOALS.map((id) => [describeGoal(id), formatMoney(goalOf(id).rewardCents), state.goals.includes(id) ? "atteint ✓" : "à faire"]),
      "Chaque objectif est payé une seule fois, dès qu'il est rempli. Cet argent ne compte pas dans les recettes du jour.",
    ),
    table(
      "Succès",
      [],
      [
        ["Bonus par palier", `+${number(achievementSettings.bonusPercent)} % de recettes`],
        ["Bonus maximum", `+${number(TIER_COUNT * achievementSettings.bonusPercent)} %, avec ${TIER_COUNT} paliers`],
        ["Point bloquant", `attente moyenne dès ${formatWait(thresholds.blockedWaitTicks)}, ou un abandon`],
        ["Jour de pluie compté", `dès ${achievementSettings.rainMinVisitors} visiteurs`],
      ],
      "Le bonus est permanent et s'ajoute aux recettes du jour, entrées et snack. Un palier atteint n'est jamais perdu.",
    ),
    buffTable(),
    table(
      "Pendant l'absence",
      [],
      [
        ["Un jour de parc dure", `${balance.away.minutesPerDay} min`],
        ["Absence la plus courte comptée", `${balance.away.minMinutes} min`],
        ["Durée maximum", "aucune"],
        ["Gain par jour", formatMoney(forecastOf(state).gainCents)],
      ],
      "Entrées attendues, fermetures et snack comme le dernier jour terminé, moins les coûts payés. Le numéro du jour, l'historique et les objectifs ne bougent pas. Compte aussi quand l'onglet est caché ou l'ordinateur en veille.",
    ),
    table(
      "Départ et journée",
      [],
      [
        ["Trésorerie de départ", formatMoney(balance.startCashCents)],
        ["Coûts payés au maximum", `${balance.maxCostPercent} % des recettes du jour`],
        ["Prix d'entrée de départ", formatMoney(balance.entryPriceCents)],
        ["Prix du snack", `${balance.snackPricePercent} % de l'entrée, soit ${formatMoney(snackPriceOf(state))}`],
        ["Horaires du parc", `${formatClock(0)} à ${formatClock(balance.ticksPerDay)}`],
        ["Durée réelle d'une journée à x1", `${number((balance.ticksPerDay * TICK_MS) / 1000)} s`],
        ["Durée d'un mois", `${balance.daysPerMonth} jours`],
        ["Durée d'une année", `${balance.monthsPerYear} mois`],
        ["Dernières arrivées à", formatClock(settings.arrivalsStopAtTick)],
      ],
    ),
  ];
}
