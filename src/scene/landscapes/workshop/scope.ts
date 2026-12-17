import { type V, Kind, PI, cos, sin, abs, ease, floor, max } from "../../geometry/field";
import { type Press, along, bezier, outline, tau, upright, wheel, type Space } from "./print";

function screw(press: Press, s: Space, x: number, y: number, d: number, r = 2.61) {
  press.circle(s, x, y, d, r, 0.769, 0.817, 1.04, ".");
  const a = PI * press.rnd();
  press.line(wheel(s, x, y, d, r, a), wheel(s, x, y, d, r, a + PI), 0.964, 0.776, 0.94);
}

function indicator(press: Press, s: Space, x: number, y: number, d: number, r: number) {
  press.circle(s, x, y, d, r + 1.57, 0.733, 0.77, 0.94);
  const k = press.kind;
  press.kind = Kind.Chapel;
  for (let i = 0; i < r * 11; i++) {
    const a = tau * press.rnd(),
      u = press.rnd();
    press.mark(wheel(s, x, y, d + 0.5, r * u, a), 1 - 0.4 * u, 0.89, "*");
    press.mark(wheel(s, x, y, d + 0.5, r * (1 + 1.38 * u), a), 0.32 * (1 - u), 0.934, ".");
  }
  press.kind = k;
}

function knob(press: Press, s: Space, x: number, y: number, d: number, r: number, angle: number) {
  const axial = along(s(x, y, d), s(x, y, d + 1)),
    h = r * 0.816;
  for (let i = 0; i <= 28; i++) {
    const a = -0.23 * PI + (i * 1.46 * PI) / 28;
    press.line(
      wheel(s, x, y, d, r + 3.4, a),
      wheel(s, x, y, d, r + (i % 4 ? 5.4 : 9.1), a),
      0.818,
      0.769,
      1.23,
    );
  }
  press.lathe(
    axial,
    [
      [0, r],
      [h * 0.868, r],
      [h, r * 0.91],
      [h, 0],
    ],
    0.48,
    24,
    0.161,
    0.827,
  );
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * tau;
    press.line(wheel(axial, 0, 0, 0.4, r, a), wheel(axial, 0, 0, h * 0.84, r, a), 0.744, 0.84, 0.68);
  }
  press.circle(axial, 0, 0, h, r * 0.731, 0.571, 0.76, 0.891);
  press.line(
    wheel(axial, 0, 0, h + 0.1, r * 0.14, angle),
    wheel(axial, 0, 0, h + 0.1, r * 0.91, angle),
    0.982,
    0.87,
    1.37,
  );
}

function jack(press: Press, s: Space, x: number, y: number, connected: boolean, r = 9.16) {
  const axial = along(s(x, y, 0), s(x, y, 1));
  press.lathe(
    axial,
    [
      [1, r],
      [4, r],
      [4, r * 0.61],
      [2, 0],
    ],
    0.579,
    19,
    0.139,
    0.85,
  );
  if (!connected) return;
  press.lathe(
    axial,
    [
      [4, r * 0.52],
      [10, r * 0.51],
      [11, r * 0.79],
      [24, r * 0.79],
      [26, r * 0.5],
      [32, 2.4],
      [32, 0],
    ],
    0.769,
    14,
    0.22,
  );
  for (let i = 0; i < 4; i++) press.circle(axial, 0, 0, 13 + 3.07 * i, r * 0.807, 0.912, 0.78, 0.951);
}

function chassis(press: Press, s: Space, w: number, h: number, depth: number, handle: number) {
  press.box(s, 0, h * 0.5, w, h, 7, -depth, 0, 0.129, 0.428, 0.792);
  // Two seams cross the bent steel casing and return down its sides.
  for (const z of [-depth * 0.31, -depth * 0.91]) {
    press.line(s(-w * 0.5 + 7, h, z), s(w * 0.5 - 7, h, z), 0.573, 0.78, 0.928);
    for (const side of [-1, 1]) {
      const x = side * (w * 0.5 - 1.6);
      press.line(s(x, 7, z), s(x, h - 7, z), 0.59, 0.881, 0.913);
    }
  }
  press.rim(outline(s, 0, h * 0.5, w - 7, h - 6, 5, 0.3), 0.662, 0.91, 0.795);
  press.rim(outline(s, 0, h * 0.5, w, h, 7, -12), 0.747, 0.84, 0.752);
  for (const a of [-1, 1]) {
    for (const b of [11, h - 11]) screw(press, s, a * (w * 0.5 - 11), b, 0.6);
    press.box(s, a * (w * 0.5 - 31), -3, 32, 8, 2, -33, -9, 0.82, 0.88, 0.84);
  }
  for (let i = 0; i < 18; i++) {
    const x = -w * 0.379 + i * w * 0.031;
    press.line(
      s(x, h + 0.56, -depth * 0.83),
      s(x, h + 0.56, -depth * 0.47),
      0.658,
      0.827,
      0.737,
      undefined,
      1.31,
    );
  }
  const side = w * 0.5 * (w > 200 ? -1 : 1);
  for (let j = 0; j < 20; j++) {
    const y = h * (0.265 + 0.025 * j);
    press.line(s(side, y, -depth * 0.87), s(side, y, -depth * 0.237), 0.571, 0.749, 0.39);
  }
  if (handle) {
    for (const a of [-1, 1]) {
      const x = a * handle;
      press.rod(s(x, h, -depth * 0.52), s(x, h + 16, -depth * 0.37), 3.7, 0.703);
    }
    const a = s(-handle - 1, h + 16, -depth * 0.37),
      b = s(handle + 1, h + 16, -depth * 0.37);
    press.rod(a, b, 4.27, 0.747);
  }
}

