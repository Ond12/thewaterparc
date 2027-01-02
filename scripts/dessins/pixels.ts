/** Réduction à la palette commune, puis découpage en morceaux fixes et morceaux qui bougent. */
import type { Picture, Slice } from "../../src/game/art/baker.ts";
import type { BakedPiece } from "../../src/game/atlas.ts";

export type Lab = [number, number, number];
const linear = Float64Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
export function labOf(r: number, g: number, b: number): Lab {
  const [R, G, B] = [linear[r]!, linear[g]!, linear[b]!];
  const l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0815 * B);
  const m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B);
  const s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
export const near = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export function closest(centers: readonly Lab[], lab: Lab): number {
  let [best, distance] = [0, Infinity];
  for (let c = 0; c < centers.length; c++) {
    const at = near(lab, centers[c]!);
    if (at < distance) [best, distance] = [c, at];
  }
  return best;
}

// Une trame ordonnée : le même motif à chaque image de l'animation et à chaque étape.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DITHER = 9;
const known = new Map<number, number>();
let palette: readonly Lab[] = [];
/** À appeler avant tout le reste. */
export const usePalette = (centers: readonly Lab[]): void => void (palette = centers);
export type Indexed = { width: number; height: number; data: Uint8Array };
/** 0 : transparent. 1 : ombre. Le reste : la palette. */
export function index({ width, height, data }: Picture, x: number, y: number): Indexed {
  const result = new Uint8Array(width * height);
  for (let i = 0; i < result.length; i++) {
    const alpha = data[i * 4 + 3]!;
    if (alpha === 0) continue;
    if (alpha !== 255) {
      result[i] = 1;
      continue;
    }
    const step = (BAYER[(((y + Math.floor(i / width)) & 3) << 2) | ((x + (i % width)) & 3)]! / 15 - 0.5) * DITHER;
    const at = (k: number) => Math.min(255, Math.max(0, Math.round(data[i * 4 + k]! + step)));
    const key = (at(0) << 16) | (at(1) << 8) | at(2);
    let color = known.get(key);
    if (color === undefined) known.set(key, (color = closest(palette, labOf(at(0), at(1), at(2))) + 2));
    result[i] = color;
  }
  return { width, height, data: result };
}

/** Images déjà vues : la même n'est gardée qu'une fois. */
export class Store {
  readonly images: Indexed[] = [];
  readonly #seen = new Map<string, number>();

  add(image: Indexed): number {
    const key = `${image.width}/${Buffer.from(image.data).toString("latin1")}`;
    const found = this.#seen.get(key);
    if (found !== undefined) return found;
    this.#seen.set(key, this.images.push(image) - 1);
    return this.images.length - 1;
  }
}
function trim({ width, height, data }: Indexed): { image: Indexed; left: number; top: number } | null {
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let i = 0; i < data.length; i++) {
    if (data[i] === 0) continue;
    const [x, y] = [i % width, Math.floor(i / width)];
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  }
  if (right < 0) return null;
  const image = { width: right - left + 1, height: bottom - top + 1, data: new Uint8Array((right - left + 1) * (bottom - top + 1)) };
  for (let y = 0; y < image.height; y++) image.data.set(data.subarray((y + top) * width + left, (y + top) * width + right + 1), y * image.width);
  return { image, left, top };
}


/** Où va le dessin dans une feuille assez grande pour toutes ses étapes. */
export type Box = { left: number; top: number; width: number; height: number };
/** Une rangée de l'objet : une feuille par temps de l'animation. */
type Layer = { frames: Uint8Array[]; calm: boolean };
export type Layers = Map<number | null, Layer>;

/** `frames` : les images d'une étape, dans l'ordre. `quick` : combien en garder pour ce qui n'est pas de l'eau. */
export function layersOf(frames: readonly Slice[][], box: Box, quick: number, raisedWater: boolean): Layers {
  const layers: Layers = new Map();
  for (const row of new Set(frames.flatMap((slices) => slices.map((slice) => slice.row)))) {
    const calm = row === null || raisedWater;
    const kept = calm ? frames : frames.filter((_, i) => i % (frames.length / quick || 1) === 0);
    const whole = kept.map((all): Uint8Array => {
      const data = new Uint8Array(box.width * box.height);
      const slice = all.find((item) => item.row === row);
      if (!slice) return data;
      const small = index(slice.image, slice.x, slice.y);
      for (let y = 0; y < small.height; y++) data.set(small.data.subarray(y * small.width, (y + 1) * small.width), (y + slice.y - box.top) * box.width + slice.x - box.left);
      return data;
    });
    // L'eau et ce qui passe devant n'avancent pas à la même allure : on complète ce qu'un jet cachait avec l'image la plus proche.
    if (row === null && frames.length > 1) {
      const seen = whole.map((data) => data.slice());
      whole.forEach((data, f) => {
        for (let i = 0; i < data.length; i++) {
          if (data[i] !== 0) continue;
          for (let gap = 1; data[i] === 0 && gap <= frames.length / 2; gap++) {
            const other = seen[(f + gap) % frames.length]![i]! || seen[(f - gap + frames.length) % frames.length]![i]!;
            if (other > 1) data[i] = other;
          }
        }
      });
    }
    layers.set(row, { frames: whole, calm });
  }
  return layers;
}

