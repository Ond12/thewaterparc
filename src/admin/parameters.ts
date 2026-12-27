import thresholds from "../catalog/analysis.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import settings from "../catalog/visitors.json" with { type: "json" };
import { ATTRACTIONS, MIN_LEVEL, NEEDS, prestigeOf, priceOf, reliefOf, SERVICES, statsOf, TOP_LEVEL, useTicksOf, visitorsOf, type ModelId } from "../core/catalog.ts";
import { dailyCostOf, DIFFICULTIES, factorsOf } from "../core/difficulty.ts";
import { reputationFactorOf } from "../core/reputation.ts";
import { TICK_MS, type DeepReadonly, type GameState } from "../core/state.ts";
import { dailyCostsOf } from "../core/systems/finance.ts";
import { attendanceOf } from "../core/systems/visitors.ts";
import { difficulties, formatFactor, formatMoneyShort as formatMoney, models, needs, placeStatuses } from "../text/fr.ts";

type Row = [label: string, ...values: string[]];

const number = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
const seconds = (ticks: number) => `${number((ticks * TICK_MS) / 1000)} s`;
const perSecond = (perTick: number) => `${number((perTick * 1000) / TICK_MS)} par s`;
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
  const { attracted, base, prestige, entryPriceLimitCents, priceFactor, rating, reputationFactor, difficultyFactor, expected } = attendanceOf(state);
  const { entryPriceCents } = state.finance;
  const income = expected * entryPriceCents;
  const costs = dailyCostsOf(state);
  const priceDetail = state.variables.price
    ? `${number(settings.freeEntryFactor)} × (1 − ${formatMoney(entryPriceCents)} ÷ ${formatMoney(Math.round(entryPriceLimitCents))})`
    : "sensibilité au prix coupée";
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
      ["Prix maximum", `${formatMoney(settings.entryPriceLimitCents)} × prestige ${formatFactor(prestige)}`, formatMoney(Math.round(entryPriceLimitCents))],
      ["Effet du prix", priceDetail, `× ${number(priceFactor)}`],
      ["Effet de la note", ratingDetail, `× ${number(reputationFactor)}`],
      ["Effet de la difficulté", difficulties[state.difficulty], `× ${number(difficultyFactor)}`],
      ["Visiteurs attendus", `${number(base)} × ${number(priceFactor)} × ${number(reputationFactor)} × ${number(difficultyFactor)}`, number(expected)],
      ["Entrées prévues", `${number(expected)} × ${formatMoney(entryPriceCents)}`, formatMoney(income)],
      ["Coûts du jour", `coûts du parc × ${number(factorsOf(state.difficulty).dailyCosts)}`, `− ${formatMoney(costs)}`],
      ["Résultat prévu", "par jour, sans compter le snack", formatMoney(income - costs)],
    ],
    "Le nombre réel de visiteurs varie un peu, car chaque arrivée est tirée au hasard.",
  );
}

function catalogTable(state: DeepReadonly<GameState>): HTMLElement {
  const describeRelief = (model: ModelId) =>
    NEEDS.flatMap((need) => {
      const value = reliefOf(model)[need];
      return value === undefined ? [] : [`${needs[need]} −${value}`];
    }).join(", ") || "–";
  const section = table(
    `Attractions et services à l'achat, niveau ${MIN_LEVEL}`,
    ["Élément", "Prix", "Coût par jour", "Places", "Durée", "Effet sur les besoins"],
    [...ATTRACTIONS, ...SERVICES].map((model) => [
      models[model],
      formatMoney(priceOf(model)),
      formatMoney(dailyCostOf(state.difficulty, model, MIN_LEVEL)),
      String(statsOf(model, MIN_LEVEL).capacity),
      seconds(useTicksOf(model)),
      describeRelief(model),
    ]),
    `Coûts par jour affichés pour la difficulté « ${difficulties[state.difficulty]} ».`,
  );
  section.className = "double";
  return section;
}

