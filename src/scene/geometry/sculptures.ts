import { createSeededRandom } from "../../shared/deterministic-random";
import type { ProjectSlug } from "../../shared/projects";
import { between as line, type V as P } from "./field";

type Q = [number, number];
type Curve = (s: number) => P;
const { cos, sin, PI, hypot } = Math,
  TAU = 2 * PI;
const delta = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P, b: P): P => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: P): P => {
  const r = hypot(...a) || 1;
  return [a[0] / r, a[1] / r, a[2] / r];
};
const polar = (r: number, a: number, z: number, x = 0, y = 0): P => [x + r * cos(a), y + r * sin(a), z];
const loop =
  (r: number, z: number, a = 0, len = TAU, x = 0, y = 0): Curve =>
  (u) =>
    polar(r, a + len * u, z, x, y);
const chars = ".:+*=#!@01235789:/+=<>%*";
const arc =
  (a: P, b: P, c: P): Curve =>
  (u) =>
    line(line(a, b, u), line(b, c, u), u);
function grid(n: number, f: (u: number) => P) {
  return Array.from({ length: n + 1 }, (_, i) => f(i / n));
}

type Face = { a: P; b: P; c: P; n: P; tag: number; tone: number; end: number };
type Stamp = { point: P; part: number; tone: number; size: number; ch: string };
// The same shells are sampled as type and drawn into a depth target. A part
// therefore hides its back at every orientation, even halfway through a cut.
class Print {
  faces: Face[] = [];
  strokes: Stamp[] = [];
  mass = 0;
  part = 0;
  triangle(a: P, b: P, c: P, tone = 1, cost = 1) {
    const n = cross(delta(b, a), delta(c, a));
    const s = hypot(...n);
    if (s < 1e-10) return;
    this.mass += s * cost;
    this.faces.push({ a, b, c, n: [n[0] / s, n[1] / s, n[2] / s], tag: this.part, tone, end: this.mass });
  }
  quad(a: P, b: P, c: P, d: P, tone = 1, cost = 1) {
    this.triangle(a, b, c, tone, cost);
    this.triangle(a, c, d, tone, cost);
  }
  path(f: Curve, count: number, text = ".", size = 1, tone = 1) {
    for (let i = 0; i < count; i++) {
      const ch = text[i % text.length];
      if (ch === " ") continue;
      this.strokes.push({ point: f((i + 0.5) / count), part: this.part, tone, size, ch });
    }
  }
  edge(a: P, b: P, step = 0.005, letters = ".", size = 0.9, tone = 1) {
    this.path((u) => line(a, b, u), Math.ceil(hypot(...delta(a, b)) / step), letters, size, tone);
  }
  // Facets are shared by the outline and the drum of a turned part.
  turn(outline: Q[], segments: number, angle = 0, span = TAU, tone = 1, x = 0, y = 0) {
    const planes = outline.map(([r, z]) => grid(segments, loop(r, z, angle, span, x, y)));
    for (let k = 1; k < planes.length; k++) {
      const p = planes[k - 1],
        q = planes[k];
      const dropping = outline[k][1] < outline[k - 1][1];
      for (let j = 1; j <= segments; j++)
        this.quad(
          p[j - 1],
          p[j],
          q[j],
          q[j - 1],
          tone * (dropping ? 0.8 : 1),
          outline[k][1] < 0 && outline[k - 1][1] < 0 ? 0.53 : 1,
        );
    }
  }
  ring(inner: number, outer: number, z: number, d: number, tone = 1, x = 0, y = 0, n = 96) {
    const low = z - d,
      step = Math.min(0.005, (outer - inner) * 0.13, d * 0.28);
    this.turn(
      [
        [inner, low],
        [inner, z - step],
        [inner + step, z],
        [outer - step, z],
        [outer, z - step],
        [outer, low],
        [inner, low],
      ],
      n,
      0,
      TAU,
      tone,
      x,
      y,
    );
    this.path(loop(outer - step, z + 0.0005, 0, TAU, x, y), Math.ceil(outer * 1110), ".", 0.92, tone);
  }
  // Straight sided machined profiles. Each span goes from the left cut
  // to the right cut in local y. Consecutive spans share an edge.
  slab(points: Q[], back: number, front: number, tone = 1) {
    const ps = points.map(([x, y]): P => [x, y, front]);
    const qs = points.map(([x, y]): P => [x, y, back]);
    const L = ps.length;
    for (let i = 0; i < L; i++) {
      const j = (i + 1) % L;
      this.quad(ps[i], qs[i], qs[j], ps[j], tone * 0.89, 0.84);
      this.edge(ps[i], ps[j], 0.0042, ".", 1.18, tone);
      this.edge(qs[i], qs[j], 0.005, ".", 0.88, tone);
      if (i >= 2) {
        this.triangle(ps[0], ps[i - 1], ps[i], tone);
        this.triangle(qs[0], qs[i], qs[i - 1], tone * 0.75, 0.45);
      }
    }
  }
  rect(x: number, y: number, w: number, h: number, back: number, front: number, tone = 1) {
    this.slab(
      [
        [x - w / 2, y - h / 2],
        [x + w / 2, y - h / 2],
        [x + w / 2, y + h / 2],
        [x - w / 2, y + h / 2],
      ],
      back,
      front,
      tone,
    );
  }
  ball(center: P, r: number, tone = 1, n = 18, depth = 1) {
    const [x, y, z] = center;
    const steps = Math.ceil(n * 0.56);
    const outline = Array.from(
      { length: steps + 1 },
      (_, i): Q => [r * sin((PI * i) / steps), z + r * depth * cos((PI * i) / steps)],
    );
    this.turn(outline, n, 0, TAU, tone, x, y);
  }
  tube(f: Curve, r: number, n = 12, tone = 1, sides = 8) {
    let rim: P[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        p = f(u),
        t = unit(delta(f(Math.min(u + 0.001, 1)), f(Math.max(u - 0.001, 0))));
      const h = unit(cross(t, Math.abs(t[2]) > 0.94 ? [0, 1, 0] : [0, 0, 1]));
      const v = cross(t, h);
      const row = grid(sides, (a) => [
        p[0] + r * (cos(TAU * a) * h[0] + sin(TAU * a) * v[0]),
        p[1] + r * (cos(TAU * a) * h[1] + sin(TAU * a) * v[1]),
        p[2] + r * (cos(TAU * a) * h[2] + sin(TAU * a) * v[2]),
      ]);
      if (i) for (let k = 0; k < sides; k++) this.quad(rim[k], rim[k + 1], row[k + 1], row[k], tone);
      rim = row;
    }
  }
  // Equal-mass distribution prevents small separate parts being lost
  // when the sculpture is seen edge on.
  ink(total: number, seed: number) {
    const rng = createSeededRandom(seed);
    const positions = new Float32Array(total * 3);
    const normals = new Float32Array(total * 4);
    const glyphs = new Float32Array(total * 3);
    const solid = new Float32Array(this.faces.length * 9);
    const parts = new Uint8Array(this.faces.length);
    const n = Math.min(Math.floor(total * 0.5), this.strokes.length);
    let k = 0;
    for (let j = 0; j < this.faces.length; j++) {
      const f = this.faces[j];
      solid.set(f.a, 9 * j);
      solid.set(f.b, 9 * j + 3);
      solid.set(f.c, 9 * j + 6);
      parts[j] = f.tag;
    }
    for (let i = 0; i < total; i++) {
      if (i < n) {
        const s = this.strokes[Math.floor((i * this.strokes.length) / n)];
        positions.set(s.point, i * 3);
        normals[i * 4 + 3] = s.part;
        glyphs.set([s.ch.charCodeAt(0) - 32, s.size, s.tone], i * 3);
      } else {
        const at = ((i - n + rng()) / (total - n)) * this.mass;
        while (k + 1 < this.faces.length && this.faces[k].end < at) k++;
        const f = this.faces[k];
        const s = Math.sqrt(rng()),
          v = rng();
        const point = line(f.a, line(f.b, f.c, v), s);
        positions.set(point, i * 3);
        normals.set(f.n, i * 4);
        normals[4 * i + 3] = f.tag;
        const large = rng();
        const size = (large > 0.98 ? 1.54 : large > 0.8 ? 1.04 : 0.56) * (0.85 + 0.24 * rng());
        const ch = chars[Math.floor(rng() * chars.length)];
        glyphs.set([ch.charCodeAt(0) - 32, size, f.tone], i * 3);
      }
    }
    return { positions, normals, glyphs, solid, parts };
  }
}

