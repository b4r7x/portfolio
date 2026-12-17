import { abs, cos, mix, PI, sin } from "../../geometry/field";
import { Block, Line, type Imprint, type Path, bezier, turn } from "./block";

const { pow } = Math;

function swell(
  block: Block,
  kind: Line,
  back: Path,
  front: Path,
  count: number,
  opacity: number,
  loose: number,
  weight: number,
) {
  const { brush, rnd, pick, dots } = block;
  // The paths trace individual striations of the surge. Leave uneven ribbons
  // of unprinted paper between banks of parallel cuts.
  for (let i = 0; i <= count; i++) {
    const v = i / count,
      edge = i === count || !i;
    const light = cos(v * 24 + 1.5) * 0.51 + sin(v * 58 + 1.6) * 0.38 + 0.16 * sin(v * 122);
    const phase = rnd() * turn;
    const flow: Path = (t) => {
      const a = back(t),
        q = front(t);
      const u = edge
        ? v
        : v + 0.013 * sin(9 * t + 2 * v) + 0.013 * sin(t * 24 + v * 22) + 0.004 * sin(42 * t + phase);
      const curl = loose * pow(1 - t, 1.3);
      return [
        mix(a[0], q[0], u) + curl * sin(13 * t + v * 4),
        mix(a[1], q[1], u) + curl * sin(t * 29 + v * 10) + 0.9 * sin(39 * t + phase),
      ];
    };
    const ink = (light * 0.37 + 0.56) * (0.49 + 0.51 * rnd()) * opacity;
    const unit = 2.61 * (0.84 + 0.33 * rnd());
    brush(flow, unit, (x, y, a, u) => {
      if (x < -15 || x > 1498 || y > 762) return;
      const L = 1 - abs(sin(v * 16 + u * 5)) * 0.75;
      const foam = u > 0.71 && light > -0.18;
      const e = sin(u * 19 + v * 54) + 0.45 * sin(u * 55 - v * 14);
      const white = light < -0.09;
      if (edge || i % 11 === 5) {
        dots(kind, x, y, "-", (edge ? 0.94 : 0.75) * opacity * (foam ? 0.56 : 1), 6.2 * weight, a);
        return;
      }
      if (white && e < 0.04) return;
      const a0 = (white ? 0.55 : 1) * (foam ? 0.46 : 1) * (0.78 + 0.18 * e + 0.63 * L);
      if (!white && rnd() < 0.13) {
        dots(kind, x, y, pick("+-=::-"), ink * a0, 6.3 * weight, a);
      }
      const g = rnd() < 0.42 ? "=" : pick(white ? "...:_~-" : foam ? "~%o~xx/" : "_=-~=+#");
      const angle = a + 0.11 * (rnd() - 0.5);
      const size = (5.35 + 0.82 * rnd() + L) * weight;
      dots(kind, x, y, g, ink * a0, size, angle);
    });
  }
}

// Foam fingers with curled tips and an unprinted centre.
function talon(block: Block, kind: Line, path: Path, thick: number, ink: number, facing: number) {
  const { brush, rnd, dots, pick } = block;
  brush(path, 1.58, (x, y, a, u) => {
    const w = thick * (0.14 + 0.86 * pow(1 - u, 0.82)) * (1 + 0.17 * sin(16 * u)) * Math.min(1, 0.32 + 3 * u);
    const dx = -sin(a),
      dy = cos(a);
    for (let k = -w; k <= w; k += 1.85) dots(kind, x + dx * k, y + dy * k, "@", -0.92, 5.75, a);
    for (const dir of [-1, 1]) {
      const q = w * dir,
        xx = x + dx * q,
        yy = y + dy * q;
      dots(kind, xx, yy, "-", ink * (dir === facing ? 1 : 0.87), 6.7 - 1.3 * u, a);
      dots(kind, xx + dx * dir, yy + dy * dir, "-", ink * 0.59, 5.7 - u, a);
      if (dir === facing && u < 0.88 && rnd() < 0.74) {
        const off = rnd() * w * 0.94;
        dots(kind, xx - dx * dir * off, yy - dy * dir * off, pick("..:*"), ink * rnd(), 4 + rnd(), a);
      }
    }
  });
}