/** Tout ce que le moteur utilise pour ses calculs, lu directement dans les fichiers du catalogue. */
export function parameterSections(state: DeepReadonly<GameState>): HTMLElement[] {
  return [
    liveCalculation(state),
    catalogTable(state),
    table(
      "Niveaux de difficulté",
      ["Niveau", "Visiteurs", "Coûts par jour", "Montée des besoins"],
      DIFFICULTIES.map((key) => {
        const { visitors, dailyCosts, needs: speed } = factorsOf(key);
        const name = key === state.difficulty ? `${difficulties[key]} (choisi)` : difficulties[key];
        return [name, `× ${number(visitors)}`, `× ${number(dailyCosts)}`, `× ${number(speed)}`];
      }),
    ),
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
      ["Niveau", "Prix", "Coût par jour", "Prestige"],
      [TOP_LEVEL, TOP_LEVEL + 1, 5, 10, 20, 30].map((level) => [
        String(level),
        `× ${formatFactor((balance.prestige.pricePercent / 100) ** (level - TOP_LEVEL))}`,
        `× ${formatFactor((balance.prestige.dailyCostPercent / 100) ** (level - TOP_LEVEL))}`,
        `× ${formatFactor(prestigeOf(level))}`,
      ]),
      `Comparé au niveau ${TOP_LEVEL}. À chaque niveau : prix +${balance.prestige.pricePercent - 100} %, coût par jour +${balance.prestige.dailyCostPercent - 100} %, prestige +${balance.prestige.valuePercent - 100} %. Le prestige du parc est la moyenne des attractions, selon les visiteurs que chacune attire. Il multiplie les prix acceptés à l'entrée et au snack. Places et visiteurs attirés n'augmentent plus.`,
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
        perSecond(settings.needPerTick[need] * factorsOf(state.difficulty).needs),
      ]),
      `Montée affichée pour la difficulté « ${difficulties[state.difficulty]} ».`,
    ),
    table(
      "Satisfaction, de 0 à 100",
      [],
      [
        ["À l'arrivée", number(settings.startSatisfaction)],
        ["Gain par point de besoin satisfait", `+${number(settings.satisfactionPerRelief)}`],
        ["Un besoin gêne à partir de", number(settings.urgentNeed)],
        ["Perte par besoin qui gêne", `−${perSecond(settings.urgentPenaltyPerTick)}`],
        ["Attente acceptée dans une file", seconds(settings.patienceTicks)],
        ["Perte ensuite", `−${perSecond(settings.queuePenaltyPerTick)}`],
        ["Abandon de la file après", seconds(settings.giveUpTicks)],
        ["Plainte comptée après une gêne de", seconds(settings.minComplaintTicks)],
      ],
      "Note du visiteur, sur 5 : 1 + satisfaction ÷ 25, arrondi.",
    ),
    table(
      "Comportement des visiteurs",
      [],
      [
        ["Durée de la visite", range(settings.stayTicks, seconds)],
        ["Marche entre deux lieux", range(settings.walkTicks, seconds)],
        ["Promenade quand rien ne tente", seconds(settings.strollTicks)],
        ["Marche vers la sortie", seconds(settings.leaveTicks)],
        ["Un besoin est ignoré sous", number(settings.calmNeed)],
        ["Envie de refaire le même lieu", `× ${number(settings.repeatFactor)}`],
        ["Prix maximum accepté au snack, sans prestige", range(settings.snackBudgetCents, formatMoney)],
      ],
    ),
    table(
      "État des installations",
      [],
      [
        [placeStatuses.blocked, `attente moyenne d'au moins ${seconds(thresholds.blockedWaitTicks)}, ou un abandon`],
        [placeStatuses.busy, `une file au moins ${thresholds.busyQueuePercent} % du temps`],
        [placeStatuses.quiet, `moins de ${thresholds.quietFillPercent} % des places occupées`],
        [placeStatuses.smooth, "dans les autres cas"],
      ],
      `Calculé sur la veille pendant les ${seconds(thresholds.minTicks)} qui suivent l'ouverture.`,
    ),
    table(
      "Départ et journée",
      [],
      [
        ["Trésorerie de départ", formatMoney(balance.startCashCents)],
        ["Prix d'entrée de départ", formatMoney(balance.startEntryPriceCents)],
        ["Prix du snack de départ", formatMoney(balance.startSnackPriceCents)],
        ["Durée d'une journée", seconds(balance.ticksPerDay)],
        ["Durée d'un mois", `${balance.daysPerMonth} jours`],
        ["Durée d'une année", `${balance.monthsPerYear} mois`],
        ["Dernières arrivées à", seconds(settings.arrivalsStopAtTick)],
        ["Prix d'entrée où plus personne ne vient, sans prestige", formatMoney(settings.entryPriceLimitCents)],
      ],
    ),
  ];
}
