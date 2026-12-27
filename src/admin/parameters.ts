import thresholds from "../catalog/analysis.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import settings from "../catalog/visitors.json" with { type: "json" };
import { ATTRACTIONS, MIN_LEVEL, NEEDS, prestigeOf, priceOf, reliefOf, satisfactionFactorOf, SERVICES, statsOf, TOP_LEVEL, useTicksOf, visitorsOf, type ModelId } from "../core/catalog.ts";
import { forecastOf } from "../core/forecast.ts";
import { GOALS, goalOf } from "../core/goals.ts";
import { reputationFactorOf } from "../core/reputation.ts";
import { TICK_MS, type DeepReadonly, type GameState } from "../core/state.ts";
import { cappedCostsOf, dailyCostsOf } from "../core/systems/finance.ts";
import { attendanceOf, snackPriceOf } from "../core/systems/visitors.ts";
import { describeGoal, formatClock, formatFactor, formatMoneyShort as formatMoney, formatWait, models, needs, placeStatuses } from "../text/fr.ts";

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
  const { attracted, base, prestige, entryPriceCents, rating, reputationFactor, expected } = attendanceOf(state);
  const income = expected * entryPriceCents;
  const fullCosts = dailyCostsOf(state);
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
      ["Visiteurs attirés", attracted.map(({ model, visitors }) => `${models[model]} ${number(visitors)}`).join(" + ") || "aucune attraction", number(base)],
      ["Effet de la note", ratingDetail, `× ${number(reputationFactor)}`],
      ["Visiteurs attendus", `${number(base)} × ${number(reputationFactor)}`, number(expected)],
      ["Prix d'entrée", `${formatMoney(balance.entryPriceCents)} × prestige ${formatFactor(prestige)}`, formatMoney(entryPriceCents)],
      ["Entrées prévues", `${number(expected)} × ${formatMoney(entryPriceCents)}`, formatMoney(income)],
      ["Coûts du jour", "somme des installations", `− ${formatMoney(fullCosts)}`],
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
    }).join(", ") + (satisfactionFactorOf(model) === 1 ? "" : `, satisfaction × ${satisfactionFactorOf(model)}`) || "–";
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

/** Tout ce que le moteur utilise pour ses calculs, lu directement dans les fichiers du catalogue. */
export function parameterSections(state: DeepReadonly<GameState>): HTMLElement[] {
  return [
    liveCalculation(state),
    catalogTable(),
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
      `100 % = prix d'une installation de niveau 1, achat et première amélioration compris. La vente rend ${balance.resalePercent} % de tout ce qui a été dépensé pour l'élément.`,
    ),
    table(
      `Attractions après le niveau ${TOP_LEVEL}, sans limite`,
      ["Niveau", "Prix", "Coût par jour", "Prestige apporté"],
      [TOP_LEVEL, TOP_LEVEL + 1, 5, 10, 20, 30].map((level) => [
        String(level),
        `× ${formatFactor((balance.prestige.pricePercent / 100) ** (level - TOP_LEVEL))}`,
        `× ${formatFactor((balance.prestige.dailyCostPercent / 100) ** (level - TOP_LEVEL))}`,
        `+${number(prestigeOf("paddlingPool", level))} à +${number(prestigeOf("wavePool", level))}`,
      ]),
      `Prix et coût comparés au niveau ${TOP_LEVEL} : +${balance.prestige.pricePercent - 100} % et +${balance.prestige.dailyCostPercent - 100} % à chaque niveau. Prestige apporté : de la pataugeoire à la piscine à vagues, car une attraction compte plus si elle attire plus de monde. Le prestige du parc vaut 1 plus la somme de ces apports. Il multiplie le prix d'entrée et celui du snack. Places et visiteurs attirés n'augmentent plus.`,
    ),
    table(
      "Visiteurs attirés par jour",
      ["Attraction", ...balance.levels.map((_, level) => `Niv. ${level}`)],
      ATTRACTIONS.map((model) => [models[model], ...balance.levels.map((_, level) => number(visitorsOf(model, level)))]),
      "Deux fois la même attraction ne compte qu'une fois, avec son meilleur niveau. Le niveau des services ne change pas la fréquentation.",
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
      "Objectifs",
      ["Objectif", "Récompense", "État"],
      GOALS.map((id) => [describeGoal(id), formatMoney(goalOf(id).rewardCents), state.goals.includes(id) ? "atteint ✓" : "à faire"]),
      "Chaque objectif est payé une seule fois, dès qu'il est rempli. Cet argent ne compte pas dans les recettes du jour.",
    ),
    table(
      "Pendant l'absence",
      [],
      [
        ["Un jour de parc dure", `${balance.away.minutesPerDay} min`],
        ["Absence la plus courte comptée", `${balance.away.minMinutes} min`],
        ["Durée maximum", "aucune"],
        ["Gain par jour", formatMoney(forecastOf(state).gainCents)],
      ],
      "Entrées attendues et snack au rythme du dernier jour terminé, moins les coûts payés. Le numéro du jour, l'historique et les objectifs ne bougent pas. Compte aussi quand l'onglet est caché ou l'ordinateur en veille.",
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