function tongue(
  block: Block,
  kind: Line,
  x: number,
  y: number,
  d: number,
  a: number,
  side: number,
  ink: number,
) {
  const dx = cos(a) * d,
    dy = sin(a) * d;
  const p = (u: number, v: number): [number, number] => [
    x + dx * u - dy * v * side,
    y + dy * u + dx * v * side,
  ];
  const path = bezier(
    x,
    y,
    [...p(0.68, -0.52), ...p(1.13, -0.02), ...p(0.96, 0.41)],
    [...p(0.88, 0.61), ...p(0.85, 0.55), ...p(0.74, 0.67)],
  );
  talon(block, kind, path, d * 0.163, ink, side);
}

function froth(block: Block, kind: Line, path: Path, h: number, ink: number, dir: number, burst = false) {
  const { dots, rnd, pick, brush } = block;
  brush(path, 3.54, (x, y, a, u) => {
    const v0 = sin(u * 31) * 0.4 + sin(u * 91) * 0.12 + cos(u * 71) * 0.14;
    const bulge = 1 + v0;
    const height = bulge * h;
    for (let j = 0; j <= height; j += 2.6) {
      const offset = height * 0.36 - j;
      const xx = x - sin(a) * offset * dir,
        yy = y + cos(a) * offset * dir;
      dots(kind, xx, yy, pick("O@K"), -0.88, 7.56, a);
      if (j >= height - 2.6 || (j <= 3.6 && rnd() < 0.64)) {
        dots(kind, xx, yy, pick("~-*:."), ink * (0.65 + rnd() * 0.29), 5.2 + rnd(), a);
      } else if (rnd() < 0.37) {
        dots(kind, xx, yy, pick("....:*:"), ink * (0.19 + rnd() * 0.48), 4.8 + rnd(), a);
      }
    }
  });
  brush(path, h * 0.68, (x, y, a, u) => {
    const mag = h * (0.56 + 0.25 * sin(34 * u) + 0.36 * rnd());
    if (rnd() < 0.66) tongue(block, kind, x, y, mag, a - 0.21 * dir, dir, ink);
    const times = burst ? 6 : 3;
    for (let j = 0; j < times; j++) {
      const radius = mag * (0.56 + pow(rnd(), 2) * (burst ? 2.8 : 1.55));
      const q = a - dir * (0.18 + rnd() * 2.9);
      const xx = x + radius * cos(q),
        yy = y + radius * sin(q);
      const g = pick("..*+o/.:");
      dots(kind, xx, yy, g, ink * (0.65 + 0.35 * rnd()), 4.7 + rnd() * 2.1, q);
      if (burst && j < 3) {
        dots(Line.Spray, x, y, pick("*.Oo/#-~"), ink * rnd(), 3.6 + 3.3 * rnd(), q);
        block.reserve(3);
      }
    }
  });
}

