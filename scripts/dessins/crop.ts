/** Recadrage des vignettes, en vraies couleurs. */
import { newPicture, type Picture, type Slice } from "../../src/game/art/baker.ts";

/** Rassemble les tranches d'un dessin en une image, sans l'ombre portée au sol, et la recadre. */
export function flatten(slices: readonly Slice[]): Picture {
  const [left, top] = [Math.min(...slices.map(({ x }) => x)), Math.min(...slices.map(({ y }) => y))];
  const [right, bottom] = [Math.max(...slices.map(({ x, image }) => x + image.width)), Math.max(...slices.map(({ y, image }) => y + image.height))];
  const whole = newPicture(right - left, bottom - top);
  const box = { left: whole.width, right: 0, top: whole.height, bottom: 0 };
  for (const { x, y, image } of slices) {
    for (let i = 0; i < image.width * image.height; i++) {
      if (image.data[i * 4 + 3] !== 255) continue;
      const [px, py] = [x - left + (i % image.width), y - top + Math.floor(i / image.width)];
      whole.data.set(image.data.subarray(i * 4, i * 4 + 4), (py * whole.width + px) * 4);
      Object.assign(box, { left: Math.min(box.left, px), right: Math.max(box.right, px), top: Math.min(box.top, py), bottom: Math.max(box.bottom, py) });
    }
  }
  return crop(whole, box.left, box.top, box.right - box.left + 1, box.bottom - box.top + 1);
}
function crop(from: Picture, left: number, top: number, width: number, height: number): Picture {
  const to = newPicture(width, height);
  for (let y = Math.max(0, -top); y < height && y + top < from.height; y++) {
    for (let x = Math.max(0, -left); x < width && x + left < from.width; x++) {
      const at = ((y + top) * from.width + x + left) * 4;
      to.data.set(from.data.subarray(at, at + 4), (y * width + x) * 4);
    }
  }
  return to;
}
export const centered = (image: Picture, width: number, height: number) => crop(image, Math.round((image.width - width) / 2), Math.round((image.height - height) / 2), width, height);
