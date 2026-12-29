import { noise, type Flat } from "./art/geometry.ts";
import { isPath, lotAt, MAP } from "./layout.ts";

/** Largeur du terrain autour du plan : clôture, lisière, et la route devant l'entrée. */
export const BORDER = 5;
/** La route passe devant le portail, d'un bord à l'autre du terrain. */
export const ROAD = { from: 35.4, to: 37.6 } as const;

export type PropId =
  | "palm" | "palmLow" | "tree" | "treeAutumn" | "birch" | "pine" | "pineSmall" | "bush" | "hedge" | "flowers" | "flowersBlue" | "rocks" | "bench" | "lamp" | "bin" | "fountain" | "kiosk" | "statue" | "signpost"
  | "fenceX" | "fenceY" | "fencePost" | "gate" | "carRed" | "carBlue" | "carYellow" | "bus" | "busStop" | "tufts" | "picnic" | "shower";

export type Placed = { id: PropId; x: number; y: number };

const around: readonly Flat[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Rien de haut devant une attraction : on doit la voir. */
const hides = (x: number, y: number) => ([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2], [3, 3]] as Flat[]).some(([dx, dy]) => lotAt(x - dx, y - dy));

/** Où poser chaque élément de décor. */
export function sceneryPlan(): Placed[] {
  const plan: Placed[] = [{ id: "gate", x: 18, y: 32 }];
  const taken = new Set<string>();
  const put = (id: PropId, x: number, y: number) => {
    plan.push({ id, x, y });
    taken.add(`${x},${y}`);
  };
  // Quelques pièces uniques, là où l'on passe.
  const isFree = (x: number, y: number) => !isPath(x, y) && !lotAt(x, y) && !taken.has(`${x},${y}`);
  const unique: [PropId, number, number][] = [["fountain", 20, 26], ["kiosk", 17, 27], ["statue", 20, 14], ["signpost", 20, 31], ["signpost", 17, 23], ["picnic", 7, 27], ["picnic", 8, 28], ["shower", 17, 21], ["kiosk", 20, 21], ["picnic", 13, 27], ["fountain", 20, 12]];
  for (const [id, x, y] of unique) if (isFree(x, y)) put(id, x, y);

  for (let y = 0; y < MAP.d; y++) {
    for (let x = 0; x < MAP.w; x++) {
      if (!isFree(x, y)) continue;
      const luck = noise(x + 0.5, y + 7.3);
      const kind = noise(x + 3.1, y + 1.9);
      const nearPath = around.some(([dx, dy]) => isPath(x + dx, y + dy));
      if (y > 30) {
        if (Math.abs(x - 18.5) > 2) put(luck > 0.66 ? "flowers" : luck > 0.4 ? "flowersBlue" : "hedge", x, y);
      } else if (nearPath && luck > 0.86) put("lamp", x, y);
      else if (nearPath && luck > 0.7) put("bench", x, y);
      else if (nearPath && luck > 0.65) put("bin", x, y);
      else if (hides(x, y)) {
        if (luck > 0.22) put(kind > 0.72 ? "bush" : kind > 0.5 ? "flowers" : kind > 0.3 ? "flowersBlue" : kind > 0.2 ? "rocks" : "tufts", x, y);
      } else if (x < 2 || y < 2 || x > 30) {
        if (luck > 0.35) put(kind > 0.8 ? "pine" : kind > 0.6 ? "tree" : kind > 0.48 ? "birch" : kind > 0.4 ? "treeAutumn" : kind > 0.15 ? "palm" : "pineSmall", x, y);
        else put(kind > 0.5 ? "bush" : "tufts", x, y);
      } else if (luck > 0.4) put(kind > 0.6 ? "flowers" : kind > 0.4 ? "bush" : kind > 0.25 ? "flowersBlue" : "rocks", x, y);
      else if (luck > 0.12) put(kind > 0.5 ? "palm" : kind > 0.25 ? "palmLow" : "birch", x, y);
      else put("tufts", x, y);
    }
  }

  // Clôture du parc
  const last = MAP.w;
  for (let i = 0; i < last; i++) {
    plan.push({ id: "fenceX", x: i, y: -1 }, { id: "fenceY", x: -1, y: i }, { id: "fenceY", x: last, y: i });
    if (i < 16 || i > 21) plan.push({ id: "fenceX", x: i, y: MAP.d });
  }

  // Dehors : la lisière d'arbres au fond, le parking et la route devant.
  for (let y = -BORDER; y < MAP.d + BORDER; y++) {
    for (let x = -BORDER; x < MAP.w + BORDER; x++) {
      if (x >= -1 && y >= -1 && x <= MAP.w && y <= MAP.d) continue;
      if (y > MAP.d) continue;
      const luck = noise(x + 40.5, y + 17.3);
      const kind = noise(x + 13.1, y + 91.9);
      // À droite et devant, on garde la vue sur le parc.
      const front = x > MAP.w;
      if (luck > (front ? 0.62 : 0.3)) plan.push({ id: kind > 0.62 ? "pine" : kind > 0.34 ? "tree" : kind > 0.24 ? "birch" : kind > 0.14 ? "treeAutumn" : "pineSmall", x, y });
      else if (luck > 0.14) plan.push({ id: kind > 0.4 ? "bush" : "tufts", x, y });
    }
  }
  const cars: PropId[] = ["carRed", "carBlue", "carYellow"];
  for (let x = -4; x < MAP.w + 4; x += 2) {
    const luck = noise(x + 2.2, 99.4);
    if (Math.abs(x - 18.5) > 5 && luck > 0.3) plan.push({ id: cars[Math.floor(luck * 31) % 3]!, x, y: 35 });
  }
  plan.push({ id: "bus", x: 23, y: 36 }, { id: "busStop", x: 24, y: 34 }, { id: "signpost", x: 15, y: 34 });
  return plan;
}
