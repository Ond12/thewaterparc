import type { ModelId } from "../core/catalog.ts";
import data from "../game/assets/atlas.json";
import { project } from "../game/art/geometry.ts";
import type { Atlas, BakedPiece } from "../game/atlas.ts";
import { GROWTH, LOTS } from "../game/layout.ts";
import type { Pictures } from "./recolor.ts";
import { STAGES } from "./stages.ts";

const atlas = data as unknown as Atlas;
/** Bande de terrain gardée autour de l'emplacement, en cases, et épaisseur du socle, en pixels de dessin. */
const MARGIN = 0.8;
const EARTH = 16;
/** Mêmes durées de boucle que dans le parc (game/scene.ts). */
const CALM_LOOP_MS = 4_200;
const QUICK_LOOP_MS = 1_000;

/** Les morceaux dans l'ordre où le parc les superpose : le sol, puis du fond vers l'avant. `stage` : 0 pour l'emplacement libre. */
export function piecesOf(model: ModelId, stage: number): BakedPiece[] {
  const key = stage === 0 ? `lot-${LOTS[model].w}-${LOTS[model].d}` : `${model}-${stage - 1}`;
  const pieces = atlas.sprites[key];
  if (!pieces) throw new Error(`Dessin absent : ${key}`);
  return [...pieces].sort((a, b) => (a.row ?? -Infinity) - (b.row ?? -Infinity) || 0);
}

/** Le socle, pelouse comprise : gauche, droite, fond, avant. L'origine est le coin de l'emplacement. */
function standOf(model: ModelId): { x0: number; x1: number; y0: number; y1: number } {
  const { w, d } = LOTS[model];
  const { left, right, back } = GROWTH[model];
  return { x0: -left - MARGIN, x1: w + right + MARGIN, y0: -back - MARGIN, y1: d + MARGIN };
}

type Frame = { left: number; top: number; width: number; height: number };
const known = new Map<ModelId, Frame>();
/** Cadre du dessin, en pixels, autour du coin de l'emplacement. Le même à toutes les étapes, pour comparer sans que rien ne bouge. */
export function frameOf(model: ModelId): Frame {
  const found = known.get(model);
  if (found) return found;
  const { x0, x1, y0, y1 } = standOf(model);
  let [left] = project(x0, y1);
  let [right] = project(x1, y0);
  let [, top] = project(x0, y0);
  const [, front] = project(x1, y1);
  let bottom = front + EARTH;
  for (const stage of STAGES.keys()) {
    for (const { frames, x, y, row } of piecesOf(model, stage)) {
      // Le sol est coupé au bord du socle.
      if (row === null) continue;
      for (const frame of frames) {
        const [, , , width = 0, height = 0] = atlas.images[frame]!;
        [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + width), Math.max(bottom, y + height)];
      }
    }
  }
  [left, top] = [Math.floor(left), Math.floor(top)];
  const frame = { left, top, width: Math.ceil(right) - left, height: Math.ceil(bottom) - top };
  known.set(model, frame);
  return frame;
}

/** Ne dessine plus que sur le dessus du socle : ni terrain, ni ombre à côté. */
function clipToTop(context: CanvasRenderingContext2D, model: ModelId): void {
  const { x0, x1, y0, y1 } = standOf(model);
  context.beginPath();
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) context.lineTo(...project(x, y));
  context.clip();
}

export class Painter {
  readonly #pictures: Pictures;
  readonly #stages = new Map<string, { pieces: BakedPiece[]; sheets: number[] }>();
  readonly #bases = new Map<ModelId, HTMLCanvasElement>();
  readonly #sheet = document.createElement("canvas");

  constructor(pictures: Pictures) {
    this.#pictures = pictures;
  }

  /** Le morceau de parc sous l'emplacement, posé sur un socle de terre. */
  #base(model: ModelId): HTMLCanvasElement | null {
    const known = this.#bases.get(model);
    if (known) return known;
    const ground = this.#pictures.ground();
    if (!ground) return null;
    const { x, y } = LOTS[model];
    const { x0, x1, y0, y1 } = standOf(model);
    const { left, top, width, height } = frameOf(model);
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [width, height];
    const context = canvas.getContext("2d")!;
    context.translate(-left, -top);
    const [b, c, e] = [project(x1, y0), project(x1, y1), project(x0, y1)];
    const fill = (color: string, points: (readonly [number, number])[]) => {
      context.fillStyle = color;
      context.beginPath();
      for (const point of points) context.lineTo(...point);
      context.fill();
    };
    const [light, dark] = this.#pictures.earth();
    const under = ([px, py]: readonly [number, number]) => [px, py + EARTH] as const;
    fill(light, [e, c, under(c), under(e)]);
    fill(dark, [c, b, under(b), under(c)]);
    clipToTop(context, model);
    const [ox, oy] = project(x, y);
    context.drawImage(ground, atlas.ground.x - ox, atlas.ground.y - oy);
    this.#bases.set(model, canvas);
    return canvas;
  }

  /** Dessine une étape à taille réelle, sur une feuille réutilisée à chaque appel. `null` tant que ses images s'ouvrent. */
  paint(model: ModelId, stage: number, time: number): HTMLCanvasElement | null {
    const key = `${model}-${stage}`;
    let known = this.#stages.get(key);
    if (!known) {
      const pieces = piecesOf(model, stage);
      known = { pieces, sheets: [...new Set(pieces.flatMap(({ frames }) => frames.map((frame) => atlas.images[frame]![0]!)))] };
      this.#stages.set(key, known);
    }
    const { pieces } = known;
    const base = this.#base(model);
    const sheets = new Map(known.sheets.map((sheet) => [sheet, this.#pictures.sheet(sheet)]));
    if (!base || [...sheets.values()].includes(null)) return null;
    const { left, top, width, height } = frameOf(model);
    // Changer la taille efface aussi la feuille.
    [this.#sheet.width, this.#sheet.height] = [width, height];
    const context = this.#sheet.getContext("2d")!;
    context.drawImage(base, 0, 0);
    const put = (image: number, piece: BakedPiece, alpha: number) => {
      const [sheet = 0, x = 0, y = 0, w = 0, h = 0] = atlas.images[image]!;
      context.globalAlpha = alpha;
      context.drawImage(sheets.get(sheet)!, x, y, w, h, piece.x, piece.y, w, h);
    };
    context.save();
    context.translate(-left, -top);
    clipToTop(context, model);
    let onGround = true;
    for (const piece of pieces) {
      const { frames, calm } = piece;
      if (onGround && piece.row !== null) {
        onGround = false;
        context.restore();
        context.translate(-left, -top);
      }
      const place = frames.length === 1 ? 0 : (time / (calm ? CALM_LOOP_MS : QUICK_LOOP_MS)) * frames.length;
      const at = Math.floor(place) % frames.length;
      put(frames[at]!, piece, 1);
      // L'image suivante apparaît en fondu, comme dans le parc.
      if (frames.length > 1) put(frames[(at + 1) % frames.length]!, piece, place % 1);
    }
    context.globalAlpha = 1;
    return this.#sheet;
  }
}