// Five threaded barrels. Diffgazer's actual split mark sits inside the
// front element. The engraved drops around each barrel are its knurling.
function optics(g: Print) {
  const words = ["CORRECTNESS/", "SECURITY/", "PERFORMANCE/", "SIMPLICITY/", "TESTS/"];
  for (let k = 0; k < 5; k++) {
    const r = 0.442 - 0.053 * k,
      z = -0.174 + 0.085 * k,
      d = 0.051;
    g.part = k;
    g.ring(r - 0.042, r, z, d, 1, 0, 0, 124);
    const c = 56 - 4 * k;
    for (let j = 0; j < c; j++) {
      const a = (TAU * j) / c;
      const outer = polar(r - 0.006, a, z + 0.001);
      g.edge(outer, polar(r - (j % 4 === 0 ? 0.033 : 0.018), a, z + 0.001), 0.004, ".", 1.05);
      g.edge(
        polar(r + 0.0007, a, z - 0.006),
        polar(r + 0.0007, a + 0.013, z - d + 0.003),
        0.005,
        "|:.:",
        0.75,
      );
    }
    g.path(
      loop(r - 0.028, z + 0.002, 0.18, TAU),
      Math.floor((r - 0.028) * 285),
      words[k] + "    ",
      1.4,
      0.98,
    );
    g.path(loop(r - 0.043, z), Math.ceil(r * 1020), ".", 0.95, 0.85);
    if (k < 4)
      for (let j = 0; j < 3; j++) {
        const a = (TAU * j) / 3 + 1.2 * k;
        const a0 = polar(r - 0.034, a, z - 0.006),
          a1 = polar(r - 0.057, a, z + 0.041);
        g.tube((s) => line(a0, a1, s), 0.005, 1, 0.76, 5);
      }
  }
  g.part = 5;
  g.ring(0.147, 0.154, 0.206, 0.034, 0.84, 0, 0, 72);
  g.rect(0, 0, 0.019, 0.17, 0.169, 0.214, 1.3);
  for (const sign of [-1, 1])
    for (const i of [-1, 0, 1]) {
      const len = i === 0 ? 0.117 : 0.085;
      g.rect(sign * (0.035 + len / 2), i * 0.055, len, 0.021, 0.167, 0.214, 1.3);
    }
}
// An extruded [ / ] and the offset copies that pass through it.
function relay(g: Print) {
  for (const s of [-1, 1]) {
    g.part = s === -1 ? 0 : 2;
    for (let i = 0; i < 3; i++) {
      const z = 0.059 - 0.092 * i;
      const weight = i === 0 ? 1 : i === 1 ? 0.71 : 0.55;
      g.rect(s * 0.371, 0, 0.097, 0.795, z - 0.052, z, weight);
      for (const side of [-1, 1]) g.rect(s * 0.238, side * 0.35, 0.168, 0.095, z - 0.052, z, weight);
      if (!i) {
        for (let l = 0; l < 3; l++)
          g.path(
            (v) => [s * (0.343 + l * 0.023), 0.32 - v * 0.64, z + 0.001],
            36,
            l === 1 ? (s === -1 ? "PLAN/" : "BUILD/") : "|   .   ",
            1.68,
          );
        for (let l = 0; l < 40; l++)
          g.edge(
            [s * 0.42, (l - 19.5) * 0.019, z - 0.009],
            [s * 0.42, (l - 19.5) * 0.019, z - 0.049],
            0.006,
            ".",
            0.9,
          );
      }
    }
    for (const y of [-0.35, 0.35]) {
      g.ring(0, 0.022, 0.061, 0.003, 0.6, s * 0.37, y, 20);
      g.edge([s * 0.37 - 0.011, y - 0.011, 0.063], [s * 0.37 + 0.011, y + 0.011, 0.063], 0.003, ".", 1.18);
    }
  }
  g.part = 1;
  for (let i = 0; i < 3; i++) {
    const z = 0.108 - i * 0.093;
    g.slab(
      [
        [-0.191, -0.318],
        [-0.078, -0.318],
        [0.191, 0.318],
        [0.078, 0.318],
      ],
      z - 0.059,
      z,
      1.08 - i * 0.2,
    );
  }
  for (let i = 0; i < 7; i++) {
    const y = 0.24 - 0.08 * i,
      x = y * 0.422;
    g.edge([x - 0.039, y, 0.109], [x + 0.039, y, 0.109], 0.01, "///   //", 1.1);
  }
}

