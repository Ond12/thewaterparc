import type { AnimationId } from "../core/animations.ts";
import type { Job } from "../core/staff.ts";
import type { TrainingKind } from "../core/training.ts";
import type { WeatherId } from "../core/weather.ts";

export type IconId =
  | "coin" | "ticket" | "people" | "star" | WeatherId
  | "pools" | "slides" | "family" | "services"
  | "manage" | "show" | "staff" | "goals" | "buffs" | "achievements" | "history" | "pearls" | "season" | "save" | `launch-${AnimationId}`
  | `job-${Job}` | `training-${TrainingKind}`;

/** Couleur de chaque lettre des dessins. Le point est vide. */
export const PIXEL_COLORS: Record<string, string> = {
  L: "#e6eef6", g: "#b3c1d1", G: "#7f8fa6", k: "#33415c", w: "#ffffff",
  y: "#ffd23c", Y: "#fff2a8", o: "#ee9320", O: "#c46a16",
  c: "#5fd0f2", b: "#2f95d6", B: "#1f69ab", t: "#1d9c9c", T: "#14706f",
  r: "#e2483d", R: "#a82c30", x: "#ff9384", p: "#f2568a", P: "#b83365", q: "#ffa3c2",
  s: "#f5c396", e: "#f0b45c", E: "#c27c33", m: "#74402a", v: "#62bd45", V: "#3f9434",
};

const FIREWORK = [
  "......yy......", "......yy......", ".cc........pp.", ".ccc..ww..ppp.", "..ccc.ww.ppp..", "...cc....pp...", "yy.www..www.yy",
  "yy.www..www.yy", "...pp....cc...", "..ppp.ww.ccc..", ".ppp..ww..ccc.", ".pp........cc.", "......yy......", "......yy......",
];

