import thresholds from "../catalog/analysis.json" with { type: "json" };
import balance from "../catalog/balance.json" with { type: "json" };
import settings from "../catalog/visitors.json" with { type: "json" };
import { ATTRACTIONS, MIN_LEVEL, NEEDS, priceOf, reliefOf, SERVICES, statsOf, useTicksOf, type ModelId } from "../core/catalog.ts";
import { dailyCostOf, DIFFICULTIES, factorsOf } from "../core/difficulty.ts";
import { TICK_MS, type DeepReadonly, type GameState } from "../core/state.ts";
import { dailyCostsOf } from "../core/systems/finance.ts";
import { attendanceOf } from "../core/systems/visitors.ts";
import { difficulties, formatMoneyShort as formatMoney, models, needs, placeStatuses } from "../text/fr.ts";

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
  const { variety, byVariety, levelFactor, priceFactor, difficultyFactor, expected } = attendanceOf(state);
  const { entryPriceCents } = state.finance;
  const income = expected * entryPriceCents;
  const costs = dailyCostsOf(state);
  const priceDetail = state.variables.price
    ? `${number(settings.freeEntryFactor)} × (1 − ${formatMoney(entryPriceCents)} ÷ ${formatMoney(settings.entryPriceLimitCents)})`
    : "sensibilité au prix coupée";
  return table(
    "Calcul de votre parc",
    ["Étape", "Calcul", "Résultat"],
    [
      ["Visiteurs de base", `attractions différentes : ${variety}`, number(byVariety)],
      ["Effet des niveaux", "moyenne de vos attractions", `× ${number(levelFactor)}`],
      ["Effet du prix", priceDetail, `× ${number(priceFactor)}`],
      ["Effet de la difficulté", difficulties[state.difficulty], `× ${number(difficultyFactor)}`],
      ["Visiteurs attendus", `${number(byVariety)} × ${number(levelFactor)} × ${number(priceFactor)} × ${number(difficultyFactor)}`, number(expected)],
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
      "Visiteurs de base",
      ["Attractions différentes", "Visiteurs par jour"],
      settings.expectedByVariety.map((count, variety) => [String(variety), String(count)]),
      "Deux fois la même attraction ne compte qu'une fois, avec son meilleur niveau. Le niveau des services ne change pas la fréquentation.",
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
        ["Prix maximum accepté au snack", range(settings.snackBudgetCents, formatMoney)],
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
        ["Prix d'entrée où plus personne ne vient", formatMoney(settings.entryPriceLimitCents)],
      ],
    ),
  ];
}
