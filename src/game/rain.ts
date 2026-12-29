import type * as Phaser from "phaser";
import type { Viewpoint } from "./camera.ts";
import { noise, project } from "./art/geometry.ts";
import { PATH_TILES } from "./layout.ts";

type Drop = { image: Phaser.GameObjects.Image; near: boolean; x: number; y: number; /** Avancée de la chute, de 0 à 1. */ fall: number; speed: number };
type Splash = { x: number; y: number; age: number; size: number; /** Côté où saute la gouttelette. */ side: number };
type Depths = { puddles: number; drops: number };

/** Un pas de côté pour quatre vers le bas : la pente du dessin et celle de la chute sont les mêmes. */
const SLANT = 1 / 4;
const STREAK = { width: 5, height: 22 };
/** Longueur de la chute visible, en pixels CSS. */
const FALL = 380;
const SPLASH_SECONDS = 0.42;
/** Pixels CSS carrés d'écran par goutte, et nombre maximum de gouttes. */
const AREA_PER_DROP = 800;
const MAX_DROPS = 700;
const PUDDLES = { width: 44, height: 22, kinds: 3 };

function streak(near: boolean): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement("canvas"), STREAK);
  const context = canvas.getContext("2d")!;
  for (let y = 0; y < STREAK.height; y++) {
    const strength = ((y + 1) / STREAK.height) ** 0.8;
    context.fillStyle = near ? `rgb(232 246 255 / ${0.85 * strength})` : `rgb(222 240 255 / ${0.6 * strength})`;
    context.fillRect(STREAK.width - 1 - Math.floor(y * SLANT), y, 1, 1);
  }
  return canvas;
}

