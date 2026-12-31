/** Couleurs mesurées comme l'œil les voit (OKLab) : clarté, puis deux axes de teinte. */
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
