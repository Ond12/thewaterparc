import type { ModelId } from "../core/catalog.ts";
import { closureOf } from "../core/places.ts";
import type { DeepReadonly, GameState } from "../core/state.ts";
import { occupancyOf } from "../core/stats.ts";
import type { Vec } from "./art/geometry.ts";
import { playAreaOf, type Fun } from "./fun.ts";
import { LOOKS, type Pose } from "./looks.ts";
import { doorOf, GATE, GROWTH, LOTS, PATH_TILES, queueSpot, route } from "./layout.ts";

/**
 * La foule affichée. Une journée du moteur dure 5,6 secondes : à cette allure, personne ne serait visible.
 * Les personnages marchent donc à leur rythme, mais leur nombre, dans le parc, dans chaque file et dans chaque attraction,
 * suit celui du moteur, lissé sur quelques secondes. Rien d'ici ne revient dans le moteur.
 */
export const MAX_PEOPLE = 260;
/** Temps pour rattraper les deux tiers d'un changement, en secondes. */
const SMOOTHING = 6;
const WALK_SPEED = 1.7;
const ARRIVALS_PER_SECOND = 9;
const MAX_QUEUE = 24;
/** Visiteurs accueillis par le joueur, qui courent vers l'entrée : leur allure et leur nombre au plus. */
const HURRY = 2.6;
const MAX_HURRIED = 40;
const STAY = { swim: [7, 13], sit: [8, 14], inside: [2.5, 5] } as const;

type Doing =
  | { kind: "walk"; path: Vec[]; then: "queue" | "stroll" | "leave" | "enter" }
  | { kind: "queue" }
  | { kind: "use"; left: number; total: number; spot: Vec; path: Vec[] | null }
  | { kind: "gone" };

export type Person = {
  id: number;
  look: number;
  x: number;
  y: number;
  z: number;
  /** Écart avec le milieu de l'allée. */
  lane: number;
  pace: number;
  steps: number;
  /** Direction du regard, en pixels d'écran. */
  dx: number;
  dy: number;
  target: ModelId | null;
  last: ModelId | null;
  doing: Doing;
  pose: Pose;
  visible: boolean;
};

/** `level` : le niveau du bâtiment, qui change ses toboggans et ses bassins. */
type Wanted = { using: number; queue: number; open: boolean; level?: number };
export type Demand = { present: number; places: Map<ModelId, Wanted> };

/** Ce que le moteur demande de montrer en ce moment. */
export function demandOf(state: DeepReadonly<GameState>): Demand {
  const occupancy = occupancyOf(state);
  return {
    present: state.visitors.length,
    places: new Map(
      state.buildings.map((building) => {
        const { using = 0, queue = [] } = occupancy.get(building.id) ?? {};
        return [building.model, { using, queue: queue.length, open: closureOf(building) === null, level: building.level }];
      }),
    ),
  };
}

export class Crowd {
  people: Person[] = [];
  readonly #random: () => number;
  #nextId = 0;
  #present = 0;
  readonly #wanted = new Map<ModelId, Wanted>();
  readonly #queues = new Map<ModelId, Person[]>();
  /** Dernier départ de chaque toboggan, pour espacer les descentes. */
  readonly #lastRide = new Map<ModelId, number>();
  #time = 0;
  #arrivals = 0;

  constructor(random: () => number = Math.random) {
    this.#random = random;
  }

  #funOf = (model: ModelId): Fun => playAreaOf(model, this.#wanted.get(model)?.level ?? 0).fun;

