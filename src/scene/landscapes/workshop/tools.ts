import { type V, Kind, PI, cos, sin, sqrt, abs } from "../../geometry/field";
import { casework, loose } from "./case";
import {
  type Press,
  flat,
  along,
  sub,
  length,
  wheel,
  tau,
  bezier,
  type Path,
  type Space,
  type ProfilePoint,
} from "./print";

function driver(press: Press, a: V, b: V, w: number, flatTip: boolean) {
  const axis = along(a, b),
    l = length(sub(a, b));
  const grip = l * 0.587;
  // A knurled palm cap, a separate centre grip and a rolled ferrule.
  const profile: ProfilePoint[] = [
    [0, 0],
    [0, w * 0.71],
    [3, w],
    [9, w],
    [12, w * 0.61],
    [15, w * 0.61],
    [16, w * 0.91],
    [21, w],
    [grip - 14, w * 0.87],
    [grip - 6, w],
    [grip, w],
    [grip + 3, w * 0.5],
    [grip + 9, w * 0.5],
    [grip + 12, w * 0.25],
    [l - 12, w * 0.25],
    [l - 8, w * 0.18],
    [l - 2, w * 0.13],
    [l, 0],
  ];
  press.lathe(axis, profile, 0.547, 17, 0.216, 0.728);
  for (let i = 0; i < 13; i++) {
    const t = (i * tau) / 13;
    press.line(wheel(axis, 0, 0, 24, w, t), wheel(axis, 0, 0, grip - 18, w * 0.91, t), 0.73, 0.844, 0.698);
    if (i % 3 === 0)
      for (let j = 0; j < 188; j++) {
        const a = t + 0.16 * (press.rnd() - 0.5),
          d = 28 + (grip - 51) * press.rnd();
        press.mark(wheel(axis, 0, 0, d, w * (1.09 - (0.13 * d) / grip), a), 0.817, 0.926);
      }
  }
  for (const z of [4, 7, grip - 19, grip - 16, grip - 6, grip - 3, grip + 3, grip + 6]) {
    press.circle(axis, 0, 0, z, z > grip ? w * 0.56 : w, 0.853, 0.77, 0.792);
  }
  press.line(axis(w * 0.21, 0, grip + 11), axis(w * 0.21, 0, l), 0.916, 0.831, 1.197);
  press.line(axis(-w * 0.21, 0, grip + 11), axis(-w * 0.21, 0, l), 0.738, 0.781, 1.041);
  const tip = (phase: number) => {
    for (const dir of [-1, 1]) {
      const x = dir * cos(phase),
        y = dir * sin(phase);
      press.line(axis(2 * x, 2 * y, l - 9), axis(3 * x, 3 * y, l), 0.873, 0.782, 1.234);
    }
  };
  tip(0.54);
  if (!flatTip) tip(0.54 + PI * 0.5);
}

function probe(press: Press, a: V, b: V) {
  const s = along(a, b),
    l = length(sub(a, b));
  press.lathe(
    s,
    [
      [0, 3.8],
      [21, 7],
      [24, 9],
      [l - 49, 7],
      [l - 48, 14],
      [l - 43, 14],
      [l - 42, 6.1],
      [l - 28, 3.4],
      [l - 26, 1.21],
      [l, 0],
    ],
    0.762,
    19,
    0.212,
    0.839,
  );
  for (let i = 0; i < 7; i++) press.circle(s, 0, 0, 2.4 + i * 2.7, 4.69 + i * 0.41, 0.894, 0.817, 0.935);
  for (let i = 0; i < 5; i++) press.circle(s, 0, 0, 29 + i * 6, 9, 0.631, 0.763, 0.623);
  press.line(s(0, 0, l - 26), s(0, 0, l), 0.818, 0.783, 1.46);
}

