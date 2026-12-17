import { water } from "../../geometry/coordinates";
import { PI, cos, sin, type V } from "../../geometry/field";
import { Layer, type World } from "../../geometry/world";

const tau = 2 * PI;
export function wheel(world: World) {
  const [x, y, z, s] = world.pin,
    rand = world.rnd;
  const quay = Layer.Spar;
  // Small wet paddles, dowels and lashings on a mortised outer rail.
  for (let i = 0; i < 36; i++) {
    const a = (tau * i) / 36;
    const paddle = (u: number, v: number, t: number): V => [x + cos(a + u) * v, y + sin(a + u) * v, z + t];
    const inner = s * 0.443,
      outer = inner + 17;
    for (const level of [-39, -2]) {
      for (const delta of [-0.045, 0.045]) {
        world.rib(
          Layer.Wheel + 6,
          paddle(delta, inner, level),
          paddle(delta, outer, level),
          0.862,
          0.787,
          1.56,
        );
        world.rib(Layer.Wheel + 6, paddle(delta, outer, level), paddle(-delta, outer, level), 1.131, 0.778);
      }
    }
    for (const u of [-0.045, 0, 0.045])
      world.rib(Layer.Wheel + 6, paddle(u, outer, -39), paddle(u, outer, -2), 0.89, 0.824, 2);
  }

  function wood(a: V, b: V, w: number, shade: number) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const d = Math.hypot(dx, dy);
    const point = (u: number, t: number, v: number): V => [
      a[0] + u * dx - (dy / d) * t,
      a[1] + u * dy + (dx / d) * t,
      a[2] + (b[2] - a[2]) * u + v,
    ];
    for (const sign of [-1, 1]) {
      const at = w * sign * 0.5;
      world.rib(quay, point(0, at, 0), point(1, at, 0), 1.037 * shade, 0.9, 1.77);
      world.block(quay, point(0, at, -14), point(0, at, 0), point(1, at, 0), point(1, at, -14));
    }
    world.block(
      quay,
      point(0, w * 0.5, 0),
      point(0, -w * 0.5, 0),
      point(1, -w * 0.5, 0),
      point(1, w * 0.5, 0),
    );
    for (let j = 0; j < w * d * 0.36; j++) {
      const v = rand() - 0.5,
        u = rand();
      const p = point(u, w * v, 0.42);
      const tone =
        (0.46 + 0.266 * cos(19 * v + 9 * u) + 0.174 * sin(42 * v - 4 * u)) * (0.21 + 0.652 * rand()) * shade;
      world.mark(quay, ...p, tone, 0.811, dy > 55 ? "|" : undefined);
      if (j % 4 === 0) world.mark(Layer.Mirror + quay, ...p, tone * 0.643, 0.883, "-");
    }
  }
  for (const sign of [-1, 1]) {
    const x0 = x + sign * 142;
    // A timber trestle holds the shaft. Its toes disappear below the surf.
    wood([x - 9 * sign, y - 4, z - 111], [x0, water + 6, z - 89], 29, 0.687);
    wood([x - 12 * sign, y + 4, z + 75], [x + sign * 83, water + 24, z + 81], 14, 0.79);
  }

  wood([x - 43, y + 30, z + 72], [x + 43, y + 30, z + 72], 12, 1);
  wood([x - 62, y + 116, z + 84], [x + 62, y + 116, z + 84], 9, 1);
  for (const radius of [18, 23, 26]) {
    for (let j = 0; j < 88; j++) {
      const a = (tau * j) / 88;
      world.mark(quay, x + radius * cos(a), y + radius * sin(a), z + 78, 1.08, 0.913, j % 5 ? "." : "+");
    }
  }
  for (let j = 0; j < 2809; j++) {
    const a = tau * rand(),
      d = 34 + rand() * 141;
    const X = x + d * cos(a),
      Y = water + sin(a) * d * 0.067 + 6 * rand();
    world.mark(
      Layer.Blade,
      X,
      Y,
      z + 116 + d * 0.39,
      0.937 * rand(),
      0.813 + rand() * 0.538,
      j % 4 ? "." : "o",
    );
  }
}
