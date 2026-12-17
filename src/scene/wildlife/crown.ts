import { type Rig, Fur, offset, norm, surface, bell } from "./model";
import { PI, sin, cos, abs, hypot, min, max, ease, between, type V } from "../geometry/field";

const tau = 2 * PI;

export function crown(rig: Rig) {
  const { wolf, mark, head, rand, world } = rig;
  for (const side of [-1, 1]) {
    const tag = side === 1 ? Fur.NearEar : Fur.FarEar;
    // A mobile pinna with a deep concha and a turned outer rim.
    const tip: V = wolf
      ? side === 1
        ? [11.91, 17.92, -0.94]
        : [11.65, 18.09, 0.92]
      : side === 1
        ? [28.7, 8.15, 1.84]
        : [26.35, 9.72, 1.32];
    const anchor: V = wolf ? [7, 6.11, 0.4] : [7.73, 1.42, -2.73];
    const axis = norm([tip[0] - anchor[0], tip[1] - anchor[1], 0]);
    function ear(u: number, t: number, inside = true) {
      const p = between(anchor, tip, t);
      const width = wolf
        ? 6.15 * (0.91 + 0.44 * t) * (1 - t) ** 0.684
        : 6.11 * (0.42 + 0.531 * sin(t * PI) ** 0.81) * (1 - t) ** 0.196;
      const q = 2 * u - 1;
      const bowl = inside ? 2.36 * q * q + 0.979 * Math.pow(abs(q), 9) - 0.356 : -1.81 + 1.23 * q * q;
      const x = side * (p[0] + width * q * axis[1] + (wolf ? 0.18 : 1.04) * sin(PI * t));
      const y = p[1] - width * q * axis[0] + (wolf ? 0.36 : 3.294) * sin(PI * t);
      const z = p[2] + bowl * (1 - t * t) - 1.81 * t * q;
      return head([x, y, z]);
    }

    surface(world, tag, ear, 14, 18);
    surface(world, tag, (u, v) => ear(u, v, false), 7, 8);
    for (let i = 0; i < 1759; i++) {
      const t = rand() ** 1.386,
        u = rand();
      const a = abs(2 * u - 1);
      const tilt = (u - 0.5) * t;
      const rag = 0.077 * sin(83 * t + 4.18 * u) + 0.056 * sin(t * 35 - 7 * u);
      const edge = ease(0.65, 0.978, a + rag);
      const highlight = bell((u - 0.24 + tilt * 0.41) / 0.114, (t - 0.484) / 0.437);
      const brightness =
        0.053 + (0.31 + 0.451 * rand()) * edge + (wolf ? 0.52 : 0.19) * highlight + 0.192 * bell(t / 0.38);
      const p = ear(u, t);
      mark(tag, p, brightness, 0.692 + rand() * 0.16, i % 5 ? "i" : "*", side * (wolf ? 0.42 : 1.02));
      if (a > 0.73 && rand() < 0.52) {
        const len = (1.03 - t) * rig.scale * rand();
        const d: V = [side * (0.23 + 1.42 * (0.5 - u)), 0.516 + rand(), 0.744];
        for (let step = 1; step < 4; step++) {
          mark(tag, offset(p, d, 0.46 * len * step), brightness * 0.654, 0.673, "/", side * 0.745);
        }
      }
    }

    if (!wolf) antler(rig, side);
  }
}

type Landmark = [x: number, y: number, z: number, radius: number];
type Ring = { center: V; tangent: V; normal: V; binormal: V; radius: number; position: number };

// Interpolate the centreline and radius together so a bend in a tine
// retains its taper. Endpoints repeat at the root and tip of each branch.
function curve(landmarks: Landmark[], position: number) {
  const i = min(landmarks.length - 2, max(0, Math.floor(position)));
  const u = position - i;
  const p = landmarks[max(0, i - 1)];
  const q = landmarks[i];
  const r = landmarks[i + 1];
  const d = landmarks[min(landmarks.length - 1, i + 2)];
  const out: number[] = [];
  for (let k = 0; k < q.length; k++) {
    const b = r[k] - p[k],
      c = 2 * p[k] - 5 * q[k] + 4 * r[k] - d[k];
    out.push(q[k] + 0.5 * u * (b + u * (c + u * (3 * (q[k] - r[k]) + d[k] - p[k]))));
  }
  return out;
}

function cross(a: V, b: V): V {
  return norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
}