function rotor(g: Print) {
  for (let i = 0; i < 3; i++) {
    const a = PI / 2 - (i * TAU) / 3,
      start = a - 0.562,
      span = 1.124;
    g.part = i;
    const cut = (z: number, r: number) => loop(r, z, start, span);
    g.turn(
      [
        [0.145, -0.057],
        [0.145, 0.048],
        [0.155, 0.059],
        [0.382, 0.059],
        [0.398, 0.044],
        [0.398, -0.057],
        [0.145, -0.057],
      ],
      36,
      start,
      span,
    );
    for (const edge of [start, start + span]) {
      g.quad(
        polar(0.145, edge, -0.057),
        polar(0.398, edge, -0.057),
        polar(0.398, edge, 0.049),
        polar(0.145, edge, 0.049),
        0.85,
      );
      g.edge(polar(0.146, edge, 0.06), polar(0.383, edge, 0.06), 0.0035, ".", 1);
    }
    for (const r of [0.159, 0.338, 0.381]) g.path(cut(0.06, r), 88, ".", 1.04);
    g.path(cut(0.061, 0.368), 24, ["PIPELINE + ", "LOOP + ", "DOCTRINE + "][i], 1.45);
    for (let k = 0; k < 9; k++) {
      const theta = start + 0.1 + k * 0.115;
      g.edge(polar(0.27, theta, 0.06), polar(0.328, theta, 0.06), 0.005, ":.", 0.95);
    }
  }
  g.part = 6;
  g.ring(0.422, 0.446, -0.025, 0.086, 0.94, 0, 0, 165);
  for (let j = 0; j < 112; j++) {
    const a = (j * TAU) / 112;
    const z = j % 4 === 0 ? -0.029 : -0.064;
    g.edge(polar(0.4465, a, z), polar(0.4465, a, -0.11), 0.006, "|.", 1.03);
  }
  for (let j = 0; j < 28; j++) {
    const a = PI * 0.5 - (TAU * j) / 28;
    g.edge(polar(0.445, a, -0.024), polar(j % 7 === 0 ? 0.406 : 0.422, a, -0.024), 0.003, ":.|", 1.33);
    if (!j) {
      g.slab(
        [
          [-0.016, 0.448],
          [0, 0.401],
          [0.016, 0.448],
        ],
        -0.035,
        -0.017,
        1.32,
      );
    } else if (j % 7 === 0) {
      const p = polar(0.433, a, -0.023);
      g.ring(0.002, 0.007, -0.021, 0.006, 1.4, p[0], p[1], 14);
    }
  }
  g.part = 3;
  g.ring(0.106, 0.134, 0.097, 0.222, 1);
  g.part = 4;
  g.ring(0.077, 0.101, 0.123, 0.208, 0.76);
  g.part = 5;
  g.ring(0.008, 0.066, 0.137, 0.236, 1.12);
  g.path(loop(0.468, -0.074), 186, "+ . . . ", 1.18);
}