function breaker(block: Block) {
  const outside = bezier(
    -173,
    674,
    [-71, 560, -82, 560, 4, 481],
    [74, 417, 78, 342, 132, 317],
    [206, 282, 260, 329, 258, 397],
  );
  const inside = bezier(
    484,
    692,
    [298, 641, 237, 615, 184, 550],
    [119, 477, 120, 413, 162, 384],
    [203, 351, 231, 395, 247, 420],
  );
  const f = Line.Break;
  swell(block, f, outside, inside, 85, 0.96, 8, 1.07);
  // Curl shadows in the trough follow the carrier wave.
  const A = bezier(-122, 608, [5, 534, 68, 445, 106, 389], [163, 305, 233, 322, 253, 398]);
  const B = bezier(256, 618, [66, 526, 103, 431, 134, 392], [181, 330, 231, 371, 244, 405]);
  swell(block, f, A, B, 23, 0.72, 4, 0.9);
  const contour = bezier(403, 651, [252, 605, 196, 554, 161, 507], [107, 427, 165, 326, 244, 405]);
  block.brush(contour, 3.8, (x, y, a) => block.dots(f, x, y, block.pick(".~=-"), 0.38, 6.2, a));

  // Three cascades originate in the same overhang.
  const cap = bezier(
    -12,
    458,
    [53, 422, 56, 353, 112, 324],
    [145, 306, 182, 273, 222, 307],
    [252, 331, 279, 353, 265, 388],
  );
  froth(block, f, cap, 28, 0.98, 1, true);
  const cap2 = bezier(7, 465, [79, 448, 91, 352, 147, 348], [177, 346, 229, 333, 250, 386]);
  froth(block, f, cap2, 11, 0.95, 1);
  const cap3 = bezier(90, 480, [91, 422, 118, 402, 122, 389], [132, 361, 165, 367, 166, 395]);
  froth(block, f, cap3, 8, 0.85, 1);

  const fang = (w: number, ...points: Parameters<typeof bezier>) =>
    talon(block, f, bezier(...points), w, 0.97, 1);
  fang(16, 166, 307, [214, 278, 277, 328, 280, 362], [288, 391, 284, 399, 286, 408]);
  fang(13, 213, 322, [249, 342, 276, 371, 261, 405], [250, 430, 273, 408, 258, 448]);
  fang(11, 224, 351, [253, 358, 248, 405, 231, 410], [222, 416, 239, 425, 227, 436]);
  fang(10, 236, 346, [290, 337, 296, 380, 311, 386]);
  fang(10, 166, 337, [222, 320, 236, 362, 239, 374]);
  fang(8, 145, 367, [183, 337, 225, 373, 209, 395]);
  for (const [x, y, d, a] of [
    [97, 327, 26, -0.32],
    [122, 313, 22, -0.82],
    [139, 296, 32, -0.13],
    [149, 287, 22, -0.36],
    [182, 287, 32, 0.14],
    [200, 291, 39, 0.33],
    [214, 303, 26, -0.34],
    [239, 313, 32, 0.55],
    [252, 343, 34, 0.5],
    [266, 356, 24, 0.84],
    [278, 376, 25, 1.2],
    [269, 404, 17, 1.34],
    [247, 395, 26, 1.36],
    [239, 410, 15, 1.4],
    [200, 356, 22, 0.58],
    [171, 360, 20, 1.1],
    [178, 366, 24, 0.23],
    [116, 384, 12, 0.56],
    [61, 393, 21, -0.37],
    [72, 369, 32, -0.43],
  ])
    tongue(block, f, x, y, d, a, 1, 0.97);
  // The bulk of the wave is moving to the right. Droplets leave in bands
  // and lose coherence as they fall back into the spray.
  const { dots, rnd, pick } = block;
  for (let j = 0; j < 726; j++) {
    const u = rnd(),
      t = rnd();
    const [x, y] = cap(0.34 + 0.63 * u);
    block.reserve(1);
    dots(Line.Spray, x, y, pick("..oo:**+."), 0.39 + 0.61 * rnd(), 4.9 + rnd() * 3.2, t * turn);
    block.reserve(1);
  }
  for (let j = 0; j < 222; j++) {
    const x = 127 + rnd() * 143,
      y = 308 + rnd() * 104;
    dots(Line.Spray, x, y, pick(":/~+.*"), 0.49 + 0.51 * rnd(), 3.8 + rnd() * 2.7, 0.19);
    block.reserve(3);
  }
}

function counter(block: Block) {
  const k = Line.Swell;
  const face = bezier(863, 704, [804, 632, 781, 563, 715, 558], [678, 555, 675, 568, 666, 605]);
  const under = bezier(389, 743, [621, 704, 726, 682, 720, 616], [717, 575, 678, 575, 668, 612]);
  swell(block, k, face, under, 48, 0.81, 4, 0.95);
  const head = bezier(837, 628, [807, 552, 764, 580, 735, 554], [707, 531, 668, 551, 664, 598]);
  froth(block, k, head, 15, 0.71, -1);
  for (let j = 0; j < 12; j++) {
    const m = 0.65 + j * 0.03;
    const [x, y] = head(m);
    tongue(block, k, x, y, 20 * block.rnd() + 11, PI * (0.9 - m * 0.28), -1, 0.88);
  }
  const low = bezier(862, 672, [738, 641, 770, 586, 723, 579], [696, 574, 685, 599, 671, 611]);
  froth(block, k, low, 9, 0.78, -1);
}

