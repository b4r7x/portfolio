import { agentSkillsProject } from "../../../shared/projects/agent-skills";
import { PI, abs, cos, sin, max, hypot, sqrt, type V } from "../../geometry/field";
import { type World, Layer } from "../../geometry/world";

type Curve = (t: number) => V;
const tau = 2 * PI;
const bezier =
  (a: V, b: V, c: V, d: V): Curve =>
  (t) => {
    const s = 1 - t,
      l = s * s * s,
      m = 3 * t * s * s,
      n = 3 * t * t * s,
      h = t * t * t;
    return [
      a[0] * l + b[0] * m + c[0] * n + d[0] * h,
      a[1] * l + b[1] * m + c[1] * n + d[1] * h,
      a[2] * l + b[2] * m + c[2] * n + d[2] * h,
    ];
  };
const length = (f: Curve) => {
  let old = f(0),
    d = 0;
  for (let i = 1; i <= 16; i++) {
    const p = f(i / 16);
    d += hypot(p[0] - old[0], p[1] - old[1], p[2] - old[2]);
    old = p;
  }
  return d;
};

// Each branch starts at one of the six routers. A bearing is an entry
// from the actual registry. Branches join the trunk at different depths.
const knots: V[][] = [
  [
    [895, 339, 96],
    [782, 348, 84],
    [722, 302, -7],
    [798, 267, 3],
    [699, 221, 13],
    [875, 206, 74],
    [794, 167, 122],
    [921, 130, 39],
    [961, 253, 112],
    [910, 275, 29],
    [969, 196, -86],
  ],
  [
    [757, 460, -57],
    [682, 406, -36],
    [656, 494, 54],
    [838, 476, 126],
    [742, 552, 18],
  ],
  [
    [1052, 212, -83],
    [1012, 111, -193],
    [1084, 135, -13],
    [1139, 134, 25],
    [1164, 190, 66],
    [1120, 252, -20],
  ],
  [
    [1187, 300, 67],
    [1281, 249, -61],
    [1241, 174, 79],
    [1131, 362, 99],
  ],
  [
    [1264, 410, -82],
    [1345, 339, -99],
    [1350, 445, 41],
    [1316, 492, 120],
    [1255, 340, 30],
  ],
  [
    [1117, 496, 121],
    [1210, 562, 36],
    [1196, 464, 143],
    [1142, 584, 90],
  ],
];
const fork: V[][] = [
  [
    [1032, 587, 2],
    [999, 442, -14],
    [888, 436, 58],
  ],
  [
    [1017, 538, -18],
    [939, 444, -107],
    [880, 529, -58],
  ],
  [
    [994, 462, 13],
    [1064, 337, -146],
    [996, 311, -97],
  ],
  [
    [997, 459, 5],
    [1096, 340, -28],
    [1162, 436, 65],
  ],
  [
    [1019, 548, -29],
    [1098, 465, -115],
    [1232, 535, -147],
  ],
  [
    [1010, 616, 24],
    [1006, 548, 85],
    [1119, 557, 153],
  ],
];
export function arbor(world: World) {
  const rand = world.rnd;
  function limb(path: Curve, start: number, end: number, strength = 1, filament = false) {
    const len = length(path);
    const phase = rand() * tau;
    const strands = Math.ceil((start + end) * 0.433 + 1);
    for (let i = 0; i < strands; i++) {
      const a = (i / strands) * tau;
      const extent = 0.75 + 0.318 * rand();
      const primary = filament && i % 7 === 1;
      const hue = primary ? 1.31 : (0.682 + 0.32 * cos(3.41 * i)) * (0.51 + 0.65 * rand()) * strength;
      const count = Math.floor(len * (primary ? 0.638 : 0.267 + 0.138 * rand()));
      for (let j = 0; j < count; j++) {
        const t = (j + rand()) / count;
        const [x, y, z] = path(t);
        const [u, v] = path(t + 0.004);
        const d = hypot(u - x, v - y) || 1;
        const angle = a + 0.39 * sin(t * 8 + phase) + 0.16 * cos(t * 21 + phase) + t * 1.41;
        const radius = (end + (start - end) * (1 - t) ** 1.39) * extent * (1 + 0.127 * sin(15 * t + phase));
        const b = cos(angle) * radius,
          front = sin(angle);
        const q = primary ? 0.613 + 0.459 * cos(t * 28 + phase) : 0.4 + 0.37 * rand() + 0.268 * front;
        world.mark(
          primary ? Layer.Cable : Layer.Spar,
          x - ((v - y) * b) / d,
          y + ((u - x) * b) / d,
          z + front * radius,
          hue * q,
          0.712 + 0.283 * rand(),
          primary ? (j % 5 === 0 ? "+" : ".") : undefined,
        );
      }
    }
  }

  function leaf(x: number, y: number, z: number, dir: number, scale: number) {
    const tilt = (0.02 + rand() * 0.701) * dir;
    const reach = scale * (18 + 74 * rand());
    const arc = bezier(
      [x, y, z],
      [x + dir * reach * 0.72, y + 4, z + 25],
      [x + dir * reach * 0.57, y - reach * 0.53, z + 11],
      [x + reach * dir, y - (0.18 + abs(tilt)) * reach, z - rand() * 41],
    );
    limb(arc, 2.1, 0.42, 0.81);
    for (let i = 0; i < 9; i++) {
      const [x0, y0, z0] = arc(0.44 + rand() * 0.52);
      const l = scale * (8 + 24 * rand()),
        a = PI * (-0.86 + 0.74 * rand()) + (dir < 0 ? 0.294 : 0);
      for (let j = 0; j < 21; j++) {
        const t = rand(),
          u = (rand() - 0.53) * sin(t * PI) * l * 0.42;
        world.mark(
          Layer.Grain,
          x0 + l * t * cos(a) - u * sin(a),
          y0 + l * t * sin(a) + u * cos(a),
          z0 + t * l * 0.633,
          0.183 + 0.247 * rand(),
          0.658 + 0.343 * rand(),
          rand() < 0.21 ? "+" : undefined,
        );
      }
    }
  }
  const trunk = bezier([1012, 736, 15], [1083, 615, 23], [961, 559, -42], [1013, 397, 0]);
  limb(trunk, 68, 11, 1.26, true);
  for (let i = 0; i < 21; i++) {
    const a = (tau * (i + rand() * 0.48)) / 21,
      l = 112 + rand() * 185;
    const side = cos(a),
      end: V = [1014 + l * side, 741 + 16 * sin(2 * a) + sqrt(l) * 0.38, l * sin(a)];
    const root = bezier(
      trunk(0.074 + rand() * 0.296),
      [1011 + 86 * side, 721 - 56 * rand(), 92 * sin(a)],
      [1011 + l * 0.62 * side, 731 + 33 * cos(a * 6), l * 0.686 * sin(a)],
      end,
    );
    limb(root, 9 + 22 * rand(), 0.56, 0.923, true);
    for (let j = 0; j < 3; j++) {
      const [x, y, z] = root(0.417 + 0.42 * rand());
      limb(
        bezier(
          [x, y, z],
          [x + side * 22, y + 6, z + 12],
          [x + side * 36, 751, z + 51],
          [x + side * 71, 748, z + 67],
        ),
        4,
        0.24,
        0.714,
      );
    }
  }

  // Registry entries take half steps from Layer.Wheel, so up to 64 of them
  // stay below Layer.Animal. The shaders read them back with entry().
  function bearing(pos: V, index: number, router: boolean, word: string) {
    const [x, y, z] = pos,
      R = router ? 31 : 12 + (index % 4) * 2.77,
      k = Layer.Wheel + index / 2;
    const outer = router ? 1.25 : 1.074;
    for (let i = 0; i < R * R * (router ? 2.45 : 3.26); i++) {
      const a = tau * rand(),
        v = sqrt(rand()),
        s = sin(a) * v,
        c = cos(a) * v,
        h = sqrt(1 - v * v);
      const metal = 0.633 - 0.313 * s - 0.233 * c + 0.27 * h;
      const hole = v < 0.31 || (v > 0.64 && v < 0.77);
      const rim = hole ? 0.084 : metal * (0.614 + 1.07 * abs(c) ** 6);
      const light = 0.267 + 0.573 * max(0, -0.622 * s - 0.513 * c + 0.694 * h) ** 5;
      world.mark(
        k,
        x + R * c,
        y + R * s,
        z + R * h,
        rim * (0.506 + rand() * 0.591) + 0.358 * light,
        0.672 + 0.497 * rand(),
      );
    }
    const value = word.toUpperCase() + " / ";
    for (let j = 0; j < 3; j++) {
      const count = Math.floor(R * (j === 0 ? 4.1 : 2.55));
      for (let i = 0; i < count; i++) {
        const a = (tau * i) / count,
          b = R * [0.962, 0.347, outer][j];
        const letter = j === 2 && router ? value[i % value.length] : j === 2 ? "." : i % 4 ? "+" : "*";
        world.mark(
          k,
          x + cos(a) * b,
          y + sin(a) * b,
          z + (j === 0 ? R * 0.36 : j === 1 ? R : 0),
          j === 0 ? 1.15 : 0.969,
          j === 2 && router ? 1.27 : 0.897,
          letter,
        );
      }
    }
    for (let i = 0; i < 51; i++) {
      const a = tau * rand(),
        d = R * (1.021 + rand() ** 3 * 0.68);
      world.mark(
        k,
        x + d * cos(a),
        y + d * sin(a),
        z + R * 0.81,
        0.319 + rand() * 0.58,
        1.03,
        i % 5 === 0 ? "+" : ".",
      );
    }
  }

  const entries = agentSkillsProject.registry.entries;
  const types = [...new Set(entries.map((e) => e.tag))];
  for (const [branch, tag] of types.entries()) {
    const [a, b, c] = fork[branch],
      nodes = knots[branch];
    const path = bezier(a, b, c, nodes[0]);
    limb(path, 28 - branch * 1.9, 6.31, 1.22, true);
    let slot = 0;
    for (const [id, entry] of entries.entries()) {
      if (entry.tag !== tag) continue;
      const pt = nodes[slot];
      if (slot) {
        const src = nodes[0],
          dir = pt[0] < src[0] ? -1 : 1;
        const dy = pt[1] - src[1],
          dx = pt[0] - src[0];
        const joint = bezier(
          src,
          [src[0] + dx * 0.162 + dir * 23, src[1] + dy * 0.162 - 6, src[2] + 26],
          [pt[0] - dx * 0.53, pt[1] + 22 * sin(slot * 1.86), pt[2] - 41],
          pt,
        );
        limb(joint, 4.7, 1.07, 1.29, true);
        for (let l = 0; l < 3; l++) {
          const [x, y, z] = joint(0.36 + 0.6 * rand());
          leaf(x, y, z, dir, 0.37 + 0.42 * rand());
        }
      }
      bearing(pt, id, slot === 0, entry.tag);
      slot++;
    }
  }
  for (let i = 0; i < 3240; i++) {
    const x = -55 + 1628 * rand(),
      y = 53 + 636 * rand();
    world.sky(
      x,
      y,
      -946 + rand() * 864,
      Layer.Stars,
      0.098 + rand() ** 3 * 0.657,
      0.642 + 0.432 * rand(),
      i % 19 ? "." : "+",
    );
  }
}
