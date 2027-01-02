import * as Phaser from "phaser";
import { priceOf, type ModelId } from "../core/catalog.ts";
import type { AnimationId } from "../core/animations.ts";
import { currentWeatherOf, type WeatherId } from "../core/weather.ts";
import { closureOf } from "../core/places.ts";
import { TICKS_PER_DAY, type DeepReadonly, type GameState } from "../core/state.ts";
import { formatEuros } from "../text/fr.ts";
import { project, unproject } from "./art/geometry.ts";
import { tierOf } from "./tiers.ts";
import { playAreaOf } from "./fun.ts";
import { sceneryPlan } from "./plan.ts";
import type { Viewpoint } from "./camera.ts";
import { Crowd, demandOf, type Person } from "./crowd.ts";
import { groundOf, lotAt, LOTS, PATH_TILES, PLACES } from "./layout.ts";
import { personFrame } from "./looks.ts";
import { drawOyster, lookOf, OYSTER_HEIGHT, OYSTER_SPOT, OYSTER_WIDTH, oysterKey } from "./oyster.ts";
import { Rain } from "./rain.ts";
import { Sprites, type IconId, type Piece, type Pictures } from "./sprites.ts";

/** Deux images superposées : la suivante apparaît en fondu sur l'actuelle, pour un mouvement continu à chaque image de l'écran. */
type Animated = { image: Phaser.GameObjects.Image; next: Phaser.GameObjects.Image; frames: Piece["frames"]; calm: boolean; at: number };
type Shown = { /** Null : emplacement libre. */ tier: number | null; pieces: readonly Piece[]; images: Phaser.GameObjects.Image[]; animated: Animated[] };

/** Un visiteur affiché, l'endroit du parc où il était à l'image d'avant, et ce qu'il fait depuis combien d'images. */
type Walker = { image: Phaser.GameObjects.Image; x: number; y: number; doing: Person["doing"]; since: number };

/** Durée du fondu d'un visiteur qui disparaît, puis de celui qui apparaît. */
const FADE_OUT_SECONDS = 0.5;
const FADE_IN_SECONDS = 0.35;
/** Au-delà, en cases, celui qui change d'activité n'a pas marché : il est passé de la file au bassin, par exemple. */
const JUMP = 0.35;
const GROUND = -100_000;
const ICONS_DEPTH = 100_000;
/** Durée d'une boucle : calme pour l'eau des bassins, vive pour les toboggans et les drapeaux. */
const CALM_LOOP_MS = 4_200;
const QUICK_LOOP_MS = 1_000;
const SKY_DEPTH = 90_000;
const BLIMP_SECONDS = 15;
const BLIMP_HEIGHT = 150;
const SPARK_COLORS = [0xe2433b, 0xffc929, 0x4fc3f7, 0x6fdc5a, 0xf0569c, 0xffffff];

/** Taille des panneaux, en pixels CSS par pixel de dessin : la même de près comme de loin. */
const ICON_SCALE = 2;
/** Lumière de chaque temps, posée sur le parc : rouge, vert, bleu, opacité. */
const LIGHTS = { sun: [255, 240, 200, 0], clouds: [40, 60, 90, 0.14], heatwave: [255, 150, 30, 0.16], rain: [24, 44, 84, 0.34] } as const;
/** Le billet : durée de sa descente, puis temps entre deux sauts. */
const FLUTTER_SECONDS = 0.9;
const HOP_SECONDS = 1.5;
/** Place de chaque éclat autour du billet, en pixels de dessin. */
const TWINKLES = [[-30, -8], [22, -16], [32, 6], [-10, 12]];
/** Couleur du contour au sol d'un lieu fermé. */
const ALERT_COLORS = { broken: 0xff3b30, dirty: 0xffc929 };

/** Milieu d'un emplacement, en pixels de dessin. Un bâtiment qui a grandi se regarde de plus haut. */
export function centerOf(model: ModelId, level = 0): [number, number] {
  const { x, y, w, d } = LOTS[model];
  const [cx, cy] = project(x + w / 2, y + d / 2);
  return [cx, cy - playAreaOf(model, level).height * 10];
}

