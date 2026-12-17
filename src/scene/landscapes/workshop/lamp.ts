import { type V, Kind, between, cos, sin, sqrt } from "../../geometry/field";
import {
  type Press,
  camera,
  wheel,
  tau,
  along,
  add,
  sub,
  unit,
  length,
  cross,
  upright,
  bezier,
  type Space,
} from "./print";

function hinge(press: Press, c: V, r: number) {
  const axle = along(add(c, [0, 0, -13]), add(c, [0, 0, 21]));
  press.lathe(
    axle,
    [
      [0, r],
      [19, r],
      [22, r * 0.87],
      [22, r * 0.37],
      [26, r * 0.37],
      [26, 0],
    ],
    0.628,
    22,
    0.152,
    0.839,
  );
  press.circle(axle, 0, 0, 23, r * 0.679, 0.862, 0.847);
  press.line(axle(-r * 0.21, -r * 0.17, 26), axle(r * 0.21, r * 0.17, 26), 0.973, 0.948, 1.14);
}

function arm(press: Press, a: V, b: V, w: number, above: number) {
  const n = unit(sub(b, a)),
    d = length(sub(b, a));
  const side = unit(cross(n, [0, 0, 1]));
  for (const s of [-1, 1]) {
    const left = add(a, side, w * s),
      right = add(b, side, w * s);
    press.rod(left, right, 3.98, 0.83);
    press.line(add(left, [0, 0, 4]), add(right, [0, 0, 4]), 0.624, 0.824, 0.718, undefined, 1.41);
  }
  for (const t of [0.09, 0.91]) {
    const mid = between(a, b, t);
    press.rod(add(mid, side, w + 1), add(mid, side, -w - 1), 2.19, 0.836);
  }
  const hook = add(a, side, w * above);
  const tip = add(b, side, -w * above);
  const u = between(hook, tip, 0.118),
    v = between(hook, tip, 0.67);
  const spring = along(u, v),
    h = length(sub(v, u));
  press.line(hook, add(u, side, -4), 0.895, 0.933, 0.841);
  const coils = Math.floor(d * 0.091);
  press.path((t) => wheel(spring, 0, 0, t * h, 4.2, t * coils * tau), coils * 15, 0.847, 0.807);
  press.line(add(v, side, -4), tip, 0.91, 0.927, 0.919);
  press.line(add(v, side, -2), tip, 0.473, 0.79, 0.617);
}

export function loupe(press: Press) {
  press.kind = Kind.Film;
  // The spring-balanced arm is anchored to the rear rail of the bench.
  const a: V = [818, 44, -377],
    b = camera(682, 222, -194),
    c = camera(814, 119, -141);
  const post = along([818, 0, -377], [818, 61, -377]);
  press.lathe(
    post,
    [
      [0, 31],
      [9, 31],
      [13, 26],
      [14, 14],
      [42, 13],
      [44, 0],
    ],
    0.754,
    28,
    0.191,
  );
  press.rod([820, 34, -377], [843, 34, -379], 2.96, 0.821);
  press.rod([844, 27, -379], [844, 42, -379], 3.1, 0.677);
  arm(press, a, b, 10.26, 1);
  arm(press, b, c, 8.48, -1);
  press.cable(bezier(add(a, [9, -8, -4]), [876, 204, -356], camera(659, 262, -216), b), 1.69, 0.728);
  press.cable(bezier(b, camera(731, 139, -229), camera(778, 128, -173), c), 1.62, 0.742);
  hinge(press, a, 13.2);
  hinge(press, b, 15.2);
  hinge(press, c, 11.4);
  const lens: Space = (u, v, w = 0) =>
    camera(
      924 + 0.962 * u + 0.122 * v + 0.248 * w,
      184 - 0.273 * u + 0.438 * v + 0.855 * w,
      -74 - 0.891 * v + 0.457 * w,
    );
  const h = lens(-92, -12, -6);
  press.rod(c, h, 5.23, 0.752);
  press.cable(bezier(c, camera(833, 136, -105), camera(782, 188, -123), h), 1.76, 0.744);
  hinge(press, h, 9.82);
  // The lamp is turned on a spindle, with a transparent central lens.
  press.lathe(
    lens,
    [
      [-19, 66],
      [-23, 78],
      [-21, 93],
      [-13, 101],
      [3, 103],
      [8, 99],
      [9, 95],
      [6, 91],
      [6, 72],
      [10, 68],
      [7, 62],
      [-13, 62],
      [-19, 66],
    ],
    0.472,
    74,
    0.122,
    0.766,
  );
  press.circle(lens, 0, 0, 9.4, 97, 0.827, 0.93, 1.23);
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48;
    press.line(wheel(lens, 0, 0, -19, 94, a), wheel(lens, 0, 0, -10, 101, a), 0.712, 0.896, 0.77);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * tau;
    const u = 96 * cos(a),
      v = 96 * sin(a);
    press.circle(lens, u, v, 10, 2.52, 0.977, 0.84, 0.964);
  }
  for (const [x, y, a, b] of [
    [0, 0, 0.16, 0.89],
    [0, 0, 0.21, 0.76],
    [0, 0, 2.37, 2.83],
  ]) {
    press.path((t) => wheel(lens, x, y, -2, 53, a + (b - a) * t), 47, 0.386, 0.912, ".");
  }
  for (const x of [-23, -19, -16, 11, 13]) {
    press.line(lens(x - 12, 38, -2), lens(x + 12, -38, -2), 0.136, 0.857, 0.671, "/");
  }
  press.kind = Kind.Wood;
  for (let j = 0; j < 39; j++) {
    const a = (tau * j) / 39;
    for (let i = 0; i < 19; i++) {
      const t = a + 0.116 * (press.rnd() - 0.5),
        r = 81 + (press.rnd() - 0.5) * 8.64;
      press.mark(
        wheel(lens, 0, 0, 7, r, t),
        0.5 + 0.54 * press.rnd(),
        0.79,
        press.rnd() < 0.46 ? "*" : undefined,
      );
    }
  }
  // Motions on this group affect the pool of light as well as the tube.
  // Leave the central column of the beam light enough to see the antenna.
  for (let i = 0; i < 2644; i++) {
    const t = press.rnd(),
      a = tau * press.rnd(),
      r = (71 + t * 95) * sqrt(press.rnd());
    const x = 925 + 94 * t + r * cos(a),
      y = 203 + 366 * t + 0.23 * r * sin(a);
    press.mark(
      camera(x, y, -67 + t * 34 + 0.69 * r * sin(a)),
      (0.137 + 0.28 * press.rnd()) * (1 - t * 0.58),
      0.912 + 0.72 * press.rnd(),
      ".",
    );
  }
  for (let j = 0; j < 39; j++) {
    const u = press.rnd() * 2 - 1,
      depth = 55 * sin(31 * u);
    for (let i = 0; i < 121; i++) {
      const t = press.rnd() ** 1.16;
      const x = 924 + 94 * t + u * (78 + 121 * t),
        y = 202 + 383 * t + depth * 0.382;
      press.mark(
        camera(x + (press.rnd() - 0.5) * (2 + 9 * t), y, -73 + depth + t * 45),
        (0.134 + 0.25 * press.rnd()) * (1 - 0.777 * t),
        0.782 + 0.476 * press.rnd(),
        press.rnd() < 0.53 ? "." : undefined,
      );
    }
  }
  press.kind = Kind.Film;
}

