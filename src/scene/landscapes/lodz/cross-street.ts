import { Kind, cos, sin, PI, ease, mix, floor, type V } from "../../geometry/field";
import { type World, fromEye } from "../../geometry/world";
import { bell } from "../../wildlife/model";

const Film = Kind.Film,
  Chapel = Kind.Chapel,
  Wood = Kind.Wood,
  Water = Kind.Water;
const tau = PI * 2;
// Across the tracks, the wet road turns away from the stop. Each window
// belongs to a recessed bay. Its own reflection follows the kerbstones.
export function crossStreet(world: World) {
  const rand = world.rnd;
  const p = fromEye;
  const edge = (a: V, b: V, power: number, w = 1.3, size = 0.812, kind = Film) => {
    world.rib(kind, a, b, power, size, w);
  };
  const flares: [number, number, number, number][] = [];
  const glow = (x: number, y: number, d: number, radius: number, power: number, k = Chapel) => {
    const n = 19 + radius * radius * 3;
    for (let i = 0; i < n; i++) {
      const a = rand() * tau,
        rad = rand() ** 2;
      const u = x + radius * rad * cos(a),
        v = y + radius * rad * sin(a);
      world.sky(
        u,
        v,
        d + rand() * 3,
        k,
        power * (1 - rad) * (0.44 + 0.56 * rand()),
        0.756 + rad * 0.325,
        i % 3 ? "+" : undefined,
      );
    }
  };
  const block = (at: number, width: number, level: number, floors: number, steps: number, near: number) => {
    const depth = -534 + near * 207;
    const scale = 0.782 + 0.452 * near;
    const storey = 21 * scale;
    const front = (u: number, v: number, t = 0) =>
      p(at - width * u, level - v + 16 * near * u, depth + u * 50 + t);
    const span = floors * storey + 16;
    const tone = 0.093 + 0.174 * near;
    const dim = (v: number) => 0.18 + 1.079 * ease(119, 17, v);
    for (let i = 0; i < width * span * 0.0746; i++) {
      const u = rand(),
        y = rand() * span;
      const weight = 0.52 + 0.36 * cos(2 * tau * (u * steps + 0.19)) + 0.051 * sin(0.486 * y);
      world.mark(Film, ...front(u, y), tone * weight * (0.5 + rand()) * dim(y), 0.757);
    }
    for (const dy of [0, 5, 11, span - 4, span, span + 4, span + 11]) {
      edge(front(0, dy), front(1, dy), tone * 2.35 * dim(dy), dy === span ? 4 : 1.6);
    }
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      edge(front(u, 0), front(u, span), tone * 0.734);
      if (i === steps) break;
      const center = u + 0.5 / steps;
      if (i % 3 === 0) {
        const l = u + 0.16 / steps,
          q = u + 0.84 / steps;
        edge(front(l, span + 4), front(center, span + 16), tone);
        edge(front(center, span + 16), front(q, span + 4), tone);
        edge(front(l, span + 4), front(q, span + 4), tone);
        glow(at - width * center, level - span - 6, depth, 1.71, tone);
      }
      for (let j = 0; j < floors; j++) {
        const y = 9 + storey * j;
        const base = y + 2.2,
          h = storey * 0.616;
        const bright = rand() > (j === 0 ? 0.37 : 0.64);
        const pulse = bright ? 0.38 + 0.57 * rand() : 0.098 + 0.067 * rand();
        const power = dim(y) * pulse * (0.69 + 0.468 * near);
        const k = bright ? Chapel : Film;
        const l = u + 0.244 / steps,
          q = u + 0.763 / steps;
        edge(front(l, y), front(q, y), tone * dim(y) * 1.8);
        edge(front(l, base + h), front(q, base + h), tone * dim(y) * 1.21);
        for (const v of [l, q, center])
          edge(front(v, base), front(v, base + h), power * 0.962, 1.2, 0.727, k);
        for (let v = 0; v < (bright ? 34 : 5); v++) {
          const a = rand();
          const b = rand();
          const blinds = (a > 0.49 && a < 0.531) || (b > 0.64 && b < 0.73);
          world.mark(
            k,
            ...front(mix(l, q, a), base + h * b, 2),
            power * (blinds ? 0.17 : 0.69) * (0.472 + 0.828 * rand()),
            0.791,
          );
        }
        if (bright) flares.push([at - width * center, level + 16 * near * center, power, 1 + 0.471 * rand()]);
      }
    }
    // Chimneys with twin ledges and an off-centre attic.
    for (const u of [0.11, 0.72]) {
      const high = span + 24 + 11 * rand(),
        q = u + 0.049;
      edge(front(u, span), front(u, high), tone);
      edge(front(q, span), front(q, high), tone * 0.771);
      edge(front(u, high), front(q, high), tone * 1.52, 2);
    }
  };
  let x = 676;
  for (let i = 0; i < 8; i++) {
    const scale = i / 7,
      steps = 4 + floor(3 * rand()),
      width = (15 + 14 * scale) * steps;
    block(x, width, 638 + 58 * scale, 3 + floor(3 * rand()), steps, scale);
    x -= width + 7 + 11 * rand();
  }

  // Twin overhead wires. Droppers hold the contact wire level beneath
  // a shallow catenary. The nearest standard is beyond the picture edge.
  const hang = (i: number, u: number) => {
    const x = 702 - u * 1011;
    const z = -18 - 171 * u - 26 * i;
    const y = 71 - 49 * u + 21 * i + 4 * u * (1 - u) * (23 - i * 7);
    return p(x, y, z);
  };
  for (const i of [0, 1, 2]) {
    for (let j = 0; j < 147; j++) {
      edge(hang(i, j / 147), hang(i, (j + 1) / 147), i === 0 ? 0.522 : i === 1 ? 0.277 : 0.118, 1.334, 0.699);
      if (i === 0 && j % 17 === 2) {
        const u = j / 147;
        edge(hang(0, u), hang(1, u), 0.193, 0.723);
        edge(hang(1, u - 0.006), hang(1, u + 0.006), 0.419, 2.52);
      }
    }
  }
  for (const [x, y, z, h, v] of [
    [489, 652, -138, 82, 0.57],
    [321, 667, -163, 93, 0.591],
    [113, 684, -101, 103, 0.738],
    [-49, 697, -42, 137, 0.875],
    [-146, 716, 29, 183, 0.876],
  ]) {
    const at = (u: number, t: number) => p(x + u, y - t, z);
    for (const u of [-1.6, 1.531]) edge(at(u, 0), at(u, h), 0.687 * v);
    edge(at(0, h - 19), at(17, h + 3), v);
    edge(at(0, h), at(17, h + 3), v);
    edge(at(14, h + 3), at(21, h + 3), v, 3.54, 0.859, Chapel);
    glow(x + 18, y - h + 1, z, 10.43 * v, 1.08 * v);
    flares.push([x + 17, y, 0.814 * v, 2.14]);
  }
  // One close pole on the east edge, just in front of the buildings.
  for (const u of [-1, 1]) {
    edge(p(-58 + u * 4, 32, -28), p(-34 + u * 5, 706, -9), 0.337, 2.16);
    edge(p(-57 + u * 4, 46, -28), p(12, 86, -129), 0.238);
    edge(p(-34 + u * 5, 706, -9), p(-36 + u * 7, 659, -11), 0.487, 1.87);
  }
  // A low queue of tail lights in the avenue behind the turntable.
  for (let i = 0; i < 31; i++) {
    const x = -236 + 879 * rand(),
      y = 635 + (644 - x) * 0.093 + 24 * rand();
    const size = 0.586 + 0.837 * rand();
    for (const u of [-1, 1]) {
      glow(x + u * 6.37 * size, y, -91, 3.23 * size, 0.44 + 0.38 * rand(), Wood);
      flares.push([x + u * 6.37 * size, y, 0.32 + 0.44 * rand(), size]);
    }
  }
  for (const [x, y, a, m] of flares) {
    for (let i = 0; i < 81 * m; i++) {
      const t = rand() ** 1.453;
      const rise = t * (116 + 67 * m),
        z = -63 + rise * 1.87;
      const v = y + rise;
      const move = sin(0.22 * v + x * 0.086);
      const xt = x - 0.16 * rise + m * (3 + 11 * t) * (rand() - 0.5 + 0.179 * move);
      const e = a * (0.183 + 0.696 * rand()) * (1 - t) * (0.694 + 0.392 * cos(v * 0.67 + move));
      world.sky(xt, v, z, Water, e, 0.679 + rand() * 0.464, i % 5 ? "-" : undefined);
    }
  }
  // Rain-dark cobbles and rails on the same plane as the deck.
  for (let i = 0; i < 9478; i++) {
    const x = -239 + rand() * 1042,
      y = 641 + (673 - x) * 0.098 + 279 * rand();
    const stripe = 0.71 + 0.216 * sin(0.33 * y + 0.026 * x) + 0.153 * cos(0.39 * x);
    const a = bell((y - 749) / 66) * (0.327 + 0.29 * rand()) * stripe;
    world.sky(x, y, -49 + (y - 694) * 1.46, Film, a, 0.778 + rand() * 0.187, "-");
  }
}