/** Le cadre passe un peu autour de l'emplacement : posé pile au bord, il coupait la bordure et ce qui en dépasse. */
const FRAME_MARGIN = 0.25;
/** Coins du cadre d'un emplacement au sol, avec sa pelouse. */
function cornersOf(model: ModelId): Phaser.Math.Vector2[] {
  const { x, y, w, d } = groundOf(model);
  const [left, back, right, front] = [x - FRAME_MARGIN, y - FRAME_MARGIN, x + w + FRAME_MARGIN, y + d + FRAME_MARGIN];
  return [project(left, back), project(right, back), project(right, front), project(left, front)].map(([px, py]) => new Phaser.Math.Vector2(px, py));
}

/** Affiche le parc. Lit l'état du moteur, ne le change jamais. */
export class ParkScene extends Phaser.Scene {
  readonly crowd = new Crowd();
  /** À donner avant de lancer le jeu. */
  pictures!: Pictures;
  readonly #view: Viewpoint;
  readonly #read: () => DeepReadonly<GameState>;
  readonly #onFrame: (elapsedMs: number) => void;
  #sprites!: Sprites;
  readonly #shown = new Map<ModelId, Shown>();
  readonly #people = new Map<number, Walker>();
  /** Images de ceux qui viennent de disparaître, le temps du fondu. */
  #leaving: Phaser.GameObjects.Image[] = [];
  readonly #free: Phaser.GameObjects.Image[] = [];
  readonly #icons = new Map<ModelId, Phaser.GameObjects.Image>();
  #marker!: Phaser.GameObjects.Graphics;
  #alerts!: Phaser.GameObjects.Graphics;
  #selected: ModelId | null = null;
  #dusk!: Phaser.GameObjects.Rectangle;
  #sparks: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  #blimp: { image: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  /** Avancée du dirigeable, de 0 à 1, ou null s'il n'y en a pas. */
  #flight: number | null = null;
  /** Secondes de feu d'artifice ou d'étincelles encore à jouer, et avant la prochaine gerbe. */
  #party: { kind: "show" | "cleanup"; left: number; wait: number } | null = null;
  /** Le pourboire posé au sol : sa place, et son âge en secondes. */
  #tip: { x: number; y: number; age: number; /** Hauteur au-dessus du sol, en pixels de dessin. */ lift: number; golden: boolean; /** Secondes passées hors de la vue du joueur. */ unseen: number } | null = null;
  /** Pied de chaque arbre, en pixels de dessin. */
  readonly #trees: (readonly [number, number])[] = [];
  #oyster!: { now: Phaser.GameObjects.Image; before: Phaser.GameObjects.Image; key: string; x: number; y: number };
  #oysterGlow!: Phaser.GameObjects.Graphics;
  #tipImage!: Phaser.GameObjects.Image;
  #tipText!: Phaser.GameObjects.Text;
  #tipGlow!: Phaser.GameObjects.Graphics;
  #rain!: Rain;
  #light!: Phaser.GameObjects.Rectangle;
  #tint: number[] = [...LIGHTS.sun];
  #twinkles: Phaser.GameObjects.Image[] = [];
  /** Secondes depuis le ramassage : le montant s'envole. */
  #pickedUp: number | null = null;
  /** Ce point de l'écran, en pixels CSS, montre-t-il le parc et non un menu ? À donner avant de lancer le jeu. */
  isFree: (x: number, y: number) => boolean = () => true;

  constructor(view: Viewpoint, read: () => DeepReadonly<GameState>, onFrame: (elapsedMs: number) => void) {
    super("park");
    this.#view = view;
    this.#read = read;
    this.#onFrame = onFrame;
  }