function board(press: Press) {
  const base = flat([1019, 14, 140], 0.104);
  const s: Space = (u, v, w = 0) => base(u, v + 0.093 * w, w - 0.093 * v);
  for (const x of [-74, 74]) press.rod(base(x, -36, -8), base(x, -36, 3), 3.7, 0.663);
  press.box(s, 0, 0, 164, 92, 3, -4, 0, 0.309, 0.824, 0.832);
  for (const x of [-75, 75])
    for (const y of [-38, 38]) {
      press.circle(s, x, y, 0.8, 4.3, 0.894, 0.877, 0.937);
      press.circle(s, x, y, 0.8, 2.4, 0.777, 0.737, 0.927);
    }
  // An exposed controller, with a fan of fine copper traces on both sides.
  press.box(s, -12, 1, 39, 39, 2, 1, 7, 0.684, 0.827, 0.952);
  press.mark(s(-23, -10, 7), 0.926, 1.21, "o");
  for (const d of [-1, 1])
    for (let i = 0; i < 10; i++) {
      const y = 3.63 * (i - 4.5);
      press.line(s(-12 + y, d * 19, 6), s(-12 + y, d * 25, 1), 0.967, 0.82, 1.29);
      press.line(s(-12 + 19 * d, y, 6), s(-12 + 25 * d, y, 1), 0.946, 0.83, 1.29);
      const x0 = -12 + d * 25,
        x1 = -12 + d * (28 + 0.63 * i),
        a = y * 0.61;
      press.line(s(x0, y, 1), s(x1, y, 1), 0.711, 0.78, 0.825);
      press.line(s(x1, y, 1), s(x1 + d * abs(a), y + a, 1), 0.689, 0.76, 0.76);
      press.line(s(x1 + d * abs(a), y + a, 1), s(d * (49 + i * 1.6), y + a, 1), 0.632, 0.738, 0.811);
    }
  for (let i = 0; i < 19; i++) {
    const x = -62 + i * 6.66;
    press.line(s(x, 34, 0.5), s(x, 45, 0.4), 0.617, 0.743, 1.26);
    press.mark(s(x, 31, 0.6), 0.861, 0.889, "o");
    press.mark(s(x, -35, 0.6), 0.788, 0.913, "o");
  }
  for (const [x, y, a, b] of [
    [-60, -22, 13, 16],
    [-61, 7, 13, 18],
    [31, -24, 24, 8],
    [32, -10, 19, 8],
    [37, 8, 19, 13],
  ]) {
    press.box(s, x, y, a, b, 1.21, 0.2, 6, 0.698, 0.869, 0.826);
    for (const d of [-1, 1])
      press.line(
        s(x - a * 0.31, y + d * b * 0.51, 6),
        s(x - a * 0.31, y + d * b * 0.7, 1),
        0.771,
        0.83,
        0.917,
      );
  }
  for (const [x, y, h, r] of [
    [59, 6, 16, 7.2],
    [54, -14, 19, 6.2],
    [69, -19, 16, 4.7],
  ]) {
    const c = along(s(x, y), s(x, y, 1));
    press.lathe(
      c,
      [
        [0, r],
        [h, r],
        [h + 1, r - 1],
        [h + 1, 0],
      ],
      0.739,
      14,
      0.241,
      0.791,
    );
    press.circle(c, 0, 0, h * 0.74, r + 0.17, 0.86, 0.827, 0.717);
    press.line(c(-r * 0.57, 0, h + 1), c(r * 0.57, 0, h + 1), 0.682, 0.781, 0.99);
    press.line(c(0, -r * 0.57, h + 1), c(0, r * 0.57, h + 1), 0.653, 0.782, 1.01);
  }
}

function handle(press: Press, path: Path, r: number) {
  let old: V[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26,
      axis = along(path(t), path(t + 0.004));
    const row = Array.from({ length: 14 }, (_, j) => wheel(axis, 0, 0, 0, r, (tau * j) / 14));
    if (i > 0) press.bridge(old, row, 0.449, 0.193);
    if (i % 6 === 0) press.circle(axis, 0, 0, 0, r, 0.379, 0.831, 0.692);
    old = row;
  }
  // Tangent strokes describe the two silhouette edges of the handle.
  for (const side of [-1, 1]) {
    press.path(
      (t) => {
        const [x, h, d] = path(t),
          [u, v] = path(t + 0.003);
        const dx = u - x,
          dy = v - h,
          scale = ((r + 0.46) * side) / Math.hypot(dx, dy);
        return [x + dy * scale, h - dx * scale, d + 2.01];
      },
      143,
      0.781,
      0.886,
    );
  }
}

function coffee(press: Press) {
  const s = flat([1339, 0, 155]);
  press.lathe(
    s,
    [
      [7, 29],
      [2, 31],
      [2, 36],
      [6, 37],
      [11, 39],
      [102, 46],
      [111, 47],
      [114, 45],
      [114, 41],
      [110, 40],
      [91, 39],
      [91, 0],
    ],
    0.268,
    57,
    0.124,
    0.673,
  );
  // Follow the glaze around the vessel. Leave a strip of light along
  // its left flank and let a darker ellipse describe the coffee.
  for (let i = 0; i < 123; i++) {
    const t = 0.229 + (i / 122) * PI;
    const light = 0.395 + 0.232 * cos(t - 0.23) + 0.409 * abs(cos(t));
    for (let j = 0; j < 31; j++) {
      const h = 11 + 95 * press.rnd(),
        a = t + 0.021 * sin(h * 0.158 + i);
      press.mark(wheel(s, 0, 0, h, 39.64 + (h - 11) * 0.079, a), light * (0.39 + 0.473 * press.rnd()), 0.898);
    }
  }
  for (const side of [0.229, PI + 0.229]) {
    press.line(wheel(s, 0, 0, 6, 37.46, side), wheel(s, 0, 0, 111, 47.41, side), 0.948, 0.931, 1.477);
  }
  for (const h of [19.42, 23.5, 91.74]) press.circle(s, 0, 0, h, 40 + (h - 12) * 0.077, 0.493, 0.788, 0.867);
  for (let i = 0; i < 1441; i++) {
    const a = tau * press.rnd(),
      r = sqrt(press.rnd());
    press.mark(wheel(s, 0, 0, 94, 39.7 * r, a), 0.613 + 0.22 * sin(a * 3 + 13 * r), 0.829);
  }
  for (const h of [13, 17, 101, 104, 113]) {
    press.circle(s, 0, 0, h, h > 80 ? 46.5 : 39.5, 0.733, 0.853, 1.01);
  }
  for (let j = 0; j < 2; j++) {
    const q = j * 1.31;
    press.path((t) => wheel(s, 0, 0, 95, 11 + 14 * t, t * 7.9 + q), 123, 0.928, 0.819, ".");
  }

  handle(press, bezier(s(-40, 0, 93), s(-94, 33, 117), s(-97, 36, 26), s(-38, 0, 25)), 6.7);
  // Two very fine curls of vapour, almost lost against the case behind.
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 293; i++) {
      const t = press.rnd();
      const a = 12 * sin(7 * t + 2.7 * j);
      press.mark(s(-17 + 22 * j + a + press.rnd() * 4, 7 + 2 * a, 113 + t * 77), 0.374 * (1 - t), 0.963, ".");
    }
  }
}