  /** Nombre de visiteurs du moteur que représente un personnage. */
  get scale(): number {
    return Math.max(1, this.#present / MAX_PEOPLE);
  }

  /** Personnages dans une attraction ou dans sa file. */
  countAt(model: ModelId, kind: "use" | "queue"): number {
    return this.people.filter((person) => person.target === model && person.doing.kind === kind).length;
  }

  /** Repart de zéro, comme si le moteur demandait la même chose depuis une minute. */
  settle(demand: Demand): void {
    this.people = [];
    this.#queues.clear();
    this.#wanted.clear();
    this.#present = 0;
    if (demand.present > 0) for (let i = 0; i < 600; i++) this.step(0.1, demand);
  }

  step(seconds: number, demand: Demand): void {
    this.#time += seconds;
    this.#follow(seconds, demand);
    this.#balance(seconds);
    for (const person of this.people) this.#act(person, seconds);
    this.#serveQueues();
    this.people = this.people.filter(({ doing }) => doing.kind !== "gone");
  }

  #follow(seconds: number, { present, places }: Demand): void {
    const share = 1 - Math.exp(-seconds / SMOOTHING);
    this.#present += (present - this.#present) * share;
    for (const model of this.#wanted.keys()) if (!places.has(model)) this.#wanted.delete(model);
    for (const [model, { using, queue, open, level = 0 }] of places) {
      const wanted = this.#wanted.get(model) ?? { using: 0, queue: 0, open };
      wanted.using += (using - wanted.using) * share;
      wanted.queue += (queue - wanted.queue) * share;
      wanted.open = open;
      wanted.level = level;
      this.#wanted.set(model, wanted);
    }
  }

  /** Fait entrer ou sortir du monde pour rejoindre le nombre voulu. */
  #balance(seconds: number): void {
    const goal = Math.round(this.#present / this.scale);
    const staying = this.people.filter(({ doing }) => !(doing.kind === "walk" && (doing.then === "leave" || doing.then === "enter")));
    this.#arrivals = Math.min(3, this.#arrivals + seconds * ARRIVALS_PER_SECOND);
    let missing = goal - staying.length;
    while (missing > 0 && this.#arrivals >= 1) {
      this.#enter();
      this.#arrivals -= 1;
      missing -= 1;
    }
    // Les plus anciens partent d'abord, sauf ceux qui sont en pleine descente.
    for (const person of staying) {
      if (missing >= 0) break;
      if (person.doing.kind === "use" && person.doing.path) continue;
      this.#leave(person);
      missing += 1;
    }
  }

  /** Le joueur accueille des visiteurs : ils courent aux vestiaires et y disparaissent, en plus de la foule du moteur. */
  hurry(count: number): void {
    const running = this.people.filter(({ doing }) => doing.kind === "walk" && doing.then === "enter").length;
    for (let i = 0; i < Math.min(count, MAX_HURRIED - running); i++) {
      const person = this.#newcomer();
      person.pace = HURRY * (0.9 + this.#random() * 0.2);
      this.people.push(person);
      this.#walk(person, doorOf("changingRooms"), "enter");
    }
  }

  #newcomer(): Person {
    return {
      id: this.#nextId++,
      look: Math.floor(this.#random() * LOOKS),
      x: GATE.x + 0.4 + this.#random() * 1.2,
      y: GATE.y + 1.8,
      z: 0,
      lane: 0.2 + this.#random() * 0.6,
      pace: 0.8 + this.#random() * 0.45,
      steps: this.#random() * 4,
      dx: 1,
      dy: -1,
      target: null,
      last: null,
      doing: { kind: "queue" },
      pose: "back0",
      visible: true,
    };
  }

  #enter(): void {
    const person = this.#newcomer();
    this.people.push(person);
    // La visite commence par les vestiaires, comme dans le moteur.
    if (this.#wanted.get("changingRooms")?.open) this.#go(person, "changingRooms");
    else this.#decide(person);
  }

  #tileOf({ x, y, target, doing }: Person): { x: number; y: number } {
    // Dans une attraction, on ressort par sa porte.
    if (target && doing.kind === "use") return doorOf(target);
    const tile = { x: Math.floor(x), y: Math.min(GATE.y, Math.floor(y)) };
    if (route(tile, GATE).length > 0) return tile;
    return target ? doorOf(target) : GATE;
  }

  #walk(person: Person, to: { x: number; y: number }, then: "queue" | "stroll" | "leave" | "enter"): void {
    const from = this.#tileOf(person);
    const tiles = route(from, to, this.#random);
    const path = tiles.slice(1).map(([x, y]): Vec => [x + person.lane, y + person.lane, 0]);
    if (person.doing.kind === "use") {
      person.x = from.x + person.lane;
      person.y = from.y + 0.15;
      person.z = 0;
    }
    if (then === "leave") path.push([to.x + person.lane, to.y + 2.2, 0]);
    person.doing = { kind: "walk", path, then };
  }

  #go(person: Person, model: ModelId): void {
    this.#walk(person, doorOf(model), "queue");
    person.target = model;
  }