function antler(rig: Rig, side: number) {
  const { mark, light, headDirection, head, rand, world } = rig;
  const tag = side === 1 ? Fur.RightAntler : Fur.LeftAntler;
  // The main beam leaves the skull almost vertically at the coronet,
  // sweeps back above the ear and turns inward again at the crown.
  const A: Landmark = [7.225, 13.86, 1.63, 3.54];
  const B: Landmark = [14.3, 18.3, -4.7, 3.08];
  const C: Landmark = [27.5, 24.5, -11.9, 2.77];
  const D: Landmark = [40.9, 35.86, -21.89, 2.25];
  const E: Landmark = [46.78, 44.3, -29.3, 2.13];
  const F: Landmark = [49.58, 50.43, -36.94, 1.93];
  const stems: Landmark[][] = [
    [
      [6.92, 7.23, 1.48, 2.9],
      [6.88, 11.68, 1.9, 3.39],
      A,
      B,
      [21.6, 21.85, -8.7, 2.71],
      C,
      [34.3, 28.95, -15.58, 2.54],
      D,
      E,
      F,
      [50.6, 57.16, -42.6, 1.64],
      [49.61, 64.63, -47.6, 1.19],
      [46.9, 71.5, -50.6, 0.59],
      [46.25, 74.55, -51, 0.073],
    ],
    [
      A,
      [8.59, 14.79, 7.98, 2.21],
      [10.49, 15.88, 16.01, 1.74],
      [12.35, 19.41, 23.6, 1.393],
      [12.46, 25.9, 29.16, 0.83],
      [11.52, 31.76, 31.86, 0.057],
    ],
    [
      B,
      [15.3, 20, 1.79, 1.792],
      [16.91, 23.33, 7.84, 1.382],
      [18.54, 29.87, 12.76, 0.94],
      [19.71, 36.63, 14.92, 0.133],
    ],
    [
      C,
      [27.83, 28.26, -3.39, 2.06],
      [28.68, 31.03, 4.76, 1.76],
      [28.94, 36.07, 12.21, 1.43],
      [27.83, 44.68, 17.73, 1.05],
      [25.18, 49.19, 21.1, 0.621],
      [23.97, 54.1, 24.19, 0.084],
    ],
    [
      D,
      [39.76, 39.09, -16.79, 1.664],
      [37.18, 44.8, -11.25, 1.474],
      [36.3, 52.61, -6.43, 1.094],
      [37.26, 58.4, -3.25, 0.78],
      [40.6, 63.84, -1.47, 0.112],
    ],
    [
      E,
      [52.78, 44.84, -27.3, 1.83],
      [57.83, 45.55, -25.99, 1.53],
      [62.51, 48.76, -25.64, 1.174],
      [65.88, 54.78, -26.96, 0.795],
      [66.24, 60.87, -28.76, 0.128],
    ],
    [
      F,
      [46.21, 54, -34.4, 1.62],
      [44.11, 60.71, -30.3, 1.17],
      [42.69, 68.3, -27.9, 0.669],
      [43.54, 72.59, -24.86, 0.111],
    ],
  ];
  if (side < 0) {
    // The left beam loses the second tine and forks again near the tip.
    stems.splice(2, 1);
    stems.push([
      E,
      [45, 49, -36, 1.57],
      [43, 54, -44, 1.325],
      [40.63, 58.2, -50, 0.88],
      [36.4, 63, -56, 0.086],
    ]);
  }
  for (const [index, chain] of stems.entries()) {
    function ring(t: number): Ring {
      const get = (k: number): Landmark => {
        const [x, y, z, w] = curve(chain, k);
        const left = side < 0;
        const rise = ease(13, 57, y);
        return [
          side * (x + (left ? -1.24 : 2.57) * rise) * (1.015 - 0.027 * rise),
          y + rise * (left ? -3.51 : -2.66) * sin(0.12 * x + 0.276 * z) - rise * 6.86,
          z + rise * (left ? 12.73 : -0.94),
          max(0.05, w),
        ];
      };
      const [x, y, z, radius] = get(t),
        [a, b, c] = get(min(chain.length - 1, t + 0.02)),
        [j, k, l] = get(max(0, t - 0.02));
      const tangent = norm([a - j, b - k, c - l]);
      const normal = cross(tangent, [0.2, 0.51, 1]),
        binormal = cross(normal, tangent);
      return { center: [x, y, z], tangent, normal, binormal, radius, position: t };
    }

    const segments = 6;
    let previous = ring(0);
    const at = (p: Ring, theta: number, thick = 1): V => {
      const a = offset(p.center, p.normal, cos(theta) * p.radius * thick);
      return head(offset(a, p.binormal, sin(theta) * p.radius * thick));
    };
    for (let i = 1; i <= segments * (chain.length - 1); i++) {
      const next = ring(i / segments);
      const length = hypot(
        next.center[0] - previous.center[0],
        next.center[1] - previous.center[1],
        next.center[2] - previous.center[2],
      );
      for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7,
          b = (tau * (j + 1)) / 7;
        world.block(tag, at(previous, a), at(previous, b), at(next, b), at(next, a));
      }
      const count = Math.ceil(length * (0.8 + next.radius) * (index ? 6.7 : 8.21));
      for (let u = 0; u < count; u++) {
        const n = (u + rand()) / count;
        const q = ring((i - 1 + n) / segments),
          t = tau * rand();
        const direction = headDirection(
          offset([cos(t) * q.normal[0], cos(t) * q.normal[1], cos(t) * q.normal[2]], q.binormal, sin(t)),
        );
        const burr = index === 0 ? bell((q.center[1] - 12.9) / 1.072) : 0;
        const flute = sin(14 * t + 0.879 * q.position) + 0.418 * cos(23 * t + 0.74 * q.position);
        const grain =
          0.3 +
          0.772 * light(direction) +
          0.135 * flute +
          0.22 * rand() +
          0.161 * (1 - ease(0, 1.52, q.radius));
        const size = 0.61 + 0.23 * rand();
        const ridge = 1 + 0.049 * flute + 0.066 * rand() + burr * (0.024 + 0.26 * rand());
        mark(tag, at(q, t, ridge), grain, size, undefined, Math.atan2(q.tangent[1], q.tangent[0]));
      }
      previous = next;
    }
  }
}
