import { Scene, water } from "../../geometry/coordinates";
import { Kind, PI, sin, cos, sqrt, max, limit, hypot, type V } from "../../geometry/field";
import { type World, fromEye } from "../../geometry/world";
import { wood } from "./treeline";
import { span } from "./viaduct";

const tau = 2 * PI;
export function tarn(world: World) {
  const project = world.id === Scene.Peaks;
  moon(world, project);
  swifts(world);
  sail(world, project);
  wood(world, project);
  if (project) span(world);
  else lattice(world);
}

function moon(world: World, work: boolean) {
  const rand = world.rnd;
  const [x0, y0, z0] = fromEye(work ? 793 : 735, work ? 167 : 161, -1898);
  const radius = work ? 133 : 142;
  const sphere = (a: number, b: number): V => [
    x0 + radius * sin(a) * cos(b),
    y0 + radius * sin(b),
    z0 + radius * cos(a) * cos(b),
  ];
  const k = Kind.Disc;
  for (let i = 0; i < 42; i++)
    for (let j = 0; j < 24; j++) {
      const a = PI * (i / 42 - 0.5),
        b = PI * (j / 24 - 0.5);
      world.block(
        k,
        sphere(a, b),
        sphere(a + PI / 42, b),
        sphere(a + PI / 42, b + PI / 24),
        sphere(a, b + PI / 24),
      );
    }
  for (let i = 0; i < 7731; i++) {
    const a = tau * rand(),
      q = i < 393 ? 0.991 + 0.009 * rand() : sqrt(rand());
    const x = q * sin(a),
      y = q * cos(a),
      z = sqrt(max(0, 1 - q * q));
    const shine = limit(0.26 + 0.52 * x - 0.531 * y + 0.47 * z);
    const mare =
      0.11 * sin(x * 17 + 2.6 * cos(y * 6)) + 0.081 * cos(y * 27.3 - 3.1 * x) + 0.07 * sin(62 * x + 14 * y);
    const shade = (0.18 + 0.63 * shine + mare + 0.131 * rand()) * (0.73 + 0.27 * rand());
    world.mark(
      k,
      x0 + radius * x,
      y0 + radius * y,
      z0 + radius * z,
      shade + (i < 393 ? 0.27 : 0),
      0.667 + 0.331 * rand(),
    );
  }
}

function swifts(world: World) {
  const k = Kind.Birds,
    rand = world.rnd;
  for (let n = 0; n < 7; n++) {
    const depth = -657 + n * 53;
    const [x, y] = fromEye(926 - n * 32 + 29 * rand(), 245 + 53 * rand() + n * 6, depth);
    const radius = 11.2 + 16.9 * rand();
    const bank = 1.1 * (rand() - 0.47);
    for (const s of [-1, 1]) {
      const wing = (u: number, v: number): V => {
        const rise = radius * (0.29 * sin(PI * u) + 0.178 * u);
        const width = radius * (0.225 - 0.204 * u) * v;
        return [x + s * u * radius, y - rise + s * u * bank * radius + width, depth + u * 18];
      };
      for (let j = 0; j < 6; j++) {
        world.block(k, wing(j / 6, 0), wing(j / 6, 1), wing((j + 1) / 6, 1), wing((j + 1) / 6, 0));
      }
      for (let i = 0; i < 48; i++) {
        const d = rand();
        world.mark(
          k,
          ...wing(d, rand()),
          (0.736 + 0.21 * rand()) * (1 - 0.424 * d),
          0.717 + 0.094 * rand(),
          i % 3 ? "-" : undefined,
        );
      }
    }
  }
}

function sail(world: World, project: boolean) {
  const at = (x: number, y: number, z: number): V => {
    const s = project ? 116 : 156;
    return [(project ? 772 : 922) + s * x, water - s * y, 338 + s * z];
  };
  const k = Kind.Skiff;
  function boom(x: number, y: number, z: number, u: number, v: number, d: number, rad: number) {
    const len = hypot(u - x, v - y) || 1;
    const X = (rad * (v - y)) / len,
      Y = (rad * (x - u)) / len;
    const a = at(x - X, y - Y, z),
      b = at(x + X, y + Y, z),
      c = at(u + X, v + Y, d),
      e = at(u - X, v - Y, d);
    world.block(k, a, b, c, e);
    world.rib(k, a, e, 0.851, 0.619);
  }

  boom(-0.075, 0.068, 0, -0.075, 0.948, 0, 0.009);
  boom(-0.075, 0.948, 0, -0.5, 0.257, 0, 0.0027);
  boom(-0.075, 0.948, 0, 0.5, 0.257, 0, 0.0027);
  boom(-0.031, 0.277, 0, 0.417, 0.242, 0, 0.006);
  for (const s of [-1, 1]) {
    boom(0.006, 0.17, 0, 0.304, 0.014, s * 0.41, 0.007);
    boom(0.225, 0.059, s * 0.3, 0.315, 0.012, s * 0.424, 0.015);
  }
  for (const fore of [true, false]) {
    // The seams and cut of each sail match the cambered cloth in the
    // character pass. Both surfaces bow out from the standing rigging.
    const cloth = (t: number, d: number): V => {
      const x = fore ? -0.11 - 0.321 * d * t : -0.056 + 0.453 * d * t;
      const y = fore ? 0.771 - t * (0.52 - 0.046 * d) : 0.915 - (0.634 + 0.033 * d) * t;
      const z = (fore ? -0.063 : 0.12) * sin(PI * d) * t - 0.043 * (1 - t);
      return at(x, y, z);
    };
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 10; j++) {
        const u = i / 7,
          v = j / 10;
        world.block(k, cloth(u, v), cloth(u, v + 0.1), cloth(u + 1 / 7, v + 0.1), cloth(u + 1 / 7, v));
      }
  }
  for (let i = 0; i < 3; i++) {
    const a = -0.2 + i * 0.187;
    world.block(
      k,
      at(a, 0.122, -0.143),
      at(a, 0.122, 0.143),
      at(a + 0.046, 0.122, 0.143),
      at(a + 0.046, 0.122, -0.143),
    );
  }
}

// The cross stands at the summit of Giewont. The truss shares the same
// end points with the glyphs. Nothing gets planted on the bridge.
function lattice(world: World) {
  const X = 1093,
    Y = water + 81 - 556,
    Z = -513;
  const beam = (x: number, y: number, u: number, v: number, w: number, z: number) => {
    const l = hypot(u - x, v - y);
    const a = (w * (v - y)) / l,
      b = (-w * (u - x)) / l;
    const p = (x: number, y: number, s: number): V => [X + x + a * s, Y - y + b * s, Z + z];
    world.block(Kind.Cross, p(x, y, -1), p(x, y, 1), p(u, v, 1), p(u, v, -1));
  };
  for (const z of [-1.17, 1.17]) {
    for (const s of [-1, 1]) {
      const x = s * 3.614;
      beam(x, -4, x, 104, 1.12, z);
      beam(-35.6, 81 + x, 35.6, 81 + x, 1.16, z);
      for (let i = 0; i < 10; i++) beam(x, 10.4 * i, -x, 10.4 * (i + 1), 0.573, z);
      for (let i = -3; i < 3; i++) beam(i * 11.87, 81 + x, (i + 1) * 11.87, 81 - x, 0.61, z);
    }
  }
}