function foreground(block: Block) {
  // Near swells overlap. The water is printed last, on the same baseline.
  const s = Line.Flat;
  const arcs = [
    [
      bezier(
        -15,
        526,
        [135, 498, 154, 674, 307, 638],
        [448, 604, 456, 633, 597, 598],
        [686, 576, 707, 668, 824, 631],
        [1014, 569, 1024, 654, 1188, 611],
        [1323, 577, 1434, 641, 1486, 522],
      ),
      bezier(
        -24,
        676,
        [131, 636, 235, 692, 346, 668],
        [479, 647, 536, 729, 626, 662],
        [685, 619, 743, 736, 820, 685],
        [906, 628, 1109, 699, 1253, 648],
        [1349, 614, 1415, 657, 1492, 602],
      ),
      29,
      0.86,
    ],
    [
      bezier(
        -36,
        625,
        [169, 567, 206, 700, 386, 663],
        [592, 619, 644, 711, 812, 629],
        [950, 562, 1046, 672, 1136, 654],
        [1278, 624, 1339, 672, 1495, 568],
      ),
      bezier(
        -34,
        753,
        [141, 643, 219, 790, 395, 715],
        [541, 651, 676, 776, 813, 709],
        [918, 666, 1179, 780, 1275, 694],
        [1386, 595, 1471, 716, 1500, 579],
      ),
      31,
      0.96,
    ],
    [
      bezier(
        -49,
        674,
        [93, 610, 228, 748, 369, 706],
        [473, 673, 642, 696, 819, 669],
        [987, 644, 1122, 778, 1278, 672],
        [1397, 592, 1406, 676, 1486, 629],
      ),
      bezier(
        -5,
        767,
        [176, 703, 323, 787, 421, 759],
        [568, 717, 702, 777, 829, 739],
        [947, 711, 1200, 820, 1273, 773],
        [1381, 704, 1418, 761, 1510, 705],
      ),
      27,
      0.98,
    ],
  ] as const;
  for (const [upper, lower, steps, opacity] of arcs) {
    swell(block, s, upper, lower, steps, opacity, 6.9, 1);
    froth(block, s, upper, 8, 0.75, 1);
  }
  const foam = bezier(-20, 524, [131, 491, 136, 648, 246, 613], [345, 582, 446, 628, 501, 594]);
  froth(block, s, foam, 14, 0.87, 1);
  const wing = bezier(-30, 555, [28, 511, 119, 614, 122, 648]);
  froth(block, s, wing, 16, 0.91, 1);
  const lace = bezier(-4, 578, [95, 555, 112, 704, 242, 627]);
  froth(block, s, lace, 9, 0.91, 1);
  for (let j = 0; j < 548; j++) {
    const m = block.rnd();
    const [x, y] = foam(m);
    block.dots(
      Line.Wake,
      x,
      y,
      block.pick(".*+:.~"),
      0.58 + block.rnd() * 0.41,
      4.4 + block.rnd() * 2.3,
      0.21,
    );
    block.reserve(3);
  }
}

export function breakers(print: Imprint) {
  const block = new Block(2_243_859_370, print);
  counter(block);
  const k = Line.Flat;
  const shoulder = bezier(864, 665, [1058, 642, 1012, 592, 1197, 598], [1356, 603, 1308, 546, 1492, 548]);
  const underswell = bezier(776, 722, [1010, 716, 1173, 641, 1236, 644], [1436, 653, 1432, 565, 1500, 586]);
  swell(block, k, shoulder, underswell, 21, 0.78, 9, 0.99);
  froth(block, k, shoulder, 10, 0.81, -1);
  froth(
    block,
    k,
    bezier(772, 656, [1020, 582, 1038, 674, 1138, 639], [1234, 604, 1405, 688, 1498, 602]),
    9,
    0.93,
    -1,
  );
  froth(
    block,
    k,
    bezier(1103, 702, [1251, 745, 1243, 639, 1374, 663], [1425, 672, 1450, 639, 1475, 651]),
    9,
    0.94,
    -1,
  );
  breaker(block);
  foreground(block);
}