/** Une partie de feuille : ce qui ne bouge pas une seule fois, puis ce qui change à chaque image. `keep` choisit les pixels. */
function cut(layer: Layer, row: number | null, box: Box, area: Box, store: Store, keep: (i: number) => boolean): BakedPiece[] {
  const { width, height } = area;
  const at = (i: number) => (area.top + Math.floor(i / width)) * box.width + area.left + (i % width);
  const parts = layer.frames.map((data) => {
    const part = new Uint8Array(width * height);
    for (let i = 0; i < part.length; i++) if (keep(at(i))) part[i] = data[at(i)]!;
    return part;
  });
  const pieces: BakedPiece[] = [];
  const [x, y] = [box.left + area.left, box.top + area.top];
  const still = parts[0]!.map((color, i) => (parts.every((data) => data[i] === color) ? color : 0));
  const fixed = trim({ width, height, data: still });
  if (fixed) pieces.push({ frames: [store.add(fixed.image)], x: x + fixed.left, y: y + fixed.top, row });
  const moves = trim({ width, height, data: still.map((_, i) => (parts.some((data) => data[i] !== still[i]) ? 1 : 0)) });
  if (!moves) return pieces;
  const { left, top, image } = moves;
  const steps = parts.map((data) => {
    const part = new Uint8Array(image.width * image.height);
    for (let i = 0; i < part.length; i++) {
      const from = (top + Math.floor(i / image.width)) * width + left + (i % image.width);
      if (data[from] !== still[from]) part[i] = data[from]!;
    }
    return store.add({ width: image.width, height: image.height, data: part });
  });
  pieces.push({ frames: steps, x: x + left, y: y + top, row, calm: layer.calm });
  return pieces;
}

/** Le sol est rangé par carreaux : seuls ceux qui changent d'une étape à l'autre prennent de la place. */
const TILE = 128;
const CELL = 16;
/** Au-delà, on redessine la rangée au lieu d'empiler des retouches. */
const MOST_PIECES = 9;

/** Groupes de pixels proches les uns des autres. */
function clusters(marked: Uint8Array, box: Box): Box[] {
  const wide = Math.ceil(box.width / CELL);
  const high = Math.ceil(box.height / CELL);
  const group = new Int32Array(wide * high).fill(-1);
  const boxes = new Map<number, { left: number; right: number; top: number; bottom: number }>();
  for (let i = 0; i < marked.length; i++) if (marked[i]) group[Math.floor(i / box.width / CELL) * wide + Math.floor((i % box.width) / CELL)] = -2;
  let count = 0;
  for (let start = 0; start < group.length; start++) {
    if (group[start] !== -2) continue;
    const todo = [start];
    group[start] = count;
    while (todo.length) {
      const cell = todo.pop()!;
      const [cx, cy] = [cell % wide, Math.floor(cell / wide)];
      for (let y = Math.max(0, cy - 1); y <= Math.min(high - 1, cy + 1); y++) {
        for (let x = Math.max(0, cx - 1); x <= Math.min(wide - 1, cx + 1); x++) {
          if (group[y * wide + x] !== -2) continue;
          group[y * wide + x] = count;
          todo.push(y * wide + x);
        }
      }
    }
    count += 1;
  }
  for (let i = 0; i < marked.length; i++) {
    if (!marked[i]) continue;
    const [x, y] = [i % box.width, Math.floor(i / box.width)];
    const id = group[Math.floor(y / CELL) * wide + Math.floor(x / CELL)]!;
    const known = boxes.get(id);
    if (!known) boxes.set(id, { left: x, right: x, top: y, bottom: y });
    else Object.assign(known, { left: Math.min(known.left, x), right: Math.max(known.right, x), bottom: y });
  }
  return [...boxes.values()].map(({ left, right, top, bottom }) => ({ left, top, width: right - left + 1, height: bottom - top + 1 }));
}