function bot(g: Print) {
  const frame = (x: number, y: number, w: number, h: number, r: number, z: number): Curve => {
    const p = (a: number): P => [
      x + Math.sign(cos(a)) * (w / 2 - r) + r * cos(a),
      y + Math.sign(sin(a)) * (h / 2 - r) + r * sin(a),
      z,
    ];
    const K = 10;
    const corners = Array.from({ length: 4 }, (_, j) =>
      grid(K, (s) => p(((j + 0.0001 + s * 0.9998) * PI) / 2)),
    );
    const all = corners.flat();
    return (u) => {
      const k = u * all.length,
        index = Math.floor(k) % all.length;
      return line(all[index], all[(index + 1) % all.length], k % 1);
    };
  };
  g.part = 0;
  const outer = frame(0, 0.089, 0.455, 0.348, 0.096, 0.065);
  const front = frame(0, 0.089, 0.416, 0.312, 0.08, 0.096);
  const inner = frame(0, 0.089, 0.37, 0.27, 0.059, 0.096);
  const back = frame(0, 0.089, 0.455, 0.348, 0.096, -0.071);
  const border = (a: Curve, b: Curve, w: number) => {
    for (let j = 0; j < 44; j++) g.quad(a(j / 44), a((j + 1) / 44), b((j + 1) / 44), b(j / 44), w);
  };
  border(outer, front, 1);
  border(back, outer, 0.76);
  border(front, inner, 1.14);
  for (const f of [outer, back, front, inner])
    for (let i = 0; i < 44; i++) g.edge(f(i / 44), f((i + 1) / 44), 0.003, ".", 1.22);
  for (let j = 0; j < 44; j++) {
    g.triangle(inner(j / 44), inner((j + 1) / 44), [0, 0.089, 0.096], 0.095, 0.27);
    g.triangle(back(j / 44), back((j + 1) / 44), [0, 0.089, -0.071], 0.33, 0.33);
  }
  const pen = (f: Curve, r: number, n = 14) => {
    g.tube(f, r, n, 1.65);
    const a = f(0),
      b = f(1);
    g.ball(a, r, 1.4, 8);
    g.ball(b, r, 1.4, 8);
    g.path(f, Math.ceil(hypot(...delta(a, b)) / 0.003), "#@+", 1.04, 1.3);
  };
  for (const s of [-1, 1]) {
    g.part = 7;
    g.ball([s * 0.091, 0.09, 0.105], 0.036, 1.53, 19, 0.47);
    g.part = 8;
    pen(arc([s * 0.081, 0.186, 0.108], [s * 0.105, 0.15, 0.108], [s * 0.141, 0.153, 0.108]), 0.008);
    g.part = 0;
    g.ball([s * 0.227, 0.09, 0.005], 0.064, 0.95, 20);
    g.tube((t) => [s * 0.235, 0.037 + t * 0.113, 0.008], 0.047, 2, 1.04, 16);
  }
  g.part = 9;
  pen(arc([-0.068, -0.002, 0.11], [0, 0.082, 0.11], [0.068, -0.002, 0.11]), 0.011);
  g.part = 0;
  pen((t) => [0, 0.246 + 0.098 * t, 0], 0.011, 2);
  g.ring(0.036, 0.054, 0.018, 0.036, 1.25, 0, 0.39, 36);
  g.part = 2;
  g.rect(0, -0.116, 0.069, 0.076, -0.049, 0.057);
  g.rect(0, -0.247, 0.287, 0.201, -0.047, 0.062, 0.64);
  for (const s of [-1, 1]) {
    pen((t) => [s * 0.112, -0.35 + 0.151 * t, 0.073], 0.01, 2);
    pen(arc([s * 0.112, -0.2, 0.073], [s * 0.112, -0.173, 0.073], [0, -0.173, 0.073]), 0.01, 8);
    g.part = 1;
    pen(arc([s * 0.14, -0.17, 0], [s * 0.23, -0.33, 0], [s * 0.3, -0.217, 0.035]), 0.029);
    g.ball([s * 0.324, -0.19, 0.041], 0.054, 1, 14, 0.68);
    for (let i = 0; i < 3; i++) {
      const p: P = [s * (0.328 + i * 0.011), -0.174 - i * 0.024, 0.052];
      const q: P = [s * (0.417 + i * 0.01), -0.119 - i * 0.036, 0.072];
      pen((t) => line(p, q, t), 0.012, 2);
    }
    pen(arc([s * 0.3, -0.17, 0.064], [s * 0.267, -0.106, 0.084], [s * 0.315, -0.097, 0.064]), 0.013);
    g.part = 2;
  }
  g.part = 3;
  const x = 0.319,
    y = 0.308;
  g.ring(0.076, 0.097, 0.013, 0.028, 0.98, x, y, 44);
  const sign = (t: number): P => [x + 0.024 * sin(TAU * t), y + 0.049 - 0.098 * t, 0.016];
  pen(sign, 0.007, 22);
  pen((u) => [x, y + 0.059 - 0.118 * u, 0.015], 0.004, 2);
}

