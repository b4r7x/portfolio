import { type V, Kind, PI, cos, sin } from "../../geometry/field";
import { type Press, flat, along, wheel, outline, tau, type Space } from "./print";

function screw(press: Press, s: Space, x: number, y: number, d: number, a: number, l: number) {
  const tip = s(x + l * cos(a), y + l * sin(a), d);
  const axle = along(s(x, y, d), tip);
  press.lathe(
    axle,
    [
      [0, 0],
      [0, 3.8],
      [3, 4.27],
      [5, 1.98],
      [l - 1, 1.68],
      [l, 0],
    ],
    0.729,
    12,
    0.26,
    0.896,
  );
  for (let j = 6; j < l - 1; j += 2.47) press.circle(axle, 0, 0, j, 2.2, 0.747, 0.815, 0.698);
}

function cell(press: Press, s: Space, x: number, y: number, r: number) {
  const axle = along(s(x, y, 0), s(x, y, 1));
  press.lathe(
    axle,
    [
      [0, r],
      [5, r],
      [6, r - 0.97],
      [6, 0],
    ],
    0.631,
    26,
    0.173,
    0.789,
  );
  press.circle(axle, 0, 0, 6.1, r * 0.73, 0.68, 0.77, 0.864, ".");
  press.line(axle(-4, 0, 6.2), axle(4, 0, 6.2), 0.861, 0.88, 1.16);
  press.line(axle(0, -4, 6.2), axle(0, 4, 6.2), 0.861, 0.88, 1.16);
}

function lid(press: Press, s: Space) {
  // The cover tilts back on the long side of the tray. Spring clips
  // hold the spare bits clear of the latch when the box folds shut.
  const inside: Space = (u, v, w = 0) => s(u, -58 - 0.531 * v + 0.847 * w, 19 + 0.847 * v + 0.531 * w);
  press.box(inside, 0, 53, 191, 106, 9, -7, -1, 0.207, 0.632, 0.754);
  press.rim(outline(inside, 0, 53, 179, 93, 7, 0.2), 0.726, 0.835, 0.682);
  press.plate(inside, 0, 53, 167, 82, 5, 0.3, 0.162, 0.452, 0.056);
  for (let j = 0; j < 5; j++) {
    const x = -76 + j * 35;
    press.line(inside(x, 91, 0.76), inside(x + 9, 76, 0.76), 0.394, 0.89, 0.896);
    press.line(inside(x + 4, 91, 0.76), inside(x + 13, 76, 0.76), 0.234, 0.819, 0.713);
  }
  for (const a of [-1, 1]) {
    press.box(inside, 62 * a, 103, 19, 6, 1, 1, 3, 0.672, 0.772);
    press.rod(s(a * 70 - 14, -58, 19), s(a * 70 + 14, -58, 19), 3.58, 0.85, 12);
  }
  press.box(inside, 0, 36, 151, 23, 3, 0.61, 6.5, 0.638, 0.779, 0.68);
  for (let i = 0; i < 8; i++) {
    const x = -63 + 18 * i;
    press.plate(inside, x, 36, 12, 16, 2, 6.68, 0.243, 0.726, 0.094);
    if (i === 5) continue;
    const a = along(inside(x, 25, 9), inside(x, 42, 9));
    const h = 41 + 7 * sin(i * 0.94);
    press.lathe(
      a,
      [
        [0, 4],
        [12, 4],
        [15, 5],
        [20, 5],
        [23, 3.1],
        [h - 6, 3.1],
        [h, 1],
        [h, 0],
      ],
      0.625,
      8,
      0.198,
      0.683,
    );
    for (const dir of [-1, 1]) {
      press.line(a(4.5 * dir, 0, 15), a(4.5 * dir, 0, 20), 0.829, 0.836, 0.916);
      press.line(a(3.1 * dir, 0, 23), a(3.1 * dir, 0, h - 5), 0.791, 0.89, 0.962);
    }
    press.line(a(0, 4, 9), a(0, 4, 15), 0.662, 0.91, 0.94, "-");
    if (i % 2 === 0) press.line(a(-2, 0, h - 1), a(2, 0, h - 1), 0.978, 0.807, 0.938);
  }
}

