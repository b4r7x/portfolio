import { Kind, ease, cos, sin, PI, sqrt, type V } from "../../geometry/field";
import { type World, Layer, fromEye } from "../../geometry/world";
import { bell } from "../../wildlife/model";

export function headland(world: World) {
  const rand = world.rnd;
  // Wisps of cloud catch the light as the lantern turns. Their broken
  // horizontal strokes are aligned with the wind high above the coast.
  for (let i = 0; i < 78; i++) {
    const u = rand();
    const bank = i % 4;
    const l = bank === 0;
    const x = l ? 1557 - u * 366 : bank === 1 ? 1013 - u * 1411 : 337 - u * 629;
    const y = l
      ? 281 + 122 * u + 47 * rand()
      : bank === 1
        ? 67 + 73 * u - 76 * u * u + 61 * rand()
        : 239 - 129 * u + 38 * rand();
    const depth = -586 - 397 * rand(),
      length = 82 + 238 * rand(),
      phase = 1.48 + 4 * rand();
    const value = (l ? 0.229 : bank === 1 ? 0.186 : 0.149) * (0.24 + 0.87 * rand());
    for (let j = 0; j < 327; j++) {
      const t = 2 * rand() - 1,
        c = 1 - t * t;
      const x0 = x + t * length;
      const top =
        c *
        (11 + 13 * sin(3 * t + phase) + 6 * cos(9 * t + phase) + 6 * sin(27 * t + phase)) *
        rand() ** 1.87;
      const y0 = y + 13 * t + 2 * cos(3 * t) - top + 6 * rand();
      const key = value * (0.43 + 0.638 * rand()) * c * (0.46 + 0.98 * ease(17, 0, top));
      world.sky(x0, y0, depth + 21 * t, Kind.Cloud, key, 0.62 + 0.42 * rand(), j % 5 ? "-" : undefined);
      world.tangent(0.041 * sin(x0 * 0.17));
    }
  }
  // Two overlapping masses of coastal rock. The darker seam above a
  // terrace lets a row of shore lights read at the scale of the lens.
  for (const near of [0, 1]) {
    for (let i = 0; i < 1303; i++) {
      const x = 789 - i * 0.83;
      const shoulder = ease(621, -167, x);
      const depth = -516 + near * 283 + 74 * sin(x * 0.016);
      if (near && x > 496 && rand() > ease(722, 496, x)) continue;
      const height =
        (0.73 +
          0.27 * cos(0.016 * x) +
          0.067 * cos(0.113 * x) +
          0.05 * sin(0.27 * x) +
          0.031 * sin(1.71 * x)) *
        (near ? 89 * shoulder : 119 * sqrt(shoulder));
      const cliff = height + 17 * ease(322, 182, x) + 6.71 * sin(0.042 * x);
      for (let j = 0; j < 22; j++) {
        const d = rand() ** 1.863;
        const base = 676 + 21 * near + 3.46 * sin(x * 0.05);
        const y = base - (1 - d) * cliff,
          z = depth - 112 * (1 - d);
        const wall = sin(0.141 * x + 0.89 * sin(0.11 * y) - 0.066 * y) + 0.59 * cos(0.064 * x + 0.075 * y);
        const ridge = 0.176 + 0.639 * near + 0.169 * cos(x * 0.021);
        const ink =
          (0.183 + 0.146 * wall + 0.231 * bell(d / 0.083)) *
          ridge *
          (1 - 0.488 * d) *
          (0.33 + 0.67 * shoulder);
        world.sky(x + d * 21, y, z, Layer.Rock, ink, 0.851 + 0.23 * rand(), j % 5 ? undefined : "-");
      }
    }
  }
  for (let i = 0; i < 112; i++) {
    const x = -166 + 731 * rand(),
      z = -324 + 74 * rand(),
      y = 659 + 21 * rand() + 9 * cos(0.084 * x);
    const power = 0.281 + 0.684 * rand();
    for (let j = 0; j < 9; j++)
      world.sky(
        x + (rand() - 0.5) * 5,
        y + 2 * rand(),
        z,
        Layer.Spar,
        power * (0.491 + 0.39 * rand()),
        0.714,
        j % 3 ? "+" : ".",
      );
    for (let j = 0; j < 24; j++) {
      const t = rand() ** 1.41;
      world.sky(
        x + (4 + 19 * t) * (rand() - 0.5),
        701 + 85 * t,
        z + 153 + 126 * t,
        Kind.Water,
        power * 0.711 * (1 - t),
        0.792,
        "-",
      );
    }
  }
  // A low returning cutter in the channel, rigging lit above the surf.
  const point = (x: number, y: number, d = 0) => fromEye(263 + x, 707 - y, -117 + d);
  const silk = (a: V, b: V, power: number, w = 1.17) => {
    for (let j = 0; j < 3; j++)
      world.rib(Kind.Skiff, point(...a), point(...b), power * (j === 0 ? 0.97 : 0.81), 0.823, w);
  };
  const rail = (x: number, y: number, u: number, v: number, tone = 0.698, w = 1.519) =>
    silk([x, y, 1], [u, v, 1], tone, w);
  for (let i = 0; i < 3016; i++) {
    const a = 2 * rand() - 1,
      b = rand();
    const x = a * 75,
      y = b * (16.2 + 6 * a * a);
    if ((a < -0.841 && b < -0.77 - 1.6 * a) || (a > 0.912 && b < 0.596)) continue;
    world.mark(
      Kind.Skiff,
      ...point(x, y, 3.66 * cos(a * 1.53)),
      (0.43 + 0.56 * b) * (0.447 + 0.72 * rand()),
      0.743,
    );
    if (i % 2 === 0)
      world.sky(263 + x + 17 * (rand() - 0.5), 713 + 1.31 * y, -68, Kind.Water, 0.591, 0.873, "-");
  }

  rail(-73, 22, -16, 16, 1.13, 2.09);
  rail(-16, 16, 70, 21, 0.937, 2);
  rail(-42, 19, -38, 37);
  rail(-42, 37, -3, 37, 1.04, 2.27);
  rail(-6, 37, -7, 16);
  for (let x = -37; x < -7; x += 7) rail(x, 30, x, 34, 1.3, 4);
  for (let i = 0; i < 26; i++) {
    const x = -62 + i * 4.85;
    rail(x, 19, x, 23, 0.634, 0.16);
  }

  rail(-57, 23, 59, 23, 0.651);
  rail(-39, 38, -39, 41);
  rail(-24, 43, -17, 43);
  rail(-15, 26, -32, 26);
  rail(-22, 37, -24, 67, 0.94, 2);
  rail(19, 17, 14, 86, 0.934, 2.37);
  rail(13, 86, -23, 48, 0.721);
  rail(13, 86, 67, 22, 0.58);
  rail(1, 63, 29, 65, 0.849);
  rail(15, 77, 46, 74, 0.892);
  rail(35, 25, 48, 54);
  rail(34, 28, 21, 62, 0.643);
  rail(18, 19, 51, 59, 0.814);
  rail(51, 58, 66, 21, 0.574);
  for (let i = 0; i < 173; i++) {
    const a = 2 * PI * rand(),
      q = 6 * rand() ** 1.84;
    world.sky(277 + q * cos(a), 621 + q * sin(a), -107, Kind.Skiff, (0.813 - 0.112 * q) * rand(), 0.771, "+");
  }
}