  create(): void {
    this.#sprites = new Sprites(this.textures, this.pictures);
    const { x, y } = this.#sprites.ground();
    this.#sprites.icons();
    this.add.image(x, y, "ground").setOrigin(0).setDepth(GROUND);
    for (const { id, x: px, y: py } of sceneryPlan()) {
      if (px >= OYSTER_SPOT.x && px < OYSTER_SPOT.x + OYSTER_SPOT.w && py >= OYSTER_SPOT.y && py < OYSTER_SPOT.y + OYSTER_SPOT.d) continue;
      this.#put(this.#sprites.prop(id), px, py);
      if (/palm|tree|pine|birch|oak/i.test(id)) this.#trees.push(project(px + 0.5, py + 0.5));
    }
    this.#prepareOyster();
    this.#marker = this.add.graphics().setDepth(GROUND + 9_000);
    this.#alerts = this.add.graphics().setDepth(GROUND + 9_001);
    for (const model of PLACES) {
      const [cx, cy] = centerOf(model);
      this.#icons.set(model, this.add.image(cx, cy, "icons", "buy").setOrigin(0.5, 1).setDepth(ICONS_DEPTH).setVisible(false));
    }
    this.#light = this.add.rectangle(0, 0, 9_000, 9_000, 0).setDepth(SKY_DEPTH + 1).setAlpha(0);
    this.#rain = new Rain(this, this.#view, { puddles: GROUND + 50, drops: SKY_DEPTH + 2 });
    this.#tipGlow = this.add.graphics().setDepth(ICONS_DEPTH + 2);
    this.#tipImage = this.add.image(0, 0, "icons", "tip").setDepth(ICONS_DEPTH + 3).setVisible(false);
    this.#twinkles = TWINKLES.map(() => this.add.image(0, 0, "icons", "twinkle").setDepth(ICONS_DEPTH + 4).setVisible(false));
    this.#tipText = this.add
      .text(0, 0, "", { fontFamily: '"Jersey 15"', fontSize: 22 * this.#view.ratio, color: "#ffe58a", stroke: "#23304a", strokeThickness: 6 * this.#view.ratio })
      .setOrigin(0.5, 1)
      .setDepth(ICONS_DEPTH + 4)
      .setVisible(false);
    this.#prepareSky();
    this.#syncPlaces();
    this.settle();
  }

  /** À l'ouverture d'une partie en cours, le parc est déjà animé. */
  settle(): void {
    this.crowd.settle(demandOf(this.#read()));
  }

  #put(pieces: readonly Piece[], x: number, y: number): Omit<Shown, "tier" | "pieces"> {
    const [ox, oy] = project(x, y);
    const animated: Shown["animated"] = [];
    const images = pieces.flatMap((piece, i) => {
      const image = this.add.image(ox + piece.x, oy + piece.y, ...piece.frames[0]!).setOrigin(0);
      image.setDepth(piece.row === null ? GROUND + 100 + x + y + i * 0.001 : x + y + piece.row + 0.5 + i * 0.001);
      if (piece.frames.length === 1) return [image];
      const next = this.add.image(image.x, image.y, ...piece.frames[1]!).setOrigin(0).setDepth(image.depth + 0.0005).setAlpha(0);
      animated.push({ image, next, frames: piece.frames, calm: piece.calm, at: 0 });
      return [image, next];
    });
    return { images, animated };
  }

  override update(time: number, delta: number): void {
    this.#onFrame(delta);
    const state = this.#read();
    const paused = state.clock.phase === "open" && state.clock.speed === 0;
    const seconds = Math.min(delta, 100) / 1000;
    this.#syncPlaces();
    if (!paused) this.crowd.step(seconds, demandOf(state));
    this.#drawPeople(Math.min(delta, 100) / 1000);
    this.#drawIcons(state, time);
    this.#drawTip(state, time, Math.min(delta, 100) / 1000);
    this.#drawOyster(state, time, Math.min(delta, 100) / 1000);
    this.#animateWater(time);
    this.#showWeather(currentWeatherOf(state), Math.min(delta, 100) / 1000);
    this.#animateSky(state, paused ? 0 : seconds);
    this.#view.step(seconds);
    const camera = this.cameras.main;
    camera.setOrigin(0, 0).setZoom(this.#view.zoom).setScroll(...(this.#view.corner as [number, number]));
  }

  #syncPlaces(): void {
    const { buildings } = this.#read();
    for (const model of PLACES) {
      const building = buildings.find((item) => item.model === model);
      const tier = building ? tierOf(building.level) : null;
      const shown = this.#shown.get(model);
      if (shown && shown.tier === tier) continue;
      for (const image of shown?.images ?? []) image.destroy();
      const pieces = tier === null ? this.#sprites.emptyLot(model) : this.#sprites.place(model, tier);
      this.#shown.set(model, { tier, pieces, ...this.#put(pieces, LOTS[model].x, LOTS[model].y) });
    }
  }

  /** Personne ne disparaît d'un coup : on s'efface sur place, et on apparaît de même là où l'on va. */
  #drawPeople(seconds: number): void {
    const present = new Set<number>();
    // Au pixel d'écran près, et non au pixel de dessin : les nageurs lents avancent sans à-coups.
    const { zoom } = this.#view;
    const snap = (value: number) => Math.round(value * zoom) / zoom;
    for (const person of this.crowd.people) {
      if (!person.visible) continue;
      present.add(person.id);
      let walker = this.#people.get(person.id);
      if (walker) {
        walker.since = walker.doing === person.doing ? walker.since + 1 : 0;
        walker.doing = person.doing;
      }
      // La place change à l'image où l'activité change, ou à la suivante. Une descente rapide n'est pas un saut.
      if (walker && walker.since < 2 && Math.hypot(person.x - walker.x, person.y - walker.y) > JUMP) {
        this.#leaving.push(walker.image);
        walker = undefined;
      }
      if (!walker) {
        walker = { image: (this.#free.pop() ?? this.add.image(0, 0, "icons")).setOrigin(0.5, 1).setVisible(true).setAlpha(0), x: 0, y: 0, doing: person.doing, since: 2 };
        this.#people.set(person.id, walker);
      }
      const { image } = walker;
      [walker.x, walker.y] = [person.x, person.y];
      const [x, y] = project(person.x, person.y, person.z);
      image.setPosition(snap(x), snap(y) + 1).setTexture(...this.#sprites.personAt(personFrame(person.look, person.pose))).setFlipX(person.dx < 0).setDepth(depthOf(person));
      if (image.alpha < 1) image.setAlpha(Math.min(1, image.alpha + seconds / FADE_IN_SECONDS));
    }
    for (const [id, { image }] of this.#people) {
      if (present.has(id)) continue;
      this.#people.delete(id);
      this.#leaving.push(image);
    }
    this.#leaving = this.#leaving.filter((image) => {
      image.setAlpha(Math.max(0, image.alpha - seconds / FADE_OUT_SECONDS));
      if (image.alpha > 0) return true;
      this.#free.push(image.setVisible(false));
      return false;
    });
  }

  /** Un panneau au-dessus de ce qui demande le joueur : panne, saleté, ou achat possible. Un lieu fermé a aussi un contour qui bat au sol. */
  #drawIcons({ buildings, finance }: DeepReadonly<GameState>, time: number): void {
    const { zoom, ratio } = this.#view;
    const pixel = ratio / zoom;
    const wave = (Math.sin(time / 260) + 1) / 2;
    this.#alerts.clear();
    for (const model of PLACES) {
      const image = this.#icons.get(model)!;
      const building = buildings.find((item) => item.model === model);
      const icon: IconId | null = building ? closureOf(building) : priceOf(model) <= finance.cashCents ? "buy" : null;
      image.setVisible(icon !== null);
      if (!icon) continue;
      const lift = Math.round(wave * (building ? 8 : 3) * ratio) / zoom;
      image.setFrame(icon).setScale(ICON_SCALE * pixel).setY(centerOf(model, building?.level)[1] - lift).setDepth(ICONS_DEPTH + (building ? 1 : 0));
      if (icon === "buy") continue;
      this.#alerts.lineStyle(9 * pixel, 0x23304a, 0.9).strokePoints(cornersOf(model), true, true);
      this.#alerts.lineStyle(5 * pixel, ALERT_COLORS[icon], 1).strokePoints(cornersOf(model), true, true);
      this.#alerts.fillStyle(ALERT_COLORS[icon], 0.12 + 0.28 * wave).fillPoints(cornersOf(model), true);
    }
  }

  /** Un visiteur pose le pourboire à ses pieds, là où le joueur regarde. Null si aucune allée n'est en vue : il attend. */
  #dropSpot(): [number, number] | null {
    const { zoom, ratio, corner, width, height } = this.#view;
    const middle = this.#view.toWorld(width / ratio / 2, height / ratio / 2);
    const clear = ([wx, wy]: readonly [number, number]) => {
      const [cx, cy] = [((wx - corner[0]) * zoom) / ratio, ((wy - corner[1]) * zoom) / ratio];
      const size = Math.min(2, zoom / ratio);
      return [[0, 0], [-40, 0], [40, 0], [0, -60], [0, 24]].every(([dx = 0, dy = 0]) => this.isFree(cx + dx * size, cy + dy * size));
    };
    const far = ([x, y]: readonly [number, number]) => Math.hypot(x - middle[0], y - middle[1]);
    const walkers = this.crowd.people.filter(({ doing, visible }) => visible && doing.kind === "walk").map(({ x, y }) => project(x, y) as [number, number]).filter(clear);
    // De préférence un visiteur qui n'est caché ni par une attraction, ni par un arbre.
    const some = Phaser.Utils.Array.Shuffle(walkers).slice(0, 20);
    const giver = some.find(([x, y]) => this.pick(x, y) === null && !this.#trees.some(([left, top]) => Math.abs(left - x) < 34 && top > y && top - y < 80)) ?? some[0];
    if (giver) return giver;
    const tiles = PATH_TILES.map(({ x, y }) => project(x + 0.5, y + 0.5) as [number, number]).filter(clear);
    return tiles.sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /** Le billet fait partie du décor : il grandit et rétrécit avec le parc. Seul le montant garde une taille minimum. */
  #drawTip({ tips }: DeepReadonly<GameState>, time: number, seconds: number): void {
    const { zoom, ratio } = this.#view;
    const letters = Math.max(1 / ratio, 0.7 / zoom);
    const snap = (value: number) => Math.round(value * zoom) / zoom;
    this.#tipGlow.clear();
    for (const star of this.#twinkles) star.setVisible(false);
    if (this.#pickedUp !== null && this.#tip) {
      this.#pickedUp += seconds;
      const gone = this.#pickedUp / 1.1;
      this.#tipImage.setVisible(false);
      this.#tipText.setPosition(snap(this.#tip.x), snap(this.#tip.y - ((this.#tip.golden ? 48 : 30) + 46 * gone))).setAlpha(Math.min(1, 2 - 2 * gone)).setScale(letters);
      if (gone < 1) return;
      this.#pickedUp = this.#tip = null;
    }
    const { offered } = tips;
    if (!offered) this.#tip = null;
    else if (!this.#tip) {
      const spot = this.#dropSpot();
      if (spot) this.#tip = { x: spot[0], y: spot[1], age: 0, lift: 0, golden: offered.golden, unseen: 0 };
    }
    this.#tipImage.setVisible(this.#tip !== null);
    this.#tipText.setVisible(this.#tip !== null);
    if (!offered || !this.#tip) return;
    this.#tipText.setText(`+${formatEuros(offered.cents)}`);
    const tip = this.#tip;
    tip.age += seconds;
    // Un billet doré attend sans limite : si le joueur est parti regarder ailleurs, il le rejoint.
    const [left, top] = this.#view.corner;
    if (tip.golden) tip.unseen = this.isFree(((tip.x - left) * zoom) / ratio, ((tip.y - top) * zoom) / ratio) ? 0 : tip.unseen + seconds;
    if (tip.unseen > 8) this.#tip = null;
    this.#tipImage.setFrame(tip.golden ? "goldenTip" : "tip");
    const last = !offered.golden && offered.ticksLeft < TICKS_PER_DAY;
    const alpha = last ? 0.7 + 0.3 * Math.sin(time / 200) : 1;
    // Il descend en se balançant, comme une feuille, puis saute sur place à intervalles réguliers.
    const fall = Math.min(1, tip.age / FLUTTER_SECONDS);
    const landed = Math.max(0, tip.age - FLUTTER_SECONDS) / HOP_SECONDS;
    const beat = landed % 1;
    const jump = Math.min(1, beat / 0.4);
    const hop = 4 * jump * (1 - jump);
    // Écrasé juste après chaque chute, puis de retour à sa forme.
    const squash = beat > 0.4 && landed > 0 ? Math.exp(-(beat - 0.4) * 14) * Math.cos((beat - 0.4) * 34) : 0;
    const lift = (1 - fall) * 90 + hop * 20;
    tip.lift = lift;
    const sway = Math.sin(fall * Math.PI * 3) * (1 - fall) * 26;
    this.#tipGlow.fillStyle(0x23304a, 0.35 * fall * (1 - 0.5 * hop)).fillEllipse(tip.x, tip.y + 4, 58 - 14 * hop, 28 - 7 * hop);
    if (fall === 1) {
      // Une onde dorée part à chaque atterrissage.
      const spread = (beat + 0.6) % 1;
      const wide = tip.golden ? 90 : 60;
      this.#tipGlow.fillStyle(0xffe58a, 0.3 * (1 - spread)).fillEllipse(tip.x, tip.y, wide + 70 * spread, wide / 2 + 35 * spread);
      this.#tipGlow.lineStyle(5 - 3 * spread, 0xffc929, 1 - spread).strokeEllipse(tip.x, tip.y, wide + 70 * spread, wide / 2 + 35 * spread);
    }
    const y = tip.y - lift;
    this.#tipImage.setPosition(snap(tip.x + sway), snap(y)).setScale(ICON_SCALE * (1 + 0.14 * squash), ICON_SCALE * (1 - 0.2 * squash + 0.08 * hop)).setAlpha(alpha);
    this.#tipText.setPosition(snap(tip.x), snap(tip.y - (26 + lift * 0.8 + (tip.golden ? 18 : 0)))).setScale((1 + 0.12 * hop) * letters).setAlpha(fall);
    this.#twinkles.forEach((star, i) => {
      // Chaque éclat grandit et disparaît à son tour, autour du billet.
      const turn = time / 1_400 + i / this.#twinkles.length;
      const [dx = 0, dy = 0] = TWINKLES[i]!;
      const shine = Math.max(0, Math.sin((turn % 1) * Math.PI * 2));
      star.setVisible(fall === 1).setPosition(snap(tip.x + dx), snap(y + dy)).setScale(ICON_SCALE * shine);
    });
  }

  /** Le doigt touche-t-il le billet ? De loin, la zone reste assez large pour un doigt. */
  touchesTip(wx: number, wy: number): boolean {
    if (!this.#tip || this.#pickedUp !== null) return false;
    const size = Math.max(1, (0.65 * this.#view.ratio) / this.#view.zoom);
    return Math.abs(wx - this.#tip.x) <= 40 * size && wy <= this.#tip.y + 22 * size && wy >= this.#tip.y - (50 + this.#tip.lift) * size;
  }

  #prepareOyster(): void {
    const { x, y, w, d } = OYSTER_SPOT;
    const [cx, cy] = project(x + w / 2, y + d / 2);
    this.#oysterGlow = this.add.graphics().setDepth(x + y + 0.4);
    const image = () => this.add.image(cx, cy + OYSTER_HEIGHT * 0.36, "icons").setOrigin(0.5, 1).setDepth(x + y + 1);
    this.#oyster = { now: image(), before: image().setAlpha(0), key: "", x: cx, y: cy };
  }

  /** L'huître près de l'entrée. Elle s'ouvre en fondu, et un halo calme l'entoure quand la perle est mûre. */
  #drawOyster(state: DeepReadonly<GameState>, time: number, seconds: number): void {
    const oyster = this.#oyster;
    const look = lookOf(state);
    const key = oysterKey(look);
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawOyster(look));
    if (oyster.key !== key) {
      if (oyster.key) oyster.before.setTexture(oyster.key).setAlpha(1);
      oyster.now.setTexture(key).setAlpha(oyster.key ? 0 : 1);
      oyster.key = key;
    }
    // L'ancienne image reste pleine dessous, puis s'efface : jamais de trou pendant le fondu.
    if (oyster.now.alpha < 1) oyster.now.setAlpha(Math.min(1, oyster.now.alpha + 2 * seconds));
    else if (oyster.before.alpha > 0) oyster.before.setAlpha(Math.max(0, oyster.before.alpha - 3 * seconds));
    this.#oysterGlow.clear();
    if (look.stage !== "ripe") return;
    const wave = (Math.sin(time / 900) + 1) / 2;
    for (const [i, alpha] of [0.16, 0.2, 0.26].entries()) this.#oysterGlow.fillStyle(0xffe58a, alpha).fillEllipse(oyster.x, oyster.y + 9, 184 - 28 * i + 12 * wave, 92 - 14 * i + 6 * wave);
  }

  /** De loin, la zone reste assez large pour un doigt. */
  touchesOyster(wx: number, wy: number): boolean {
    if (!this.#read().variables.pearls) return false;
    const size = Math.max(1, (0.65 * this.#view.ratio) / this.#view.zoom);
    return Math.abs(wx - this.#oyster.x) <= (OYSTER_WIDTH / 2) * size && Math.abs(wy - (this.#oyster.y - OYSTER_HEIGHT * 0.14)) <= (OYSTER_HEIGHT / 2) * size;
  }

  pickUpTip(): void {
    if (!this.#tip) return;
    this.#pickedUp = 0;
    for (let i = 0; i < 2; i++) this.#burst(this.#tip.x, this.#tip.y - 6, this.#tip.golden ? 60 : 14);
  }

  #animateWater(time: number): void {
    for (const { animated } of this.#shown.values()) {
      for (const item of animated) {
        const { frames } = item;
        const place = (time / (item.calm ? CALM_LOOP_MS : QUICK_LOOP_MS)) * frames.length;
        const at = Math.floor(place) % frames.length;
        if (at !== item.at) {
          item.at = at;
          item.image.setTexture(...frames[at]!);
          item.next.setTexture(...frames[(at + 1) % frames.length]!);
        }
        item.next.setAlpha(place % 1);
      }
    }
  }

  /** La lumière change doucement, sous les panneaux et le pourboire qui restent bien visibles. */
  #showWeather(weather: WeatherId, seconds: number): void {
    const share = 1 - Math.exp(-seconds * 2.5);
    const goal = LIGHTS[weather];
    this.#tint = this.#tint.map((value, i) => value + (goal[i]! - value) * share);
    const [r = 0, g = 0, b = 0, alpha = 0] = this.#tint;
    this.#light.setFillStyle(Phaser.Display.Color.GetColor(r, g, b)).setAlpha(alpha);
    this.#rain.step(seconds, weather === "rain");
  }

  #prepareSky(): void {
    const spark = document.createElement("canvas");
    spark.width = spark.height = 4;
    const context = spark.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 4, 4);
    this.textures.addCanvas("spark", spark);
    this.#sparks = SPARK_COLORS.map((tint) =>
      this.add
        .particles(0, 0, "spark", { speed: { min: 25, max: 130 }, lifespan: { min: 700, max: 1500 }, gravityY: 70, scale: { start: 1, end: 0.35 }, tint, emitting: false })
        .setDepth(SKY_DEPTH + 10),
    );
    // Pendant le spectacle, la lumière baisse pour laisser voir le feu d'artifice.
    this.#dusk = this.add.rectangle(0, 0, 9_000, 9_000, 0x101a4a).setDepth(SKY_DEPTH + 5).setAlpha(0);
    this.#blimp = this.#sprites.blimp().map((piece) => {
      const image = this.add.image(0, 0, ...piece.frames[0]!).setOrigin(0).setVisible(false);
      // L'ombre reste au sol, le reste vole.
      const onGround = piece.row === null;
      image.setDepth(onGround ? SKY_DEPTH - 1 : SKY_DEPTH + piece.row!);
      return { image, x: piece.x, y: piece.y - (onGround ? 0 : BLIMP_HEIGHT) };
    });
  }

  #burst(x: number, y: number, count: number): void {
    this.#sparks[Math.floor(Math.random() * this.#sparks.length)]!.explode(count, x, y);
  }