/** Une flaque en pixels, avec le reflet du ciel. */
function puddle(kind: number): HTMLCanvasElement {
  const { width, height } = PUDDLES;
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d")!;
  const inside = (x: number, y: number) => {
    const [dx, dy] = [(x - width / 2) / (width / 2), (y - height / 2) / (height / 2)];
    const angle = Math.atan2(dy, dx);
    return Math.hypot(dx, dy) < 0.72 + 0.16 * Math.sin(angle * 3 + kind * 2.1) + 0.1 * Math.sin(angle * 5 + kind);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x, y - 1) || !inside(x - 1, y);
      const shine = (x + 2 * y + kind * 9) % 34 < 5;
      context.fillStyle = edge ? "rgb(60 92 130 / 0.8)" : shine ? "rgb(240 250 255 / 0.95)" : "rgb(138 196 236 / 0.8)";
      context.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

/** La pluie : des gouttes qui tombent jusqu'au sol, s'y écrasent, et des flaques qui se forment dans les allées. */
export class Rain {
  readonly #scene: Phaser.Scene;
  readonly #view: Viewpoint;
  readonly #depths: Depths;
  readonly #still: boolean;
  readonly #puddles: Phaser.GameObjects.Image[] = [];
  readonly #splashes: Phaser.GameObjects.Graphics;
  #drops: Drop[] = [];
  #marks: Splash[] = [];
  /** De 0 à 1 : la pluie arrive et repart doucement. Les flaques sèchent plus lentement. */
  #strength = 0;
  #wet = 0;

  /** `still` : sans gouttes en mouvement, pour qui préfère moins d'animations. */
  constructor(scene: Phaser.Scene, view: Viewpoint, depths: Depths, still: boolean) {
    this.#scene = scene;
    this.#view = view;
    this.#depths = depths;
    this.#still = still;
    scene.textures.addCanvas("rain-near", streak(true));
    scene.textures.addCanvas("rain-far", streak(false));
    for (let kind = 0; kind < PUDDLES.kinds; kind++) scene.textures.addCanvas(`puddle-${kind}`, puddle(kind));
    this.#splashes = scene.add.graphics().setDepth(depths.drops);
    for (const { x, y } of PATH_TILES) {
      const luck = noise(x + 5.7, y + 2.3);
      if (luck > 0.13) continue;
      const [px, py] = project(x + 0.5, y + 0.5);
      this.#puddles.push(scene.add.image(Math.round(px), Math.round(py), `puddle-${Math.floor(luck * 1_000) % PUDDLES.kinds}`).setDepth(depths.puddles).setVisible(false));
    }
  }

  step(seconds: number, raining: boolean): void {
    const toward = (value: number, up: number, down: number) => Math.min(1, Math.max(0, value + (raining ? seconds / up : -seconds / down)));
    this.#strength = toward(this.#strength, 1.2, 0.8);
    this.#wet = toward(this.#wet, 4, 9);
    for (const image of this.#puddles) image.setVisible(this.#wet > 0).setAlpha(this.#wet);
    if (!this.#still) this.#fall(seconds);
  }

  #fall(seconds: number): void {
    const { width, height, zoom, ratio } = this.#view;
    const wanted = this.#strength === 0 ? 0 : Math.min(MAX_DROPS, Math.round((width * height) / ratio ** 2 / AREA_PER_DROP));
    while (this.#drops.length > wanted) this.#drops.pop()!.image.destroy();
    while (this.#drops.length < wanted) {
      const near = this.#drops.length % 3 === 0;
      const image = this.#scene.add.image(0, 0, near ? "rain-near" : "rain-far").setOrigin(0, 1).setDepth(this.#depths.drops + (near ? 1 : 0));
      const drop: Drop = { image, near, x: 0, y: 0, fall: Math.random(), speed: 0 };
      this.#aim(drop);
      this.#drops.push(drop);
    }
    const pixel = ratio / zoom;
    for (const drop of this.#drops) {
      drop.fall += seconds * drop.speed;
      if (drop.fall >= 1) {
        // Au loin, une goutte sur trois laisse une trace : assez pour voir la pluie toucher le sol.
        if (drop.near || Math.random() < 0.33) this.#marks.push({ x: drop.x, y: drop.y, age: 0, size: drop.near ? 1 : 0.65, side: Math.random() * 2 - 1 });
        this.#aim(drop);
        drop.fall %= 1;
      }
      const left = (1 - drop.fall) * FALL * pixel;
      drop.image
        .setPosition(drop.x + left * SLANT, drop.y - left)
        .setScale((drop.near ? 1.5 : 1) * pixel)
        .setAlpha(this.#strength * Math.min(1, drop.fall * 5));
    }
    this.#splash(seconds, pixel);
  }

  /** Choisit où la goutte touchera le sol, dans ce qui est à l'écran. */
  #aim(drop: Drop): void {
    const { width, height, zoom, corner } = this.#view;
    drop.x = corner[0] + ((Math.random() * 1.1 - 0.05) * width) / zoom;
    drop.y = corner[1] + ((Math.random() * 1.15) * height) / zoom;
    drop.speed = (drop.near ? 2.3 : 1.7) * (0.9 + Math.random() * 0.2);
  }

  /** Au sol : un rond qui s'élargit et une gouttelette qui rebondit. */
  #splash(seconds: number, pixel: number): void {
    const art = this.#splashes.clear();
    for (const mark of this.#marks) mark.age += seconds / SPLASH_SECONDS;
    this.#marks = this.#marks.filter(({ age }) => age < 1);
    for (const { x, y, age, size, side } of this.#marks) {
      const alpha = (1 - age) * this.#strength;
      const wide = (4 + 16 * age ** 0.6) * size * pixel;
      art.lineStyle(1.5 * size * pixel, 0xe8f6ff, 0.6 * alpha).strokeEllipse(x, y, wide, wide / 2, 16);
      if (size < 1) continue;
      const hop = 4 * age * (1 - age) * 8 * pixel;
      art.fillStyle(0xffffff, 0.9 * alpha);
      art.fillRect(x + side * 10 * age * pixel - pixel, y - hop - pixel, 2 * pixel, 2 * pixel);
    }
  }
}