// A 12-inch record. Quiet bands are left between the three cuts and
// the run-out spirals inward to a stamped centre. The pivot and spindle
// share their coordinates with the surrounding turntable.
function record(g: Print) {
  const x = -0.048,
    y = -0.014;
  const rim = (r: number, z: number, n: number, s = ".", w = 1, t = 1) =>
    g.path(loop(r, z, 0, TAU, x, y), n, s, w, t);
  g.part = 3;
  g.ring(0.012, 0.439, -0.012, 0.067, 0.466, x, y, 120);
  for (const z of [-0.028, -0.043, -0.055, -0.068]) rim(0.439, z, 190, "# : / ", 1.37, 0.94);
  for (let i = 0; i < 118; i++) {
    const a = (TAU * i) / 118;
    g.edge(polar(0.438, a, -0.072, x, y), polar(0.438, a, -0.021, x, y), 0.0065, "/ ./ ", 1.16, 1.1);
  }
  g.part = 0;
  g.ring(0.013, 0.43, 0.013, 0.024, 0.17, x, y, 144);
  rim(0.429, 0.009, 802, ".-", 1.03, 1.44);
  rim(0.417, 0.014, 424, ": .", 0.84, 0.85);
  for (let j = 0; j < 37; j++) {
    if (j === 9 || j === 10 || j === 23 || j === 33) continue;
    const r = 0.411 - j * 0.00687;
    const gap = j === 8 || j === 22 || j === 32;
    g.path(
      (u) => polar(r - 0.0056 * u, TAU * u, 0.0145, x, y),
      Math.ceil(r * 1050),
      gap ? ".-" : "..:.+ .-...::..,",
      gap ? 1.18 : 0.916,
      gap ? 1.3 : 0.893 + 0.149 * cos(j * 2.7),
    );
  }
  g.path((u) => polar(0.158 - u * 0.021, TAU * 1.52 * u, 0.0145, x, y), 273, ". : . ", 1.1, 0.722);
  g.part = 1;
  g.ring(0.014, 0.138, 0.016, 0.005, 1.36, x, y, 70);
  rim(0.137, 0.017, 274, "+", 1.19, 1.44);
  rim(0.122, 0.017, 182, "* . * . ", 1.12, 1.36);
  rim(0.044, 0.018, 74, ".", 1.18, 1.44);
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * TAU;
    const r = 0.006 + 0.026 * (0.54 + 0.46 * sin(2.51 * i)) * (0.814 + 0.184 * cos(1.48 * i));
    g.edge(polar(0.078 - r * 0.65, a, 0.019, x, y), polar(0.081 + r, a, 0.019, x, y), 0.004, "|+", 1.2, 1.3);
  }
  g.part = 3;
  g.ring(0.001, 0.012, 0.054, 0.096, 1.5, x, y, 21);
  const px = 0.377,
    py = 0.321;
  g.ring(0.012, 0.088, 0.021, 0.108, 0.9, px, py, 56);
  g.ring(0.01, 0.062, 0.075, 0.058, 1.24, px, py, 44);
  g.ring(0.006, 0.032, 0.119, 0.044, 1.16, px, py, 26);
  for (let j = 0; j < 30; j++) {
    const a = (TAU * j) / 30;
    g.edge(polar(0.064, a, 0.022, px, py), polar(0.085, a, 0.023, px, py), 0.004, ".", 1.1, 1.73);
  }
  g.part = 2;
  const rail = (f: Curve, r: number, n = 10) => {
    g.tube(f, r, n, 1.453, 10);
    for (const dir of [-1, 1])
      g.path(
        (u) => {
          const [a, b, c] = f(u);
          return [a + dir * r * 0.85, b, c + r * 0.59];
        },
        Math.ceil(hypot(...delta(f(0), f(1))) / 0.0038),
        ".",
        1.35,
        1.313,
      );
  };
  const bend: P = [0.368, 0.042, 0.118],
    point: P = [0.298, -0.091, 0.108];
  rail((u) => line([px, py, 0.118], bend, u), 0.012, 4);
  rail(arc(bend, [0.368, -0.041, 0.118], point), 0.012, 18);
  rail((u) => line([px, py, 0.118], [0.381, 0.443, 0.118], u), 0.017, 4);
  rail((u) => line([0.378, 0.384, 0.118], [0.381, 0.444, 0.118], u), 0.037, 4);
  for (let j = 0; j < 5; j++)
    g.path(
      (u) => [0.38 + 0.037 * cos(TAU * u), 0.384 + j * 0.013, 0.118 + 0.037 * sin(TAU * u)],
      52,
      ".",
      1.13,
      1.32,
    );
  g.slab(
    [
      [0.21, -0.135],
      [0.245, -0.177],
      [0.328, -0.095],
      [0.292, -0.059],
    ],
    0.081,
    0.132,
    1.5,
  );
  rail((u) => line([0.242, -0.143, 0.085], [0.235, -0.147, 0.018], u), 0.006, 2);
  rail(arc([0.246, -0.131, 0.1], [0.316, -0.183, 0.143], [0.317, -0.198, 0.171]), 0.005);
  for (let j = 0; j < 3; j++)
    g.edge(
      [0.237 + j * 0.016, -0.124 + j * 0.016, 0.133],
      [0.257 + j * 0.016, -0.147 + j * 0.016, 0.133],
      0.0035,
      "+",
      1.44,
      1.77,
    );
}

// The registry grows directly on the tree in the forest. The other five
// projects have a separate solid. Sampling seeds stay fixed across reordering.
export type SculptureSlug = Exclude<ProjectSlug, "agent-skills">;
const designs = {
  diffgazer: { draw: optics, seed: 8803 },
  specdivide: { draw: relay, seed: 9534 },
  "nuke-skills": { draw: rotor, seed: 10996 },
  brokebot: { draw: bot, seed: 11727 },
  scrubline: { draw: record, seed: 12458 },
} satisfies Record<SculptureSlug, { draw: (block: Print) => void; seed: number }>;

export function sculpt(slug: SculptureSlug, count: number) {
  const block = new Print();
  const { draw, seed } = designs[slug];
  draw(block);
  return block.ink(count, seed);
}