function graticule(press: Press, s: Space) {
  const x = -56,
    y = 163,
    h = 142,
    w = 198;
  // Recessed bezel, sealing gasket and curved glass. The phosphor
  // sits a little behind the front lip of the moulded plastic.
  press.box(s, x, y, w + 21, h + 21, 18, 0, 9, 0.491, 0.638, 0.837);
  press.rim(outline(s, x, y, w + 13, h + 13, 17, 9.3), 0.839, 0.948, 1.21);
  press.plate(s, x, y, w + 4, h + 4, 17, 13, 0.019, 0.641, 0.039);
  press.rim(outline(s, x, y, w - 3, h - 3, 17, 13.4), 0.791, 0.898, 0.913);
  const glass = (u: number, v: number): V =>
    s(x + u * 89 * (1 - 0.038 * v * v), y + v * 60 * (1 - 0.043 * u * u), 14 + 6 * (1 - u * u) * (1 - v * v));
  for (let j = -5; j <= 5; j++) {
    press.path((t) => glass(j / 5, 2 * t - 1), 74, j ? 0.376 : 0.627, 0.874, j ? "." : "|");
  }
  for (let j = -4; j <= 4; j++) {
    press.path((t) => glass(t * 2 - 1, j / 4), 105, j ? 0.364 : 0.637, 0.857, j ? "." : "-");
  }
  for (let i = 0; i <= 50; i++) {
    const t = i / 25 - 1;
    const d = i % 5 === 0 ? 0.054 : 0.024;
    press.line(glass(t, d), glass(t, -d), 0.507, 0.807, 0.69, "|");
    press.line(glass(-d * 0.7, t), glass(d * 0.7, t), 0.495, 0.778, 0.82, "-");
  }
  const wave = (u: number) => {
    const phase = u * 19.54;
    const error = ease(0.493, 0.666, u);
    const normal = 0.451 * sin(phase) + 0.147 * sin(2 * phase - 0.71);
    const kick = max(0, 1 - abs(u - 0.573) * 29);
    const drop = ease(0.61, 0.732, u);
    return (
      normal * (1 - 0.961 * drop) + 1.314 * kick - error * 0.22 + error * 0.053 * sin(phase * 7) * cos(28 * u)
    );
  };
  const at = (t: number, d = 0) => glass(t * 2 - 1, wave(t) + d);
  press.kind = Kind.Meadow;
  for (let i = 0; i < 703; i++) {
    const t = (i + press.rnd()) / 703;
    if ((t > 0.706 && t < 0.742) || (t > 0.786 && t < 0.825)) continue;
    const v = press.rnd() - 0.5;
    press.mark(at(t, 0.033 * v), 0.925 + 0.12 * press.rnd(), 0.936, press.rnd() < 0.31 ? "." : undefined);
    press.mark(at(t, 0.191 * v), 0.423 * (1 - 1.6 * abs(v)), 1.09, ".");
    if (t > 0.53 && t < 0.69 && press.rnd() < 0.53) press.mark(at(t, v * 0.32), 0.39, 0.783, ":");
    if (abs(t - 0.573) < 0.034) press.line(at(t), at(t + 0.00156), 0.912, 0.854, 1.36, ".");
  }
  press.kind = Kind.Film;
  // Ruler labels are individual engraved glyphs, fixed to the bezel.
  for (const i of [-1, 1]) {
    press.mark(s(x + i * 76, y + 73, 14), 0.764, 0.916, i > 0 ? "+" : "-");
    press.line(s(x + i * 53, y + 75, 14), s(x + i * 63, y + 75, 14), 0.572, 0.736, 0.941);
  }
}