// A short length of perforated backboard and two coiled test leads. The
// empty hook between them belongs to the probe on the front of the bench.
export function backboard(press: Press) {
  press.kind = Kind.Film;
  const wall = upright([1241, 0, -492]);
  for (let y = 42; y <= 419; y += 16) {
    for (let x = -97; x < 372; x += 16) {
      const size = 1.6 + press.rnd() * 0.84;
      press.circle(wall, x, y, 0, size, 0.213, 0.732, 0.469, ".");
    }
  }
  press.line(wall(-106, 431), wall(392, 431), 0.493, 0.896, 0.771);
  press.line(wall(-106, 428), wall(392, 428), 0.316, 0.896, 0.69);
  press.line(wall(-106, 428), wall(-106, 76), 0.312, 0.78, 0.664);
  for (const x of [70, 155, 241]) {
    const a = wall(x, 380, 0),
      b = wall(x, 382, 32);
    press.rod(a, b, 3, 0.485);
    press.rod(b, wall(x, 392, 35), 2.8, 0.558);
    if (x === 155) continue;
    for (let i = 0; i < 3; i++) {
      const w = 29 + press.rnd() * 8,
        h = (x === 70 ? 286 : 309) + press.rnd() * 17;
      const d = 9 + 7 * i;
      const start = wall(x, 385, d),
        end = wall(x + 7 * i, h, d);
      press.cable(bezier(start, wall(x - w, 375, d), wall(x - w, h - 12, d), end), 1.49, 0.418);
      press.cable(bezier(end, wall(x + w, h, d), wall(x + w, 361, d), start), 1.51, 0.446);
    }
  }
  for (const [x, side, v] of [
    [70, -1, 205],
    [70, 1, 234],
    [241, 1, 255],
  ]) {
    const knot = wall(x + 42 * side, v + 28, 28);
    press.cable(
      bezier(wall(x, 385, 22), wall(x + 67 * side, 363, 18), wall(x + 29 * side, 286, 29), knot),
      1.48,
      0.473,
    );
    const jack = along(knot, wall(x + 47 * side, v - 9, 28));
    press.lathe(
      jack,
      [
        [0, 2],
        [6, 4],
        [22, 4],
        [24, 1],
        [37, 1],
        [37, 0],
      ],
      0.523,
      10,
      0.21,
      0.631,
    );
    for (let j = 0; j < 3; j++) press.circle(jack, 0, 0, 6 + j * 3, 4, 0.677, 0.767, 0.774);
  }
  // Returns on the sides of the board catch a narrow line of light.
  for (const x of [-103, 321]) {
    press.line(wall(x, 429, 3), wall(x, 96, 3), 0.231, 0.768, 0.416);
    for (let j = 0; j < 4; j++) press.circle(wall, x + 9, 411 - j * 93, 3, 3.8, 0.592, 0.831);
  }
}