/**
 * Les morceaux d'une étape. Une rangée qui n'a fait que gagner des détails depuis l'étape d'avant garde ses morceaux
 * et reçoit des retouches par-dessus. `before` : les couches et les morceaux de l'étape d'avant.
 */
export function piecesOf(layers: Layers, box: Box, store: Store, before: { layers: Layers; pieces: BakedPiece[] } | null): BakedPiece[] {
  const whole: Box = { left: 0, top: 0, width: box.width, height: box.height };
  return [...layers].flatMap(([row, layer]) => {
    if (row === null) {
      const tiles: BakedPiece[] = [];
      for (let top = 0; top < box.height; top += TILE) {
        for (let left = 0; left < box.width; left += TILE) {
          tiles.push(...cut(layer, row, box, { left, top, width: Math.min(TILE, box.width - left), height: Math.min(TILE, box.height - top) }, store, () => true));
        }
      }
      return tiles;
    }
    const old = before?.layers.get(row);
    const kept = before?.pieces.filter((piece) => piece.row === row) ?? [];
    const changed = new Uint8Array(box.width * box.height);
    let [some, filled] = [0, 0];
    let erased = !old;
    for (let i = 0; i < changed.length && old; i++) {
      const now = layer.frames;
      let [differs, was, solid] = [false, false, true];
      for (let f = 0; f < now.length; f++) {
        const [a, b] = [now[f]![i]!, old.frames[f]![i]!];
        if (a !== b) differs = true;
        if (b) was = true;
        if (a < 2) solid = false;
      }
      if (solid) filled += 1;
      if (!differs) continue;
      if (was && !solid) {
        erased = true;
        break;
      }
      changed[i] = 1;
      some += 1;
    }
    if (!erased && some === 0) return kept;
    if (!erased && some < filled * 0.7) {
      const patches = clusters(changed, box).flatMap((area) => cut(layer, row, box, area, store, (i) => changed[i] === 1));
      if (kept.length + patches.length <= MOST_PIECES) return [...kept, ...patches];
    }
    return cut(layer, row, box, whole, store, () => true);
  });
}

/** Côté des carreaux d'un morceau plein de vide. */
const PATCH = 96;
/** Recoupe un morceau autour de ce qu'il contient vraiment : une longue piste en biais ne prend plus tout son rectangle. */
export function tighten(piece: BakedPiece, images: readonly Indexed[], store: Store): BakedPiece[] {
  const frames = piece.frames.map((id) => images[id]!);
  const { width, height } = frames[0]!;
  const marked = new Uint8Array(width * height);
  for (const { data } of frames) for (let i = 0; i < marked.length; i++) if (data[i]) marked[i] = 1;
  const areas = clusters(marked, { left: 0, top: 0, width, height }).flatMap((area) => {
    let filled = 0;
    for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) filled += marked[(area.top + y) * width + area.left + x]!;
    if (area.width * area.height < PATCH ** 2 / 2 || filled > area.width * area.height * 0.45) return [area];
    const parts: Box[] = [];
    for (let y = 0; y < area.height; y += PATCH) {
      for (let x = 0; x < area.width; x += PATCH) parts.push({ left: area.left + x, top: area.top + y, width: Math.min(PATCH, area.width - x), height: Math.min(PATCH, area.height - y) });
    }
    return parts;
  });
  const spent = areas.reduce((sum, area) => sum + area.width * area.height, 0);
  if (spent > width * height * 0.8 && areas.length > 1) return [{ ...piece, frames: frames.map((image) => store.add(image)) }];
  return areas.flatMap((area) => {
    const part = (data: Uint8Array): Indexed => {
      const image = { width: area.width, height: area.height, data: new Uint8Array(area.width * area.height) };
      for (let y = 0; y < area.height; y++) image.data.set(data.subarray((area.top + y) * width + area.left, (area.top + y) * width + area.left + area.width), y * area.width);
      return image;
    };
    const box = trim(part(marked));
    if (!box) return [];
    const { left, top, image } = box;
    const inner = { left: area.left + left, top: area.top + top, width: image.width, height: image.height };
    Object.assign(area, inner);
    return [{ ...piece, x: piece.x + inner.left, y: piece.y + inner.top, frames: frames.map(({ data }) => store.add(part(data))) }];
  });
}