function solder(press: Press) {
  const s = flat([537, 0, 372]);
  press.lathe(
    s,
    [
      [0, 32],
      [5, 36],
      [9, 36],
      [9, 29],
      [48, 29],
      [48, 37],
      [55, 37],
      [55, 12],
      [0, 12],
    ],
    0.489,
    37,
    0.11,
  );
  for (let i = 0; i < 15; i++) press.circle(s, 0, 0, 11 + i * 2.46, 29.3, 0.73, 0.756, 0.731);
  press.circle(s, 0, 0, 56, 30, 0.767, 0.808, 0.871);
  for (let j = 0; j < 6; j++) {
    const a = (PI * j) / 3;
    press.line(wheel(s, 0, 0, 56, 16, a), wheel(s, 0, 0, 56, 30, a), 0.764, 0.84, 0.944);
  }
  press.cable(bezier(s(-22, 19, 24), s(-65, 16, 8), [391, 2, 412], [345, 2, 376]), 1.43, 0.756);
  press.cable(bezier([345, 2, 376], [292, 2, 329], [249, 2, 391], [143, 1, 406]), 1.41, 0.655);
  press.cable(bezier(s(21, 19, 11), s(41, 36, 2), [635, 3, 417], [698, 4, 392]), 1.57, 0.685);
  press.cable(bezier([698, 4, 392], [737, 4, 364], [795, 2, 407], [829, 2, 362]), 1.56, 0.674);
}

function shadow(press: Press, s: Space, a: number, b: number, n: number, tone: number) {
  for (let i = 0; i < n; i++) {
    const t = tau * press.rnd(),
      r = sqrt(press.rnd());
    press.mark(
      s(a * r * cos(t), b * r * sin(t), 1),
      tone * (1 - r * r),
      0.85 + 0.246 * press.rnd(),
      press.rnd() < 0.46 ? "-" : undefined,
    );
  }
}

export function instruments(press: Press) {
  press.kind = Kind.Film;
  // Pool the shadows slightly forward and to the right of each foot.
  for (const [x, h, d, a, b, n, tone, t] of [
    [1419, 0, -148, 224, 109, 2451, 0.777, 0.334],
    [737, 0, -192, 109, 48, 1821, 0.934, -0.214],
    [1356, 0, 165, 94, 58, 1975, 0.889, 0.07],
    [560, 0, 381, 74, 42, 839, 0.768, 0.13],
    [795, 1, 302, 163, 75, 2648, 0.882, 0.134],
    [1037, 6, 151, 119, 51, 1693, 0.756, 0.146],
    [1052, 1, 359, 133, 24, 1893, 0.924, 0.455],
    [1141, 1, 295, 119, 16, 1467, 0.851, 0.62],
  ])
    shadow(press, flat([x, h, d], t), a, b, n, tone);
  casework(press);
  press.kind = Kind.Cross;
  board(press);
  probe(press, [1212, 12, 166], [1061, 18, 151]);
  driver(press, [1129, 14, 397], [932, 8, 296], 14, true);
  driver(press, [1223, 12, 351], [1034, 11, 220], 11.32, false);
  loose(press);
  press.kind = Kind.Film;
  coffee(press);
  solder(press);
  // A jumper has come off the board. The two little pressed ferrules
  // leave a short bright stretch of exposed pin at each end.
  press.cable(bezier([919, 12, 141], [873, 15, 114], [874, 11, 166], [899, 11, 167]), 1.67, 0.711);
  press.cable(bezier([899, 11, 167], [943, 12, 169], [873, 10, 204], [909, 10, 232]), 1.63, 0.697);
  for (const [a, b, c] of [
    [
      [917, 12, 140],
      [927, 12, 143],
      [934, 13, 145],
    ],
    [
      [909, 10, 232],
      [917, 10, 238],
      [925, 10, 244],
    ],
  ] as V[][]) {
    press.rod(a, b, 2.64, 0.717);
    press.line(b, c, 0.823, 0.807, 1.09);
  }
}
