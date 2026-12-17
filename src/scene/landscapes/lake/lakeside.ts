import {
  type Field,
  Kind,
  PI,
  abs,
  sin,
  cos,
  random,
  sqrt,
  min,
  max,
  ease,
  mix,
  limit,
} from "../../geometry/field";
import { giewont } from "../tatras/ridge";

const tau = 2 * PI;
const high = Kind.High,
  sky = Kind.Cloud,
  moon = Kind.Disc,
  shore = Kind.Bank,
  pool = Kind.Water;
// 1440 × 900 in the rest camera. The surface of the water, the soil
// and the articulated figures have the same vanishing point.
const bankHeight = 677;
const anchorage = 1047;
const basin = 612;
export function moonrise(field: Field) {
  const rnd = random(14022017);
  const dx = 796,
    dy = 228,
    radius = 136;
  const dot = (k: Kind, x: number, y: number, d: number, a: number, s = 1, c?: string) => {
    if (a > 0.014 && x > -150 && x < 1600 && y > -112 && y < 1050) field.mark(k, x, y, d, a, s, c);
  };
  const ridge = new Float32Array(1701);
  const n = 273,
    heights = giewont();
  function crag(x: number, bias = 0) {
    const t = (x - 645) * 0.2541 + 136;
    let h = 0;
    if (t > 0 && t < n - 1) {
      for (let j = 29; j < 56; j++) {
        const i = Math.floor(t) + j * n;
        h = max(h, mix(heights[i], heights[i + 1], t % 1));
      }
    }
    const p = (x + 34) / 1440;
    const l = limit((h - 1013) / 829) * ease(0, 47, t) * (1 - ease(226, 272, t));
    const fold =
      0.43 +
      0.081 * sin(p * 21.1 + bias) +
      0.057 * sin(p * 35.1 + bias) +
      0.048 * sin(84 * p + bias) +
      0.008 * sin(366 * p);
    return (
      598 - 134 * fold - 154 * l + 48 * sin(0.004 * x + 0.5 + bias) - 41 * ease(0.266, 0.492, abs(p - 0.526))
    );
  }
  for (let i = 0; i < ridge.length; i++) ridge[i] = crag(i - 130);
  function mountain(x: number) {
    return ridge[Math.floor(max(0, min(ridge.length - 1, 130 + x)))];
  }
  // Rings of faint light outside the disc. Craters are evaluated in the
  // sphere's orthographic projection and flatten at the limb.
  const pits = Array.from({ length: 34 }, () => [
    0.82 * (2 * rnd() - 1),
    0.821 * (2 * rnd() - 1),
    0.044 + 0.257 * rnd() ** 2,
    0.13 + 0.47 * rnd(),
  ]);
  for (let i = 0; i < 28580; i++) {
    const a = tau * rnd(),
      r = sqrt(rnd());
    const u = r * cos(a),
      v = r * sin(a);
    const x = dx + radius * u,
      y = dy + radius * v;
    const z = sqrt(1 - r * r);
    let e = 0;
    for (const [a, b, size, strength] of pits) {
      const p = ((u - a) ** 2 + (v - b) ** 2) / size ** 2;
      if (p < 1) e += strength * (p < 0.76 ? 0.89 : -0.32);
    }
    const light = limit(0.65 + 0.37 * z - 0.38 * u - 0.097 * v - e + 0.088 * cos(49 * v + 18 * u));
    dot(moon, x, y, -0.934 + 0.012 * z, 0.065 + 0.531 * light ** 1.8, 0.73 + 0.369 * rnd());
  }
  for (let i = 0; i < 2180; i++) {
    const a = tau * rnd(),
      r = radius + rnd() * 1.7;
    dot(moon, dx + r * cos(a), dy + r * sin(a), -0.91, 0.718, 0.91, ".");
  }
  for (let i = 0; i < 8174; i++) {
    const a = tau * rnd(),
      r = radius + 184 * rnd() ** 2;
    dot(
      moon,
      dx + r * cos(a),
      dy + r * sin(a),
      -0.937,
      0.221 * (1 - ease(radius, radius + 120, r)),
      0.88,
      ".",
    );
  }
  for (let j = 0; j < 3708; j++) {
    const x = rnd() * 1590 - 77,
      y = rnd() * 586 - 62,
      r = 0.22 + rnd() ** 2.48;
    if ((x - dx) ** 2 + (y - dy) ** 2 < radius ** 2 * 1.115 || y > mountain(x)) continue;
    dot(Kind.Meadow, x, y, -0.845 + 0.38 * rnd(), r * 0.47, 0.55 + 0.572 * r, j % 74 ? "." : "+");
    if (j % 141 === 0)
      for (let i = -9; i < 10; i++) {
        const glow = 0.5 * (1 - abs(i) / 10);
        dot(Kind.Meadow, x + i, y, -0.721, glow, 0.618, ".");
        dot(Kind.Meadow, x, y + 1.23 * i, -0.721, glow, 0.613, ".");
      }
  }
  // Wisps of cloud drawn in the direction of the wind. The long
  // wave bends with the camera, the short wave catches the moonlight.
  for (let i = 0; i < 33; i++) {
    const cx = rnd() * 1580 - 84,
      h = 55 + 415 * rnd(),
      phase = rnd() * tau;
    const width = 72 + 465 * rnd(),
      deep = 0.52 + rnd() ** 2 * 0.46;
    const layers = 5 + 5 * rnd();
    for (let j = 0; j < layers; j++) {
      const fog = 4.4 * j * deep,
        slant = 0.024 * (rnd() - 0.55);
      for (let k = 0; k < width * 0.48; k++) {
        const u = rnd() - 0.5,
          x = cx + u * width;
        const y = h + fog + x * slant + 5 * cos(17 * u + phase) + 11 * sin(u * 3.1 + phase) + rnd() * 2.9;
        if (y > mountain(x)) continue;
        const light = limit(1 - abs(u) * 2) * (0.6 + 0.39 * cos(u * 21 + phase));
        dot(
          sky,
          x,
          y,
          -deep + 0.179,
          0.026 + (0.087 + 0.179 * deep) * light,
          0.72 + 0.18 * rnd(),
          rnd() < 0.17 ? "." : "-",
        );
      }
    }
  }

  function ripple(x: number, y: number, a: number, z: number) {
    const d = y - basin;
    const reach = 2 + d * 0.059;
    const w = 2 + 0.007 * d + rnd() * 0.63;
    dot(
      pool,
      x + (rnd() - 0.5) * reach,
      y + (rnd() - 0.5) * w,
      z,
      a,
      0.76 + 0.039 * w,
      rnd() < 0.64 ? "-" : ".",
    );
  }
  // Glacial face seen edge on. Jitter follows the direction of the
  // gullies. Distinct ledges catch strips of grazing light.
  for (let i = 0; i < 37751; i++) {
    const x = rnd() * 1670 - 112,
      top = mountain(x),
      h = basin - top;
    const u = rnd() ** 1.87,
      y = top + h * u;
    const close = x + u * 58 * cos(x * 0.014);
    const normal = (mountain(close + 4) - mountain(close - 4)) * 0.125;
    const shade = limit(
      0.29 + normal * 0.38 + 0.21 * cos(0.031 * close + 0.23 * y) + 0.223 * sin(0.318 * close - 0.053 * y),
    );
    const a =
      (0.097 + shade * 0.694) *
      (1 - 0.791 * u) *
      (0.4 + 0.37 * rnd()) *
      (0.58 + 0.42 * ease(0.292, 0.442, x / 1440));
    dot(high, x, y, -0.666 + 0.04 * u, a, 0.71 + 0.373 * rnd());
    if (i % 4 === 0) ripple(x, basin + 0.747 * (basin - y), a * 0.689, -0.11);
  }
  for (let j = 0; j < 161; j++) {
    const x = 510 + rnd() * 280,
      y = mountain(x);
    for (let t = 0; t < 42; t++) {
      const u = t / 42;
      dot(high, x + u * (8 - 0.201 * (x - 655)) + 2 * rnd(), y + u * 53, -0.638, (1 - u) * 0.1, 0.78, ".");
    }
  }
  const fir = (x: number, y: number, height: number, z: number, tone: number, count: number) => {
    const lean = height * (rnd() - 0.5) * 0.084;
    for (let i = 0; i < count; i++) {
      const u = rnd(),
        b = height * u;
      const side = rnd() < 0.5 ? -1 : 1,
        leaf = (0.103 + 0.061 * rnd()) * b * rnd() ** 1.195;
      const v = y - height + b + leaf * 0.218;
      const a = tone * (0.431 + 0.6 * rnd());
      dot(Kind.Wood, x + side * leaf + lean * (1 - u), v, z, a, 0.747 + 0.258 * rnd());
      if (i % 5 === 0) ripple(x + side * leaf + lean * (1 - u), basin + 0.83 * (basin - v), a * 0.719, -0.07);
    }
  };
  for (let j = 0; j < 450; j++) {
    const x = rnd() * 1740 - 149;
    const base = basin - 1 - rnd() * 23;
    const height = 8 + rnd() ** 2 * 48 + 33 * (sin(0.017 * x) + 1);
    fir(x, base, height, -0.43 + rnd() * 0.147, 0.158 + 0.227 * rnd(), height * 0.91);
  }
  for (let j = 0; j < 5600; j++) {
    const x = rnd() * 1670 - 101;
    dot(Kind.Wood, x, basin + 2 - rnd() ** 1.83 * 42, -0.22, 0.21 + 0.374 * rnd(), 0.8, j % 3 ? "-" : ".");
  }
  // Starlight and the moon's glitter path break into wavelets.
  for (let i = 0; i < 411; i++) {
    const y = basin + sqrt(rnd()) * 357,
      phase = rnd() * tau;
    const d = (y - basin) * 0.003;
    const w = 53 + d * 342 + 124 * rnd(),
      cx = i % 5 ? rnd() * 1640 - 81 : dx;
    const f0 = 1.5 + 3.4 * rnd();
    for (let k = 0; k < w * 0.421; k++) {
      const u = rnd() - 0.5,
        x = cx + u * w;
      const v = y + (2.6 * sin(u * f0 * 3 + phase) + 1.4 * cos(47 * u) + 1.1 * rnd()) * (0.33 + d * 3.18);
      const glint =
        (1 - ease(13, 79 + 124 * d, abs(x - dx + 36 * sin(0.063 * y)))) * (0.37 + 0.63 * abs(sin(y * 0.41)));
      const a = (0.183 + 0.473 * rnd() ** 2 + 0.716 * glint) * (1 - 2 * abs(u)) * (0.48 + 0.65 * rnd());
      ripple(x, v, a, d * 0.75);
    }
  }
  const edge = (x: number) =>
    bankHeight -
    3 +
    2.25 * sin(0.073 * x) +
    2 * sin(0.11 * x) +
    ease(115, 188, abs(x - anchorage)) *
      (14.2 * sin(0.021 * x) + 10.6 * sin(0.011 * x) + 3.36 * sin(0.106 * x)) +
    85 * (1 - ease(728, 904, x));
  for (let j = 0; j < 24498; j++) {
    const x = 695 + 887 * rnd(),
      a = edge(x),
      b = 92 + 37 * sin(0.013 * x),
      u = rnd() ** 1.41;
    const y = a + b * u;
    const dx = ease(705, 821, x);
    const rock = 0.36 + 0.41 * cos(0.071 * x + 0.015 * y) + 0.13 * sin(0.147 * x + 0.012 * y);
    const strength =
      (0.286 + 0.204 * (1 - u) + 0.146 * cos(y * 0.94 + 0.12 * x)) * (0.716 + 0.62 * rnd()) * dx;
    if (u < 0.36 || rock > u * 0.83) dot(shore, x, y, 0.438 + u * 0.36, strength, 0.614 + 0.602 * rnd());
    if (j % 5 === 0) ripple(x, a + 24 + 92 * u, strength * 0.76, 0.481);
  }
  for (let i = 0; i < 1192; i++) {
    const x = 720 + rnd() * 868,
      y = edge(x) + rnd() * 8;
    const h = (8 + 61 * rnd() ** 3) * (0.58 + 0.42 * cos(0.028 * x));
    const wind = (rnd() - 0.3) * h * 0.66;
    for (let j = 0; j < h * 0.408; j++) {
      const t = rnd();
      dot(
        shore,
        x + wind * t * t,
        y - t * h,
        0.576,
        0.368 * (0.58 + 0.61 * rnd()) * (1 - t * t * 0.916),
        0.69,
        ".",
      );
    }
  }
  // Perched near the lens, slender needles frame the empty shore.
  for (let i = 0; i < 91; i++) {
    const right = i > 41,
      x = right ? 1322 + rnd() * 288 : -110 + rnd() * 259;
    const h = max(35, (right ? x - 1260 : 184 - x) * (0.28 + 1.487 * rnd()) + 64);
    fir(x, basin + 63 * rnd(), h, 0.23 + rnd() * 0.36, 0.39 + rnd() * 0.332, h * 1.4);
  }
  for (let i = 0; i < 9706; i++) {
    const x = rnd() * 446 - 60,
      y = 926 - 153 * (1 - x / 418) ** 2 + 13 * sin(x * 0.02) + 51 * rnd();
    dot(shore, x, y, 0.852, 0.224 + 0.43 * rnd(), 0.97);
  }
}