  /** Confettis sur un achat ou une amélioration. */
  celebrate(model: ModelId): void {
    const [x, y] = centerOf(model);
    for (let i = 0; i < 4; i++) this.#burst(x + (Math.random() - 0.5) * 50, y - Math.random() * 30, 12);
  }

  /** Une journée ne dure que quelques secondes : l'animation se voit au moins le temps de la regarder. */
  startAnimation(kind: AnimationId): void {
    if (kind === "advertising") this.#flight ??= 0;
    else this.#party = { kind, left: kind === "show" ? 10 : 4, wait: 0 };
  }

  #animateSky(state: DeepReadonly<GameState>, seconds: number): void {
    if (this.#flight !== null) {
      this.#flight += seconds / BLIMP_SECONDS;
      if (this.#flight >= 1) this.#flight = state.animations.running?.kind === "advertising" ? 0 : null;
      const along = this.#flight ?? 0;
      const [x, y] = project(-6 + along * 42, 21 - along * 3);
      const sway = Math.round(Math.sin(along * 40) * 3);
      for (const part of this.#blimp) part.image.setVisible(this.#flight !== null).setPosition(Math.round(x) + part.x, Math.round(y) + part.y + sway);
    }
    const party = this.#party;
    const dark = party?.kind === "show" ? 0.5 : 0;
    this.#dusk.setAlpha(this.#dusk.alpha + (dark - this.#dusk.alpha) * (1 - Math.exp(-seconds * 3)));
    if (!party) return;
    party.left -= seconds;
    party.wait -= seconds;
    if (party.left <= 0) this.#party = null;
    else if (party.wait <= 0 && seconds > 0) {
      if (party.kind === "show") {
        const { width, height, zoom, corner } = this.#view;
        party.wait = 0.25 + Math.random() * 0.3;
        this.#burst(corner[0] + (width / zoom) * (0.15 + Math.random() * 0.7), corner[1] + (height / zoom) * (0.25 + Math.random() * 0.4), 70);
      } else {
        party.wait = 0.12;
        const { model } = state.buildings[Math.floor(Math.random() * state.buildings.length)] ?? {};
        if (!model) return;
        const { x, y, w, d } = LOTS[model];
        const [px, py] = project(x + Math.random() * w, y + Math.random() * d, 0.4);
        this.#sparks.at(-1)!.explode(7, px, py);
      }
    }
  }

  select(model: ModelId | null): void {
    this.#selected = model;
    this.#marker.clear();
    if (!this.#selected) return;
    this.#marker.lineStyle(3, 0xffffff, 1).strokePoints(cornersOf(this.#selected), true, true);
  }

  /** L'emplacement sous un point du dessin : d'abord son panneau, puis ce qui dépasse le plus vers l'avant. */
  pick(wx: number, wy: number): ModelId | null {
    const signs = [...this.#icons].filter(([, image]) => image.visible && image.getBounds().contains(wx, wy));
    const sign = signs.sort(([, a], [, b]) => b.depth - a.depth)[0];
    if (sign) return sign[0];
    let found: ModelId | null = null;
    let front = -Infinity;
    for (const [model, { tier, pieces }] of this.#shown) {
      const { x, y, w, d } = LOTS[model];
      if (tier === null || x + y + w + d <= front) continue;
      const [ox, oy] = project(x, y);
      const touched = pieces.some((piece) => {
        if (piece.row === null || piece.frames.length > 1) return false;
        const alpha = this.textures.getPixelAlpha(Math.floor(wx - ox - piece.x), Math.floor(wy - oy - piece.y), ...piece.frames[0]!);
        return alpha !== null && alpha > 200;
      });
      if (touched) [found, front] = [model, x + y + w + d];
    }
    const [tx, ty] = unproject(wx, wy);
    return found ?? lotAt(tx, ty);
  }
}

function depthOf({ x, y, doing }: Person): number {
  const inner = (((x % 1) + (y % 1)) / 2) * 0.3;
  const riding = doing.kind === "use" && doing.path !== null;
  const resting = doing.kind === "use" && doing.spot[2] > 0;
  return Math.floor(x) + Math.floor(y) + (riding || resting ? 1.1 : 0.1) + inner;
}