export function casework(press: Press) {
  const box = flat([770, 7, 290], 0.126);
  press.kind = Kind.Cross;
  // Separate mouldings at the outer lip and the floor leave the lid open.
  const edge = outline(box, 0, 0, 191, 125, 9, 19);
  press.bridge(outline(box, 0, 0, 185, 119, 8, 0), edge, 0.583, 0.161);
  press.rim(edge, 0.913, 0.934, 0.878);
  press.bridge(outline(box, 0, 0, 181, 114, 7, 19), outline(box, 0, 0, 174, 108, 5, 4), 0.519, 0.194);
  press.plate(box, 0, 0, 174, 108, 5, 4, 0.32, 0.646, 0.114);
  press.rim(outline(box, 0, 0, 181, 114, 7, 19), 0.788, 0.841, 0.84);
  lid(press, box);
  for (const x of [-32, 33]) press.box(box, x, 0, 3.2, 112, 1, 4, 17, 0.479, 0.607);
  for (const x of [-60, 59]) press.box(box, x, -2, 53, 3.6, 0.6, 4, 15, 0.489, 0.644);
  for (const x of [-59, 60]) {
    press.box(box, x, 63, 18, 8, 1, 6, 17, 0.639, 0.712);
    press.line(box(x - 6, 67, 13), box(x + 6, 67, 13), 0.947, 0.839, 0.971);
  }
  for (let i = 0; i < 8; i++) {
    const a = PI * (i * 0.719);
    screw(
      press,
      box,
      -64 + 12 * sin(i * 1.35),
      -29 + 12 * cos(i * 2.9),
      8 + i * 0.51,
      a,
      12 + 5 * press.rnd(),
    );
  }

  cell(press, (u, v, w = 0) => box(u, v, 4 + w), -61, 25, 17);
  cell(press, (u, v, w = 0) => box(u, v, 9 + w), -54, 18, 12.7);
  for (let j = 0; j < 2; j++) {
    const x = -12 + 25 * j;
    // Cylindrical cells, reversed as in a series-connected battery pack.
    const d = j ? 1 : -1;
    const cyl = along(box(x, d * 41, 15), box(x, -d * 41, 15));
    press.lathe(
      cyl,
      [
        [0, 0],
        [0, 9],
        [3, 11],
        [77, 11],
        [80, 9],
        [80, 4],
        [83, 4],
        [83, 0],
      ],
      0.527,
      18,
      0.149,
      0.708,
    );
    for (const t of [9, 14, 66, 69, 71]) press.circle(cyl, 0, 0, t, 11.31, 0.861, 0.819, 0.684);
    press.line(box(x - 7, -34, 24), box(x - 7, 33, 24), 0.681, 0.829, 0.704);
    press.mark(box(x, d * 16, 26), 0.939, 1.22, "-");
    press.mark(box(x, -d * 16, 26), 0.959, 1.26, "+");
  }
  for (let j = 0; j < 3; j++) {
    const x = 45 + j * 14;
    const cyl = along(box(x, -37, 11), box(x, -12, 11));
    press.lathe(
      cyl,
      [
        [0, 0],
        [0, 5],
        [22, 5],
        [22, 0],
      ],
      0.714,
      12,
      0.214,
      0.717,
    );
    press.circle(cyl, 0, 0, 17, 5.23, 0.839);
    for (const s of [-1, 1]) press.line(box(x + 2 * s, -16, 11), box(x + 3 * s, -7, 7), 0.763, 0.76, 0.841);
  }
  const ic = box(56, 24, 7);
  press.box(box, 56, 24, 30, 19, 1, 4.1, 10, 0.774, 0.972, 0.864);
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) {
      const x = ic[0] + (i - 2.5) * 4.19,
        y = ic[1] + 1,
        z = ic[2] + s * 8.6;
      press.line([x, y, z], [x, y - 3, z + 7 * s], 0.94, 0.894, 1.35);
    }
  press.kind = Kind.Film;
}

export function loose(press: Press) {
  const ground = flat([0, 8, 0]);
  for (const [x, y, a, l] of [
    [911, 332, -0.44, 20],
    [894, 343, -2.5, 26],
    [877, 324, 1.41, 16],
    [927, 358, 1.08, 14],
  ]) {
    screw(press, ground, x, y, -3, a, l);
  }
  const washer = (q: V) => {
    const ax = flat(q);
    press.circle(ax, 0, 0, 0, 8.7, 0.765, 0.832, 1.12);
    press.circle(ax, 0, 0, 0, 4.2, 0.741, 0.807, 0.94);
    for (let i = 0; i < 37; i++)
      press.mark(wheel(ax, 0, 0, 0, 4.29 + 4.3 * press.rnd(), tau * press.rnd()), 0.577, 0.869);
  };
  washer([866, 3, 352]);
  washer([938, 4, 331]);
}