export function scope(press: Press) {
  press.kind = Kind.Film;
  const s = upright([1401, 6, -168], 0.334);
  chassis(press, s, 334, 263, 211, 74);
  graticule(press, s);
  for (let j = 0; j < 3; j++) {
    const x = -127 + 65 * j;
    press.line(s(x - 25, 67, 1), s(x + 22, 67, 1), 0.612, 0.76, 0.621, "-");
    if (j === 0) jack(press, s, x, 35, true, 11.3);
    else knob(press, s, x, 35, 1, 16.3, 1.12 + j * 1.61);
    press.mark(s(x + 20, 56, 1), 0.616, 0.91, j ? "~" : "+");
  }
  for (let i = 0; i < 3; i++) {
    const x = 22 + 14 * i;
    press.box(s, x, 22, 10, 19, 1, 1, 6, 0.692, 0.829, 0.915);
    indicator(press, s, x, 41, 1, 2.27);
  }
  for (const i of [63, 129]) {
    knob(press, s, i, 207, 1, 19.1, 2.13);
    knob(press, s, i, 133, 1, 16.2, 0.72);
    jack(press, s, i, 74, false, 9.3);
    indicator(press, s, i - 9, 243, 1, 3.54);
  }
  press.line(s(55, 7, 1), s(55, 69, 1), 0.512, 0.73, 0.756);
  // The probe lead falls off the left socket and curls forward on the mat.
  press.cable(bezier(s(-127, 35, 32), s(-145, 10, 59), [1264, 9, -65], [1244, 8, -17]), 2.67, 0.799);
  press.cable(bezier([1244, 8, -17], [1236, 8, 54], [1275, 12, 126], [1212, 12, 166]), 2.71, 0.812);
}

export function supply(press: Press) {
  const s = upright([725, 7, -217], -0.214);
  press.kind = Kind.Film;
  chassis(press, s, 164, 151, 154, 38);
  press.box(s, -22, 100, 98, 72, 5, 0, 6, 0.397, 0.614, 0.812);
  press.plate(s, -22, 101, 89, 61, 3, 8.35, 0.043, 0.786, 0.049);
  // Analogue voltmeter with mirrored arc, coarse and fine scale.
  for (let i = 0; i <= 40; i++) {
    const a = 0.819 + (1.503 * i) / 40;
    const l = i % 5 === 0 ? 8.1 : 3.47;
    press.line(wheel(s, -22, 67, 8, 51, a), wheel(s, -22, 67, 8, 51 - l, a), 0.716, 0.795, 0.951);
    if (i % 10 === 0) press.mark(wheel(s, -22, 67, 8, 55.8, a), 0.737, 0.833, String(4 - floor(i / 10)));
  }
  press.path((t) => wheel(s, -22, 67, 8, 41, 0.79 + 1.556 * t), 61, 0.58, 0.77, ".");
  press.mark(s(-20, 92, 9.14), 0.912, 1.38, "V");
  press.circle(s, -22, 77, 8, 4.1, 0.818, 0.793, 1.24);
  press.line(s(-22, 77, 9), s(-49, 112, 9), 0.84, 0.889, 1.356);
  knob(press, s, 51, 94, 1, 17.4, 1.94);
  indicator(press, s, 46, 129, 1, 3.16);
  indicator(press, s, 60, 129, 1, 3.16);
  for (let j = 0; j < 3; j++) {
    const x = -53 + 31 * j;
    press.mark(s(x, 47, 1), 0.915, 1.25, "-o+"[j]);
    jack(press, s, x, 27, j !== 1, 8.34);
  }
  press.box(s, 48, 31, 26, 34, 2, 0, 4, 0.65, 0.79, 0.841);
  press.box(s, 48, 31, 17, 24, 1, 4, 8, 0.456, 0.891, 0.89);
  press.circle(s, 48, 27, 8.53, 3.16, 0.879, 0.79);
  press.line(s(48, 34, 8.54), s(48, 40, 8.54), 0.821, 0.958, 1.12, "|");
  // Both leads lie slack on the table under the raised palm. They end
  // on the front plane of Brokebot's housing, just over the clamp.
  press.cable(bezier(s(-53, 27, 32), [673, 12, -76], [751, 12, -71], [830, 12, -37]), 2.27, 0.837);
  press.cable(bezier(s(9, 27, 32), [764, 13, -86], [801, 14, -78], [848, 14, -66]), 2.42, 0.952);
  press.cable(bezier([830, 12, -37], [907, 12, -5], [903, 12, 64], [939, 13, 65]), 2.28, 0.838);
  press.cable(bezier([848, 14, -66], [895, 14, -44], [910, 14, 24], [939, 16, 24]), 2.41, 0.948);
  press.kind = Kind.Cross;
  for (const x of [985, 1007]) {
    const socket = along([x, 32.4, 16.3], [x, 33.2, 18.3]);
    press.lathe(
      socket,
      [
        [0, 6.8],
        [3.3, 6.8],
        [3.3, 4.2],
        [11, 4.2],
        [14, 2.4],
        [14, 0],
      ],
      0.669,
      15,
      0.141,
      0.763,
    );
  }
  press.cable(bezier([939, 13, 65], [979, 14, 63], [993, 21, 30], [1007, 37.6, 29.3]), 2.27, 0.894);
  press.cable(bezier([939, 16, 24], [967, 18, 24], [969, 36, 33], [985, 37.6, 29.3]), 2.41, 0.933);
}