/** Dessinées pixel par pixel, 14 sur 14. Le contour foncé est ajouté autour. */
export const PIXEL_ICONS: Record<IconId, readonly string[]> = {
  coin: [
    "....YYYYyy....", "..YYyyyyyyyo..", ".YyyyyOOOOyyo.", ".YyyyOOyyOyyo.", "YyyyyOyyyyyyyo", "YyyOOOOOyyyyyo", "YyyyyOyyyyyyyo",
    "yyyOOOOOyyyyyo", "yyyyyOyyyyyyyo", "yyyyyOOyyOyyyo", ".yyyyyOOOOyyo.", ".yyyyyyyyyyyo.", "..oyyyyyyyoo..", "....oooooo....",
  ],
  ticket: [
    "..............", "..............", "qqqqqqqqqPqqqq", "pppppppppPpppp", "pppppwpppPpppp", ".pppwwwppPppp.", "..pwwwwwpPpp..",
    ".pppwwwppPppp.", "ppppwpwppPpppp", "pppppppppPpppp", "PPPPPPPPPPPPPP", "..............", "..............", "..............",
  ],
  people: [
    "...mmmm.......", "..mmmmmm......", "..mssssm.kkk..", "..sssssskkkkk.", "..sssssskssskk", "...ssss.sssss.", "..rrrrrr.sss..",
    ".rrrrrrrrttt..", "rxrrrrrrrtttt.", "rxrrrrrrrRtttt", "rxrrrrrrrRtttT", "rrrrrrrrrRttTT", "rrrrrrrrRRttTT", "RRRRRRRRRRTTTT",
  ],
  star: [
    "......yy......", "......yy......", ".....YYyy.....", ".....YYyy.....", "YYYYYYYyyyyyyo", ".YYYYYyyyyyyo.", "..YYYyyyyyyo..",
    "...YYyyyyyo...", "...YYyyyyyo...", "..YYyyyyyyyo..", "..Yyyyooyyyo..", ".Yyyo....oyyo.", ".yo........oo.", "..............",
  ],
  sun: [
    "......oo......", ".o....oo....o.", "..o........o..", "....YYYyyy....", "...YYYyyyyy...", "...YYyyyyyy...", "oo.YYyyyyyy.oo",
    "oo.Yyyyyyyo.oo", "...Yyyyyyyo...", "...yyyyyyoo...", "....yyyooo....", "..o........o..", ".o....oo....o.", "......oo......",
  ],
  heatwave: [
    "..o...oo...o..", "...o......o...", ".....yyoo.....", "o...yyoooo...o", ".o.yyooooor.o.", "...yoooooor...", "...ooooooor...",
    "....ooooor....", ".....oorr.....", "..............", "..r....r....r.", ".r....r....r..", "..r....r....r.", ".r....r....r..",
  ],
  clouds: [
    "..............", "..............", "......www.....", "....wwwwww....", "...wwwwwwww...", "..wwwwwwwwwww.", ".wwwwwwwwwwwww",
    "wwwwwwwwwwwwwg", "wwwwwwwwwwwwgg", "gwwwwwwwwwwggg", ".gggggggggggg.", "..............", "..............", "..............",
  ],
  rain: [
    "......LLL.....", "....LLLLLg....", "..LLLLLLLgggg.", ".LLLLLLLLggggg", "LLLLLLLLggggGG", "LgggggggggGGGG", ".GGGGGGGGGGGG.",
    "..............", "..c...c...c...", "..c...c...c...", ".b...b...b....", "....c...c...c.", "....c...c...c.", "...b...b...b..",
  ],
  // L'échelle d'un bassin
  pools: [
    "..www...www...", ".w..w..w..w...", ".w.....w......", ".wgggggw......", ".w.....w......", ".wgggggw......", "cwcccccwcccccc",
    "wwcccwwwccccww", "ccwwwcccwwwwcc", "cccccccccccccc", "bbwwbbbbwwbbbb", "wwbbwwwwbbwwww", "bbbbbbbbbbbbbb", ".bbbbbbbbbbbb.",
  ],
  slides: [
    "rrrrrr........", ".RRRR.........", ".E..EYY.......", ".EEEEyYY......", ".E..E.yYY.....", ".EEEE..yYY....", ".E..E...yYY...",
    ".EEEE...yYY...", ".E..E....yYY..", ".EEEE....yYYYY", ".E..E.....yyyy", "ccccccccccccwc", "cwwcccwwcccccb", ".bbbbbbbbbbbb.",
  ],
  // Le champignon de la pataugeoire
  family: [
    "....rrrrrr....", "..rrwwrrrrrr..", ".rrrwwrrrwwrr.", ".rrrrrrrrwwrr.", "rrwwrrrrrrrrrR", "rrwwrrrwwrrrRR", "RrrrrrrwwrrRRR",
    ".RRRRRRRRRRRR.", ".c...LLLg...c.", ".c...LLLg...c.", ".c...LLLg...c.", ".....LLLg.....", "cccccccccccccc", ".bbbbbbbbbbbb.",
  ],
  // Une glace
  services: [
    ".....pppp.....", "...pqqppppp...", "...pqpppppP...", "..ppppppppPP..", "..wwwwwwwwww..", "..wwwwwwwwwg..", "..wgwwwgwwgg..",
    "...eeEeeEee...", "...EeeEeeEe...", "....eEeeEe....", "....eeEeeE....", ".....EeeE.....", ".....eeEe.....", "......ee......",
  ],
  manage: [
    ".....GGGG.....", ".EEEEGLLGEEEE.", ".EwwwGGGGwwwE.", ".EwwwwwwwwwwE.", ".EwvwwkkkkkwE.", ".EwwwwwwwwwwE.", ".EwvwwkkkkwwE.",
    ".EwwwwwwwwwwE.", ".EwrwwkkkkkwE.", ".EwwwwwwwwwwE.", ".EwowwkkkwwwE.", ".EwwwwwwwwwwE.", ".EEEEEEEEEEEE.", "..............",
  ],
  show: FIREWORK,
  staff: [
    "..............", "..............", ".....rrrr.....", "...rrxrrrrr...", "..rxxrrrrrrr..", ".rxxrrrrrrrrr.", ".rxrrryyrrrrr.",
    ".rrrrryyrrrrR.", ".rrrrrrrrrrRR.", ".kkkkkkkkkkkk.", "rrrrrrrrrrrrrr", ".RRRRRRRRRRRR.", "..............", "..............",
  ],
  goals: [
    "....rrrrrr....", "..rrwwwwwwrr..", ".rwwwwwwwwwwr.", ".rwwrrrrrrwwr.", "rwwrrwwwwrrwwr", "rwwrwwwwwwrwwr", "rwwrwwrrwwrwwr",
    "rwwrwwrrwwrwwr", "rwwrwwwwwwrwwR", "rwwrrwwwwrrwwR", ".rwwrrrrrrwwR.", ".rwwwwwwwwwwR.", "..rrwwwwwwRR..", "....rrRRRR....",
  ],
  buffs: [
    "yyyyyyyyyyyyyy", "YvvvvvvVVVVVVo", "YvvvvvwwVVVVVo", "YvvvvvwwVVVVVo", "YvvvwwwwwwVVVo", "YvvvwwwwwwVVVo", "YvvvvvwwVVVVVo",
    "YvvvvvwwVVVVVo", ".YvvvvvVVVVVo.", "..YvvvvVVVVo..", "...YvvvVVVo...", "....YvvVVo....", ".....YvVo.....", "......yo......",
  ],
  achievements: [
    "..YYyyyyyyyo..", "YyYYyyyyyyyoyo", "y.YYyyyyyyyo.o", "y.YYyyyyyyyo.o", "y.YYyyyyyyyo.o", "yyYYyyyyyyyooo", "..YYyyyyyyoo..",
    "...Yyyyyyoo...", "....yyyyyo....", "......yo......", "......yo......", "....yyyyoo....", "...mmmmmmmm...", "..mmmmmmmmmm..",
  ],
  history: [
    "..........vvvV", "..........vvvV", "..........vvvV", "..........vvvV", ".....Yyyo.vvvV", ".....Yyyo.vvvV", ".....Yyyo.vvvV",
    ".....Yyyo.vvvV", "cbbB.Yyyo.vvvV", "cbbB.Yyyo.vvvV", "cbbB.Yyyo.vvvV", "cbbB.Yyyo.vvvV", "cbbB.Yyyo.vvvV", "cbbB.Yyyo.vvvV",
  ],
  // Une huître ouverte et sa perle
  pearls: [
    "....pqpqpq....", "..ppqpqqpqpP..", ".pqpqpqqpqpqP.", ".pqqLLLLLLqqP.", "pqLLLwwwwLLLqP", "pqLLwwwwwwLLqP", "PqLLwwwwwgLLqP",
    ".PLLwwwwwgLLP.", "GGLLLwwggLLLGG", "GgGGLLLLLLGGgG", "GggggGGGGggggG", ".GgGgggggggGG.", "..GGgGggGgGG..", "....GGGGGG....",
  ],
  // Un soleil qui se lève derrière une flèche de retour
  season: [
    "......vv......", "...vvvvvvV....", "..vvvVVvvvV..v", ".vvV....vvV.vv", ".vV..yy..vvvvv", "vvV.yyyy..vvvv", "vV.yYYyyo..vvv",
    "vvv.yYyyo.vVV.", "vvvv..yo..vVV.", "vvvvv....vvV..", "vv.vvv.vvvV...", "v...vvvvvV....", ".....VVV......", "..............",
  ],
  save: [
    "bbbbbbbbbbbbb.", "bbbLLLLLLLbbbb", "bbbLLLLkkLbbbB", "bbbLLLLkkLbbbB", "bbbLLLLLLLbbbB", "bbbbbbbbbbbbbB", "bbbbbbbbbbbbbB",
    "bbwwwwwwwwwwbB", "bbwggggggggwbB", "bbwwwwwwwwwwbB", "bbwggggggwwwbB", "bbwwwwwwwwwwbB", "bbwwwwwwwwwwbB", "BBBBBBBBBBBBBB",
  ],
  "launch-advertising": [
    "...........rr.", ".........wwrrr", ".......wwwwrrr", ".....wwwwwwrrr", "rrrwwwwwwwwrrr", "rrrwwwwwwwwrrr", "rrrwwwwwwwwrrr",
    "RRRggwwwwwwrrr", ".....ggwwwwrrr", "..kk...ggwwrrr", "..kk.....ggRRR", "..kkk......RR.", "...kk.........", "..............",
  ],
  "launch-show": FIREWORK,
  // Un balai et des bulles
  "launch-cleanup": [
    "...........ee.", "..........eeE.", ".........eeE..", "........eeE...", ".......eeE....", "....rreeE.....", "...rrrrE......",
    "..yyrrrr......", ".yyyyrrr..cc..", "yyoyyyrr.cwcc.", "yoyyoyy..cccc.", "oyyoyyo...cc..", ".yyoyo..cc....", "..yoo...cc....",
  ],
  // Casquette rouge à croix blanche et sifflet
  "job-lifeguard": [
    "....rrrrrr....", "...rrrwwrrr...", "..rrrwwwwrrr..", "..rrrrwwrrrR..", ".RRRRRRRRRRRR.", "...ssssssss...", "...skssssks...",
    "...ssssssss...", "....ssmmss....", "...yyssssyy...", "..yyyykkyyyy..", ".yyyyykgyyyyo.", ".syyyyyyyyyys.", ".syyyyyyyyyos.",
  ],
  // Casquette verte et balai
  "job-cleaner": [
    "...vvvvvv..E..", "..vvvvvvvV.E..", "..vvvvvvvV.E..", ".VVVVVVVVVVE..", "..ssssssss.E..", "..skssssks.E..", "..ssssssss.E..",
    "...ssmmss..E..", "..ttssssttsEs.", ".ttttttttttEs.", ".ttwwttttttE..", ".stttttttt.rr.", ".sttttttt.yyyy", "..tttttttyyoyy",
  ],
  // Casque de chantier et salopette
  "job-technician": [
    "....yyYYyy....", "...yyyYYyyy...", "..yyyyYYyyyo..", "..yyyyYYyyyo..", ".oooooooooooo.", "...ssssssss...", "...skssssks...",
    "...ssssssss...", "....ssmmss....", "...rrBssBrr...", "..rrrBBBBrrr..", ".rrrbbbbbbrrR.", ".srrbyybbbrrs.", ".srrbbbbbbrRs.",
  ],
  // Un livre ouvert, un chapeau de diplômé, un diplôme : de la plus courte à la plus longue
  "training-course": [
    "..............", "..............", ".wwwww..wwwww.", "bwwwwwwwwwwwwb", "bwggggwwggggwb", "bwwwwwggwwwwwb", "bwggggwwggggwb",
    "bwwwwwggwwwwwb", "bwggggwwggggwb", "bwwwwwggwwwwwb", "bbwwwwwwwwwwbb", "BbbbbbwwbbbbbB", ".BBBBBBBBBBBB.", "..............",
  ],
  "training-longCourse": [
    "..............", "......cb......", "....cbbbbb....", "..cbbbbbbbbb..", "cbbbbbyybbbbbB", "BBbbbbbyybbbBB", "..BBbbbbbyyB..",
    "...bBBbbBBby..", "...bbbBBbbby..", "...bbbbbbbby..", "...bbbbbbbbo..", "...BBbbbbBoyo.", ".....BBBB.oyo.", "..............",
  ],
  "training-seminar": [
    ".wwwwwwwwwwww.", "wwwwwwwwwwwwwg", "wwGGGGGGGGGwwg", "wwwwwwwwwwwwwg", "wwgggggggggwwg", "wwwwwwwwwwwwwg", "wwggggwwyyyowg",
    "wwwwwwwyyYYyog", "wwggggwyyYYyog", "wwwwwwwyyyyyog", "gggggggyyyyyog", "........yooo..", "........rrrr..", ".......rr..rr.",
  ],
};

export const INK = "#23304a";
const drawn = new Map<readonly string[], string>();

/** L'image d'un dessin, un point par pixel, avec son contour. */
export function drawPixels(rows: readonly string[]): string {
  const known = drawn.get(rows);
  if (known) return known;
  const [width, height] = [rows[0]!.length + 2, rows.length + 2];
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const brush = canvas.getContext("2d")!;
  const colorAt = (x: number, y: number) => PIXEL_COLORS[rows[y - 1]?.[x - 1] ?? "."];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = colorAt(x, y) ?? (colorAt(x - 1, y) || colorAt(x + 1, y) || colorAt(x, y - 1) || colorAt(x, y + 1) ? INK : null);
      if (!color) continue;
      brush.fillStyle = color;
      brush.fillRect(x, y, 1, 1);
    }
  }
  const url = canvas.toDataURL();
  drawn.set(rows, url);
  return url;
}
