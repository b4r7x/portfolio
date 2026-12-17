import { Kind, PI, sin, cos, ease, mix, max, type V } from "../../geometry/field";
import { type World, fromEye } from "../../geometry/world";
import { bell } from "../../wildlife/model";

// The nearest pier opens into a side chapel. Its floor runs under the
// crossing. Light from a row of votive lamps falls across that same plane.
export function aisle(world: World) {
  const p = fromEye,
    rand = world.rnd;
  const stone = Kind.Film,
    wick = Kind.Chapel;
  function rule(a: V, b: V, value: number, w = 1.36, k = stone) {
    world.rib(k, a, b, value, 0.77, w);
  }

  function curve(path: (t: number) => V, n: number, value: number, w = 1.4, k = stone) {
    let a = path(0);
    for (let i = 1; i <= n; i++) {
      const b = path(i / n);
      rule(a, b, value, w, k);
      a = b;
    }
  }

  function vault(center: number, span: number, top: number, rise: number, depth: number, light: number) {
    for (const s of [-1, 1]) {
      const foot = center + s * span;
      const pillar = (d: number, y: number, offset = 0) => p(foot + s * d, y, depth + offset);
      for (const [d, ink] of [
        [-13, 0.742],
        [-8, 0.43],
        [0, 1],
        [3, 0.69],
        [9, 0.577],
        [14, 0.536],
        [23, 0.719],
        [31, 0.442],
      ]) {
        const h = top + rise;
        const reach = span + d;
        const pos = (u: number) => {
          const a = PI * 0.5 * u;
          return p(
            center + s * reach * cos(a),
            h - (rise - 0.681 * d) * sin(a) * (1 - 0.529 * cos(a)),
            depth + 0.57 * d,
          );
        };
        curve(pos, 61, ink * light, 2.284);
        rule(pillar(d, h, d * 0.57), pillar(d, 704, d * 0.57), light * ink, 2.1);
        if (d > 0) {
          rule(pillar(d + 2, h, d * 0.7), pillar(d + 2, 705, d * 0.7), light * 0.49);
        }
        for (const y of [h - 2, h + 6.4, h + 12, 677, 681, 691, 703]) {
          rule(pillar(-19, y, 14), pillar(38, y, 14), 0.336 * light, 1.732);
        }
      }
      for (let j = 0; j < 20; j++) {
        const d = rand() * 46 - 14,
          u = rand() * 16;
        rule(pillar(d, 681 + u), pillar(d, 685 + u), light * 0.47);
      }
    }
  }

  vault(286, 379, -104, 342, -106, 0.517);
  vault(272, 324, -42, 278, -351, 0.238);
  vault(274, 304, 7, 234, -559, 0.122);
  // Narrow pointed windows in the outer wall. Fill stays in shadow
  // except at the two exposed bevels and the coloured glass high up.
  for (let i = 0; i < 7; i++) {
    const x = -165 + i * 44,
      y = 628 + i * 3.4,
      z = -246 - i * 23;
    const light = 0.346 * ease(111, -68, x);
    if (light < 0.022) continue;
    for (const s of [-1, 1]) {
      for (const q of [16, 12, 4]) {
        const edge = p(x + s * q, 268, z);
        rule(p(x + s * q, y, z), edge, light, 2.6);
        curve((t) => p(x + s * q * cos(t * PI * 0.5), 268 - 73 * t, z), 16, light, 2.146);
      }
      for (const v of [268, 325, 382, 439, 496, 553, 610])
        rule(p(x, v, z), p(x + 16 * s, v, z), light * 0.626);
    }
    for (let j = 0; j < 1367; j++) {
      const h = rand() * 359;
      const v = x + 33 * (rand() - 0.5);
      const lit = 0.538 + 0.25 * cos(0.078 * h) + 0.182 * cos(0.108 * h + 0.047 * v);
      world.sky(v, 262 + h, z - 4, stone, light * lit * (0.69 + rand() * 0.767), 0.727);
    }
  }
  // The board joints are projected toward a single vanishing point in
  // the nave. A narrow edge of light traces the next step down.
  const floor = (x: number, t: number) =>
    p(1033 + (x - 1033) * (0.29 + 0.94 * t), 562 + 423 * t, -831 + 1262 * t);
  for (let i = 0; i <= 26; i++) {
    const x = -1523 + i * 97;
    const start = max(0.184, ((1033 - 673) / (1033 - x) - 0.29) / 0.94);
    if (start > 1) continue;
    for (const shift of [0, 2.19]) {
      curve((t) => floor(x + shift, mix(start, 1, t)), 23, 0.264, 0.811);
    }
  }
  for (const t of [0.182, 0.209, 0.242, 0.293, 0.36, 0.448, 0.564, 0.708, 0.89]) {
    const z = -831 + 1262 * t,
      y = 562 + 423 * t;
    for (const u of [0, 3]) rule(p(-248, y + u, z), p(691, y + u, z), u ? 0.107 : 0.22);
  }
  const ends: number[] = [];
  for (let i = 0; i < 21; i++) {
    if (i === 4 || i === 13 || i === 7) continue;
    const x = 219 - i * 21 + 6 * rand(),
      y = 692 - 27 * rand();
    const size = 0.76 + 0.54 * rand(),
      light = 0.643 + 0.358 * rand(),
      z = -34 + 47 * rand();
    const foot = (u: number, v: number) => p(x + u * size, y + v * size, z);
    ends.push(x);
    for (const q of [-1, 1]) {
      rule(foot(3.21 * q, 1), foot(3.21 * q, 27), 0.731, 1.56);
      rule(foot(4.3 * q, 28), foot(6.11 * q, 31), 0.682, 1.51);
      rule(foot(4.84 * q, 32), foot(7.46 * q, 33), 0.626);
    }
    for (const h of [2, 24, 27, 34]) rule(foot(-4, h), foot(4, h), 0.819);
    for (let j = 0; j < 138; j++) {
      const u = rand();
      const a = 2 * PI * rand(),
        q = sin(PI * u) * 2.1;
      world.mark(wick, ...foot(q * cos(a) + u, -1 - 10 * u), light * (1 - 0.57 * u), 0.833, "|");
      const d = 19 * rand() ** 1.8;
      world.mark(
        wick,
        ...foot(d * cos(a), -5 + d * sin(a)),
        light * 0.433 * (1 - d / 19),
        0.836,
        j % 5 ? "." : "+",
      );
    }
    rule(foot(0, 32), foot(0, (749 - y) / size), 0.513);
  }
  for (const [dy, w] of [
    [733, 2],
    [738, 4],
    [749, 2.4],
  ]) {
    rule(p(-256, dy, -43), p(233, dy, -43), 0.571, w);
  }
  for (const x of [219, 213, 122, 116, 32, 27, -66, -71]) {
    rule(p(x, 749, -43), p(x, 769, -43), 0.481, 2.6);
  }
  for (let j = 0; j < 23714; j++) {
    const x = 781 * rand() - 178,
      y = 631 + 324 * rand();
    const z = -548 + (y - 631) * 3.07;
    const t = ease(635, 762, y);
    const flat =
      0.414 + 0.261 * cos(0.032 * x + 0.047 * y) + 0.223 * cos(y * 0.068) + 0.181 * sin(x * 0.164 + y * 0.53);
    const row = bell((y - 736) / 59, (x - 541) / 142);
    const edge = bell((x + 44) / 233, (y - 773) / 124);
    const ink = t * (0.112 + 0.296 * flat + 0.443 * row + 0.283 * edge);
    world.sky(x, y, z, stone, ink * (0.38 + 0.51 * rand()), 0.821, rand() < 0.43 ? "-" : undefined);
  }
  for (const x of ends)
    for (let i = 0; i < 226; i++) {
      const u = rand() ** 1.671;
      const v = -7 + u * 161;
      const w = 2 + 7 * u;
      world.sky(
        x - 0.736 * v + w * (rand() - 0.5),
        759 + v,
        -143 + 2.89 * v,
        wick,
        (0.26 + 0.557 * rand()) * (1 - u) * (0.79 + 0.261 * sin(v * 0.4)),
        0.777,
        "-",
      );
      world.tangent(0.11 * cos(0.061 * v));
    }
  for (let i = 0; i < 3121; i++) {
    const u = rand(),
      y = rand() * 664,
      x = mix(-86, 556, u) + 0.601 * y;
    if (x > 664) continue;
    const a = bell((x - 0.601 * y - 109) / 117);
    world.sky(x, y, -338 + 516 * rand(), Kind.Cloud, 0.041 + 0.223 * a * rand(), 0.634, i % 7 ? "." : "+");
  }
}