  #leave(person: Person): void {
    this.#unqueue(person);
    this.#walk(person, GATE, "leave");
    person.target = null;
  }

  #unqueue(person: Person): void {
    const queue = person.target && this.#queues.get(person.target);
    const index = queue ? queue.indexOf(person) : -1;
    if (queue && index >= 0) queue.splice(index, 1);
  }

  /** Va là où il manque le plus de monde par rapport au moteur, sinon se promène. */
  #decide(person: Person): void {
    const headed = new Map<ModelId, number>();
    // Ceux qui sont encore en chemin comptent moins : sinon, les files ne se formeraient jamais.
    for (const { target, doing } of this.people) if (target) headed.set(target, (headed.get(target) ?? 0) + (doing.kind === "walk" ? 0.4 : 1));
    const choices = [...this.#wanted]
      .filter(([, { open }]) => open)
      .map(([model, { using, queue }]) => {
        const lack = (using + queue) / this.scale - (headed.get(model) ?? 0);
        return { model, weight: Math.max(0, lack) * (model === person.last ? 0.3 : 1) };
      });
    let left = this.#random() * choices.reduce((sum, { weight }) => sum + weight, 0);
    for (const { model, weight } of choices) {
      left -= weight;
      if (weight > 0 && left <= 0) return this.#go(person, model);
    }
    person.target = null;
    const from = this.#tileOf(person);
    const near = PATH_TILES.filter(({ x, y }) => Math.abs(x - from.x) + Math.abs(y - from.y) < 14);
    this.#walk(person, near[Math.floor(this.#random() * near.length)] ?? GATE, "stroll");
  }

  #act(person: Person, seconds: number): void {
    const { doing } = person;
    if (doing.kind === "walk") {
      if (person.target && !this.#wanted.get(person.target)?.open) return this.#decide(person);
      let reach = seconds * WALK_SPEED * person.pace;
      person.steps += seconds * 7 * person.pace;
      while (reach > 0 && doing.path.length > 0) {
        const [x, y] = doing.path[0]!;
        reach -= this.#approach(person, x, y, reach);
        if (Math.hypot(x - person.x, y - person.y) < 1e-3) doing.path.shift();
        else break;
      }
      this.#pose(person, true);
      if (doing.path.length > 0) return;
      if (doing.then === "leave" || doing.then === "enter") person.doing = { kind: "gone" };
      else if (doing.then === "queue" && person.target) {
        const queue = this.#queues.get(person.target) ?? [];
        this.#queues.set(person.target, queue);
        queue.push(person);
        person.doing = { kind: "queue" };
      } else this.#decide(person);
    } else if (doing.kind === "queue") {
      if (!person.target || !this.#wanted.get(person.target)?.open) {
        this.#unqueue(person);
        return this.#decide(person);
      }
      const index = this.#queues.get(person.target)?.indexOf(person) ?? 0;
      const [x, y] = queueSpot(person.target, index);
      const moved = this.#approach(person, x, y, seconds * WALK_SPEED);
      if (moved > 0.001) person.steps += seconds * 7;
      this.#pose(person, moved > 0.001);
    } else if (doing.kind === "use") this.#use(person, doing, seconds);
  }

  /** Avance vers un point et renvoie la distance parcourue. */
  #approach(person: Person, x: number, y: number, reach: number): number {
    const [dx, dy] = [x - person.x, y - person.y];
    const distance = Math.hypot(dx, dy);
    const share = distance <= reach ? 1 : reach / distance;
    person.x += dx * share;
    person.y += dy * share;
    if (distance > 0.02) [person.dx, person.dy] = [dx - dy, dx + dy];
    return distance * share;
  }

  #pose(person: Person, moving: boolean): void {
    person.pose = `${person.dy < 0 ? "back" : "front"}${moving ? Math.floor(person.steps) % 4 : 0}` as Pose;
    person.visible = true;
  }

  /** Les premiers de chaque file entrent quand il y a de la place. */
  #serveQueues(): void {
    for (const [model, queue] of this.#queues) {
      const wanted = this.#wanted.get(model);
      if (!wanted?.open) continue;
      const fun = this.#funOf(model);
      const waiting = Math.min(MAX_QUEUE, Math.round(wanted.queue / this.scale));
      let using = this.countAt(model, "use");
      const places = fun.kind === "sit" ? fun.spots.length : 60;
      while (queue.length > 0 && using < places) {
        // Une file plus longue que dans le moteur se vide, même si l'attraction est déjà bien remplie.
        if (using >= Math.max(1, Math.round(wanted.using / this.scale)) && queue.length <= waiting) break;
        if (fun.kind === "ride") {
          // Une file trop courte par rapport au moteur avance moins vite, le temps de se remplir.
          const slow = queue.length < waiting ? 2.5 : 1;
          const gap = (slow * fun.seconds) / (fun.ring ? 14 : 3) / fun.paths.length;
          if (this.#time - (this.#lastRide.get(model) ?? -99) < gap) break;
          this.#lastRide.set(model, this.#time);
        }
        this.#start(queue.shift()!, model);
        using += 1;
      }
    }
  }

  #start(person: Person, model: ModelId): void {
    const fun = this.#funOf(model);
    const between = ([low, high]: readonly [number, number]) => low + this.#random() * (high - low);
    if (fun.kind === "ride") {
      const path = fun.paths[Math.floor(this.#random() * fun.paths.length)]!;
      person.doing = { kind: "use", left: fun.seconds, total: fun.seconds, spot: path[0]!, path };
      return;
    }
    const total = between(STAY[fun.kind]);
    let spot: Vec = [0, 0, 0];
    if (fun.kind === "swim") spot = this.#swimSpot(model);
    if (fun.kind === "sit") {
      const taken = new Set(this.people.flatMap(({ target, doing }) => (target === model && doing.kind === "use" ? [doing.spot] : [])));
      const free = fun.spots.filter((candidate) => !taken.has(candidate));
      spot = free[Math.floor(this.#random() * free.length)] ?? fun.spots[0]!;
    }
    person.doing = { kind: "use", left: total, total, spot, path: null };
    if (fun.kind !== "inside") [person.x, person.y, person.z] = [LOTS[model].x + spot[0], LOTS[model].y + spot[1], spot[2]];
  }

  #swimSpot(model: ModelId): Vec {
    const fun = this.#funOf(model);
    const { w, d } = LOTS[model];
    const { left, right, back } = GROWTH[model];
    for (let i = 0; i < 60 && fun.kind === "swim"; i++) {
      const [x, y] = [this.#random() * (w + left + right) - left, this.#random() * (d + back) - back];
      // Un peu à l'écart du bord.
      if ([[0, 0], [0.22, 0.22], [-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22]].every(([dx = 0, dy = 0]) => fun.area(x + dx, y + dy))) return [x, y, -0.12];
    }
    return [w / 2, d / 2, -0.12];
  }

  #use(person: Person, doing: Extract<Doing, { kind: "use" }>, seconds: number): void {
    const model = person.target!;
    const lot = LOTS[model];
    const fun = this.#funOf(model);
    doing.left -= seconds;
    if (doing.left <= 0 || !this.#wanted.get(model)?.open) {
      person.last = model;
      return this.#decide(person);
    }
    if (doing.path && fun.kind === "ride") {
      const progress = 1 - doing.left / doing.total;
      // On prend de la vitesse dans la pente.
      const at = (fun.ring ? progress : progress ** 1.4) * (doing.path.length - 1);
      const [a, b] = [doing.path[Math.floor(at)]!, doing.path[Math.min(doing.path.length - 1, Math.floor(at) + 1)]!];
      const mix = (k: 0 | 1 | 2) => a[k] + (b[k] - a[k]) * (at % 1);
      [person.x, person.y, person.z] = [lot.x + mix(0), lot.y + mix(1), mix(2)];
      person.dx = b[0] - a[0] - (b[1] - a[1]);
      person.pose = fun.ring ? "ring" : "swim";
      person.visible = progress >= fun.visibleFrom;
      return;
    }
    person.visible = fun.kind !== "inside";
    if (fun.kind === "sit") person.pose = fun.lying ? "lie" : "swim";
    if (fun.kind !== "swim") return;
    person.pose = fun.wade ? "wade" : person.id % 5 === 0 ? "ring" : "swim";
    const [x, y] = [lot.x + doing.spot[0], lot.y + doing.spot[1]];
    this.#approach(person, x, y, seconds * 0.35);
    if (Math.hypot(x - person.x, y - person.y) > 0.05) return;
    // Seulement si le trajet reste dans l'eau.
    const next = this.#swimSpot(model);
    const clear = [0.25, 0.5, 0.75].every((s) => fun.area(doing.spot[0] + (next[0] - doing.spot[0]) * s, doing.spot[1] + (next[1] - doing.spot[1]) * s));
    if (clear) doing.spot = next;
  }
}
