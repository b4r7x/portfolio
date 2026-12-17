import { type Field, Kind, type V, random, ease, mix, between } from "../../geometry/field";

const { PI, abs, sin, cos, sqrt, hypot, min, max, floor, ceil } = Math;
const TAU = 2 * PI;
const eye = 2.35,
  focal = 625,
  cx = 774,
  horizon = 551,
  half = 6.05;
const spring = 5.56,
  crown = 14.32;
const rows = [5.7, 11.7, 17.7, 23.7, 29.7];
type Curve = (u: number) => V;
// The floor, ribs, arcades and choir all share this lens. Inverse depth
// travels linearly along the projected edges.
function view(x: number, y: number, d: number): V {
  const k = focal / d;
  return [cx + x * k, horizon + (eye - y) * k, 8 / d - 1];
}

function offset(p: V, x: number, y: number): V {
  return [p[0] + x, p[1] + y, p[2]];
}

// One side of a pointed arch from springer to keystone, in metres.
function rising(half: number, h: number, t: number) {
  const r = (half * half + h * h) / (2 * half);
  const angle = t * Math.atan2(h, r - half);
  return [r * (1 - cos(angle)), r * sin(angle)];
}

export function nave(field: Field) {
  const rnd = random(120818),
    grain = random(141414);
  const depth = new Float32Array(720 * 450).fill(-2);
  let paving = false;
  let lampGlass = false;
  let pewDepth = 0;
  // Project the late light from a high south lancet onto the oak and
  // stone. The three narrow mullions interrupt the same shaft of light.
  function sun(x: number, y: number, z: number) {
    const d = 8 / (z + 1),
      X = ((x - cx) * d) / focal,
      Y = eye + ((horizon - y) * d) / focal;
    const u = d + 0.42 * (X + half) - 8.91;
    const h = Y + 0.86 * (X + half);
    const aperture = ease(4.4, 5.9, h) * ease(9.14, 8.35, h + 0.64 * abs(u)) * ease(1.69, 1.22, abs(u));
    const tracery = 0.51 + 0.49 * ease(0.24, 0.79, abs(sin((u * PI) / 0.88)));
    return 1 - 0.365 * aperture * tracery;
  }

  function mark(x: number, y: number, z: number, ink: number, size: number, g?: string, kind = Kind.Film) {
    if (x < 0 || x >= 1440 || y < 0 || y >= 900 || ink <= 0.01) return;
    if (z < depth[(x >> 1) + (y >> 1) * 720] - 0.015) return;
    if (!lampGlass) {
      const dx = abs(x - cx) - 601,
        dy = y - 408;
      if (abs(dx) < 46 && abs(dy) < 65)
        ink *= 0.12 + 0.88 * ease(0.24, 1, (dx * dx) / 1664 + (dy * dy) / 3527);
    }
    if (paving) {
      const d = 8 / (z + 1),
        u = ((x - cx) * d) / focal;
      if (u * u + (d - 5.78) ** 2 < 1.32 ** 2) return;
    }
    // The stone and glazing continue towards the camera beyond the choir.
    if (grain() > 0.938) return;
    const light = (y > 555 ? sun(x, y, z) : 1) * (1 - 0.32 * pewDepth);
    field.mark(kind, x, y, max(-0.97, min(0.98, z)), min(1, ink * light), size, g);
  }
  // Rasterize the large opaque portions of each foreground object into
  // a half-resolution depth buffer before drawing the next one.
  function cover(a: V, b: V, c: V) {
    const l = max(0, floor(min(a[0], b[0], c[0]) / 2)),
      r = min(719, ceil(max(a[0], b[0], c[0]) / 2));
    const t = max(0, floor(min(a[1], b[1], c[1]) / 2)),
      v = min(449, ceil(max(a[1], b[1], c[1]) / 2));
    const ax = b[0] - a[0],
      ay = b[1] - a[1],
      bx = c[0] - a[0],
      by = c[1] - a[1];
    const det = ax * by - ay * bx;
    if (abs(det) < 0.01) return;
    for (let y = t; y <= v; y++)
      for (let x = l; x <= r; x++) {
        const dx = x * 2 + 1 - a[0],
          dy = y * 2 + 1 - a[1];
        const u = (dx * by - dy * bx) / det,
          w = (ax * dy - ay * dx) / det;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const k = x + 720 * y;
        depth[k] = max(depth[k], a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2]));
      }
  }

  function block(a: V, b: V, c: V, d: V) {
    cover(a, b, c);
    cover(a, c, d);
  }

  function pen(a: V, b: V, ink: number, w = 1, size = 0.84, spacing = 2.15, g?: string, kind = Kind.Film) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const length = hypot(dx, dy);
    if (length < 0.1) return;
    if (max(a[0], b[0]) < 0 || min(a[0], b[0]) > 1440 || max(a[1], b[1]) < 0 || min(a[1], b[1]) > 900) return;
    const count = floor((length / spacing) * max(1, w * 0.52) + rnd());
    for (let j = 0; j < count; j++) {
      const u = (j + 0.21 + 0.58 * rnd()) / count;
      const q = (w * (rnd() - 0.5)) / length;
      mark(
        a[0] + u * dx - q * dy,
        a[1] + u * dy + q * dx,
        mix(a[2], b[2], u),
        ink * (0.73 + 0.43 * rnd()),
        size * (0.84 + 0.3 * rnd()),
        g,
        kind,
      );
    }
  }

  function curve(
    route: Curve,
    n: number,
    i: number,
    w = 1,
    size = 0.84,
    s = 2.15,
    g?: string,
    k = Kind.Film,
  ) {
    let a = route(0);
    for (let j = 1; j <= n; j++) {
      const b = route(j / n);
      pen(a, b, i, w, size, s, g, k);
      a = b;
    }
  }

  function wash(a: V, b: V, c: V, i: number, density: number, size = 0.83) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      ex = c[0] - a[0],
      ey = c[1] - a[1];
    const count = abs(dx * ey - dy * ex) * 0.5 * density;
    for (let j = 0; j < count; j++) {
      const r = sqrt(rnd()),
        u = r * rnd(),
        v = r - u;
      mark(
        a[0] + u * dx + v * ex,
        a[1] + u * dy + v * ey,
        a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]),
        i * (0.48 + 0.65 * rnd()),
        size * (0.73 + 0.41 * rnd()),
      );
    }
  }

  function fill(a: V, b: V, c: V, d: V, i: number, density = 0.09, size = 0.83) {
    wash(a, b, c, i, density, size);
    wash(a, c, d, i, density, size);
  }

  function oval(p: V, rx: number, ry: number, i: number, w = 1.3, size = 0.83, k = Kind.Film) {
    curve(
      (t) => offset(p, rx * cos(t * TAU), ry * sin(t * TAU)),
      max(12, ceil(rx * 1.1)),
      i,
      w,
      size,
      1.77,
      undefined,
      k,
    );
  }

  function star(p: V, r: number, ink: number, n = 8) {
    for (let j = 0; j < n; j++) {
      const a = (j * TAU) / n;
      pen(p, offset(p, cos(a) * r, sin(a) * r), ink, 1, 0.77, 1.53);
    }
  }

  function lancet(x: number, y: number, d: number, r: number, h: number, i: number) {
    const base: V = [x, y, d],
      stem = h - r * 1.48;
    for (const side of [-1, 1]) {
      const foot = offset(base, side * r, 0);
      pen(foot, offset(foot, 0, -stem), i, 1.8, 0.87, 1.89);
      curve(
        (t) => {
          const [u, v] = rising(r, r * 1.48, t);
          return offset(base, side * (r - u), -stem - v);
        },
        12,
        i,
        1.5,
        0.87,
        1.8,
      );
    }
  }

  function rose(x: number, y: number, r: number, z: number) {
    const p: V = [x, y, z];
    const ring = (radius: number, i: number, w: number) =>
      oval(p, radius * r, radius * r, i, w, 0.84, Kind.Meadow);
    ring(1.13, 0.66, 1.9);
    ring(1.05, 0.92, 3.8);
    ring(0.96, 0.96, 1.2);
    ring(0.774, 0.72, 1.25);
    ring(0.26, 0.95, 2.1);
    ring(0.17, 0.69, 1);
    // Radiating stone mullions. Each petal divides into a trefoil at the rim.
    for (let n = 0; n < 12; n++) {
      const a = (n * TAU) / 12;
      const ray = (u: number, v: number) =>
        offset(p, r * (cos(a) * u - sin(a) * v), r * (sin(a) * u + cos(a) * v));
      pen(ray(0.27, 0), ray(0.75, 0), 0.87, 1.62, 0.73, 1.83, undefined, Kind.Meadow);
      for (const s of [-1, 1]) {
        curve(
          (t) => ray(0.34 + 0.41 * t, s * (0.034 + 0.092 * sin(t * PI))),
          12,
          0.55,
          0.88,
          0.68,
          2.42,
          undefined,
          Kind.Meadow,
        );
        oval(ray(0.816, s * 0.089), r * 0.072, r * 0.072, 0.66, 0.82, 0.69, Kind.Meadow);
      }
      oval(ray(0.91, 0), r * 0.06, r * 0.06, 0.84, 1.2, 0.72, Kind.Meadow);
      pen(ray(1, 0), ray(1.12, 0), 0.78, 1.2, 0.71, 2, undefined, Kind.Meadow);
      if (n % 2 === 0) pen(ray(0.055, 0), ray(0.18, 0), 0.81, 1, 0.76, 1.6, undefined, Kind.Meadow);
    }
  }

  function choir() {
    const z = 8 / 30.4 - 1;
    rose(cx, 364, 55.6, z + 0.007);
    for (const s of [-1, 1]) {
      // Paired upper lights, a narrow gallery and the fluted jamb of the apse.
      for (let j = 0; j < 3; j++) {
        const x = cx + s * (58 + j * 20);
        lancet(x, 468, z, 9, 92 - j * 5, 0.78);
        lancet(x, 468, z, 6, 89 - j * 5, 0.66);
        pen([x, 388 + j * 5, z], [x, 464, z], 0.41, 1.2, 0.74, 2);
      }
      for (const x of [49, 53, 55, 105, 109, 117]) {
        pen([cx + s * x, 354 + x * 0.44, z], [cx + s * x, 570, z], 0.69, 1.7);
      }
      for (const r of [47, 51, 55, 68, 85, 110]) {
        curve(
          (t) => {
            const [u, v] = rising(r, r * 0.87, t);
            return [cx + s * (r - u), 369 + r * 0.17 - v, z];
          },
          21,
          0.74,
          r === 51 ? 3 : 1.2,
        );
      }
      for (const y of [469, 471, 475, 540, 545, 550]) {
        pen([cx + 47 * s, y, z], [cx + 122 * s, y, z], 0.68, 1.64);
      }
      for (let j = 0; j < 4; j++) {
        const x = cx + (56 + 16 * j) * s;
        lancet(x, 538, z, 7, 56, 0.82);
        pen([x, 505, z], [x, 536, z], 0.63, 9, 0.83, 2.1);
      }
    }
    for (const x of [-36, -18, 0, 18, 36]) {
      lancet(cx + x, 460, z, 8, 35, 0.58);
      pen([cx + x, 454, z], [cx + x, 438, z], 0.36, 1.3, 0.77, 2.33);
    }
    // Light pours onto the chancel. A few grains survive in the light cones.
    for (let n = 0; n < 1372; n++) {
      const u = rnd(),
        x = rnd();
      const a = (x - 0.5) * 95;
      mark(
        cx + a * (1 + u * 1.81) + u * 82,
        418 + u * 205,
        z + 0.16 * u,
        0.12 + 0.17 * abs(sin(a * 0.3)),
        0.57,
      );
    }
  }

  function altar() {
    const z = 8 / 20.1 - 1;
    const p = (x: number, y: number): V => [cx + x, y, z];
    // The cross stays inside the opening between the two pages.
    for (const [x0, y0, x1, y1, w] of [
      [0, 473, 0, 571, 7.3],
      [-26, 502, 26, 502, 6.7],
    ]) {
      const a = p(x0, y0),
        b = p(x1, y1);
      pen(a, b, 0.99, w, 1.07, 1.08);
      pen(a, b, 0.93, w * 0.97, 0.91, 1.48, "#");
      for (const v of [-1, 1]) {
        const dx = y0 === y1 ? 0 : w * 0.48 * v,
          dy = y0 === y1 ? w * 0.48 * v : 0;
        pen(offset(a, dx, dy), offset(b, dx, dy), 0.98, 1.65, 0.86, 1.44);
      }
    }
    for (const [x, y] of [
      [-26, 502],
      [26, 502],
      [0, 473],
    ])
      star(p(x, y), 4.6, 0.88, 6);
    for (const side of [-1, 1]) {
      pen(p(6 * side, 562), p(16 * side, 570), 0.95, 2.8);
      for (let j = 0; j < 3; j++) {
        const x = side * (29 + j * 14);
        const height = 26 + j * 6;
        pen(p(x, 570), p(x, 570 - height), 0.95, 2.46, 0.86, 1.45);
        pen(p(x - 4, 569), p(x + 4, 569), 0.94, 2.31);
        oval(p(x, 570 - height), 2, 1.7, 0.87);
        pen(p(x, 568 - height), p(x, 560 - height), 0.59, 1.6, 0.85);
        star(p(x, 558 - height), 2.6, 0.68, 5);
      }
    }
    const a = p(-74, 571),
      b = p(74, 571),
      c = p(74, 603),
      d = p(-74, 603);
    fill(a, b, c, d, 0.45, 0.16);
    block(a, b, c, d);
    for (const y of [570, 573, 576, 599, 602])
      pen(p(-79, y), p(79, y), 0.95, y === 573 ? 4 : 1.7, 0.93, 1.55);
    for (let j = -4; j <= 4; j++) {
      const x = j * 15.6;
      lancet(cx + x, 598, z, 7, 19, 0.93);
      pen(p(x, 595), p(x, 587), 0.94, 6, 0.83, 1.38);
    }
  }

  function stair() {
    for (let i = 5; i >= 0; i--) {
      const d = 19.1 - i * 0.46,
        h = 0.78 - 0.13 * i,
        w = 3.63 + i * 0.138;
      const a = view(-w, h, d),
        b = view(w, h, d);
      const c = view(w, h - 0.13, d),
        q = view(-w, h - 0.13, d);
      fill(a, b, c, q, 0.46, 0.085);
      pen(q, c, 0.94, 1.9, 0.85, 1.82);
      pen(a, b, 0.72, 1.33, 0.81, 2.21);
      pen(a, q, 0.93, 2.3);
      pen(b, c, 0.93, 2.3);
      block(a, b, c, q);
      for (let j = 0; j < 12; j++) {
        const u = rnd(),
          x = between(a, b, u);
        pen(x, offset(x, (rnd() - 0.5) * 8, 4), 0.39, 1);
      }
    }
  }

  function pews() {
    for (let j = 0; j < 12; j++) {
      const d = 4.32 + j * 1.03;
      pewDepth = j / 11;
      for (const s of [-1, 1]) {
        const end = (x: number, y: number, dz = 0) => view(s * x, y, d + dz);
        const a = end(2.06, 1.06),
          b = end(5.41, 1.06),
          c = end(5.41, 0.08),
          q = end(2.06, 0.08);
        const density = (0.121 + 0.028 * rnd()) * max(0.48, min(1, d / 7));
        const rail = (y: number, i: number, w: number) => {
          pen(end(2.06, y), end(5.41, y), i, w, 0.84, 2.2);
        };
        // Recessed oak panelling. The last light grazes the top rail.
        fill(a, b, c, q, 0.71, density);
        if (j === 0) {
          // The cast shadow below a pew and the underside of its rail.
          fill(end(2.06, 0), end(5.41, 0), end(5.41, 0, -0.17), end(2.06, 0, -0.17), 0.66, 0.14);
          fill(end(2.06, 0.9), end(5.41, 0.9), end(5.41, 1), end(2.06, 1), 0.85, 0.17);
          pen(end(2.06, 0.008), end(5.41, 0.008), 0.93, 2.07);
        }
        for (const y of [1.09, 1, 0.95, 0.37, 0.31, 0.16]) rail(y, 0.96, y === 1 ? 4 : 1.55);
        const n = 6;
        for (let l = 0; l <= n; l++) {
          const x = 2.14 + l * (3.13 / n);
          pen(end(x, 0.33), end(x, 1), 0.93, 2.6, 0.89);
          pen(end(x + 0.039, 0.33), end(x + 0.039, 1), 0.66, 0.96, 0.8);
          if (l === n) continue;
          const x1 = x + 0.05,
            x2 = x + 0.49;
          for (const y of [0.44, 0.89]) pen(end(x1, y), end(x2, y), 0.6, 1.26);
          if (j < 5) {
            const r = ((x2 - x1) * focal) / (d * 2),
              o = end((x1 + x2) / 2, 0.674);
            oval(o, r * 0.69, r * 0.68, 0.55, 1.29, 0.87);
            if (!j) {
              const thistle = (s: number, t: number) =>
                offset(o, s * (0.8 - 0.6 * t) * r, -r * (0.73 + 0.086 * sin(PI * t)));
              for (const s of [-1, 1]) {
                const foot = offset(o, s * r * 0.79, r * 0.76);
                const top = thistle(s, 0);
                pen(foot, top, 0.64, 1.49);
                curve((t) => thistle(s, t), 12, 0.67, 1.39);
                pen(top, offset(top, -s * r * 0.208, r * 0.22), 0.6, 1.62);
                pen(foot, offset(foot, -s * r * 0.29, -r * 0.22), 0.6, 1.62);
              }
              if (l % 2 === 0) star(o, r * 0.215, 0.91, 4);
              else oval(o, r * 0.126, r * 0.127, 0.86, 1.23);
            }
            for (let k = 0; k < 4; k++) {
              const u = PI * 0.5 * k;
              oval(offset(o, cos(u) * r * 0.36, sin(u) * r * 0.36), r * 0.28, r * 0.28, 0.68, 1.15, 0.78);
            }
          }
        }
        for (const x of [2.03, 5.46]) pen(end(x, 0.025), end(x, 1.14), 0.88, max(2.3, 25 / d), 1.01, 1.76);
        const near = end(2.03, 0.026),
          cap = end(2.03, 1.1);
        const rear = end(2.03, 0.026, 0.64),
          rest = end(2.03, 0.68, 0.64);
        fill(near, cap, rest, rear, 0.74, 0.12);
        pen(cap, rest, 0.99, 3);
        pen(rest, rear, 0.62, 3);
        pen(rear, near, 0.88, 2.5);
        for (const y of [1.12, 1.18, 1.23]) {
          const r = 0.11 - (y - 1.11) * 0.4;
          pen(end(2.03 - r, y), end(2.03 + r, y), 0.84, 3.8, 0.87, 1.54);
        }
        const ball = end(2.03, 1.269);
        oval(ball, 42 / d, 47 / d, 0.92, 3.1);
        star(ball, 39 / d, 0.72, 6);
        block(a, b, c, q);
        block(near, cap, rest, rear);
      }
    }
    pewDepth = 0;
  }

  function pavement() {
    // The stone bands run through the crossing under the pews.
    const edge = (x: number, d: number) => view(x, 0, d);
    paving = true;
    for (let k = -12; k <= 12; k++) {
      const x = k * 0.86;
      pen(edge(x, 4.14), edge(x, 29), 0.72, 1.8, 0.85, 1.97);
      pen(edge(x + 0.043, 4.14), edge(x + 0.043, 29), 0.37, 1.3, 0.77, 2.16);
    }
    for (let i = 0; i < 18; i++) {
      const z = 4.18 + i * 0.9,
        end = z + 0.9;
      pen(edge(-7, z), edge(7, z), 0.7, 1.35, 0.8, 2.31);
      for (let j = -8; j < 8; j++) {
        if ((i + j) % 2) continue;
        const l = j * 0.86,
          r = l + 0.86;
        const a = edge(l, z),
          b = edge(r, z),
          c = edge(r, end),
          d = edge(l, end);
        fill(a, b, c, d, 0.42, 0.041, 0.86);
      }
    }
    for (const s of [-1, 1]) {
      const x = 1.675 * s;
      pen(edge(x, 4.1), edge(x, 19.5), 0.82, 3.6, 0.85, 1.7);
      pen(edge(x * 0.91, 4.1), edge(x * 0.91, 19.5), 0.75, 2, 0.8, 1.76);
      for (let z = 4.3; z < 17; z += 0.4) {
        pen(edge(x * 0.91, z), edge(x, z + 0.2), 0.73, 2.17);
        pen(edge(x, z + 0.2), edge(x * 0.91, z + 0.4), 0.73, 2.17);
      }
    }
    paving = false;
    // A foreshortened wheel set into the marble.
    const marble = (r: number, a: number) => edge(r * cos(a), 5.78 + r * sin(a));
    for (const r of [0.16, 0.24, 0.84, 1.12, 1.21, 1.31]) {
      curve((t) => marble(r, t * TAU), 54, 0.88, r === 1.21 ? 4 : 1.53, 0.81, 1.8);
    }
    for (let n = 0; n < 16; n++) {
      const a = (n * TAU) / 16;
      const h = marble(1.13, a);
      for (const s of [-1, 1]) {
        const b = marble(0.43, a + (s * PI) / 16);
        pen(h, b, 0.87, 1.7);
        pen(b, marble(0.24, a), 0.68, 1.7);
        if (s < 0) wash(h, b, marble(0.24, a), 0.72, 0.1);
        pen(marble(1.2, a), marble(1.31, a + (s * PI) / 16), 0.78, 1.45);
      }
    }
  }

  function pier(side: number, d: number) {
    const x = side * half,
      face = Math.atan2(x, d),
      zoom = focal / d;
    const point = (a: number, y: number, r: number) => view(x + r * sin(a - face), y, d - r * cos(a - face));
    const ledge = (y: number, r: number, tone: number, w: number) => {
      let a = point(-PI / 2, y, r);
      for (let j = 1; j <= 6; j++) {
        const b = point(((j - 3) * PI) / 6, y, r);
        pen(a, b, tone, w, 0.87, 2.1);
        a = b;
      }
    };
    const contour: [number, number, number][] = [
      [0, 0.83, 0.88],
      [0.056, 0.83, 0.95],
      [0.108, 0.76, 0.35],
      [0.34, 0.76, 0.78],
      [0.415, 0.65, 0.79],
      [0.492, 0.684, 0.95],
      [0.545, 0.548, 0.91],
      [4.88, 0.55, 0.72],
      [4.94, 0.634, 0.88],
      [5.01, 0.57, 0.97],
      [5.31, 0.74, 0.48],
      [5.39, 0.8, 0.93],
      [5.46, 0.86, 0.54],
      [5.57, 0.86, 0.94],
      [5.61, 0.71, 0.83],
    ];
    const masks: [V, V, V, V][] = [];
    for (let i = 1; i < contour.length; i++) {
      const [y0, r0, t0] = contour[i - 1],
        [y1, r1, t1] = contour[i];
      for (let j = -3; j < 3; j++) {
        const u = (j * PI) / 6,
          v = ((j + 1) * PI) / 6;
        const a = point(u, y0, r0),
          b = point(v, y0, r0),
          c = point(v, y1, r1),
          q = point(u, y1, r1);
        const outer = 0.5 + (0.5 * side * (j + 0.5)) / 3;
        const shade = 0.27 + 0.71 * outer;
        fill(a, b, c, q, shade * (i === 7 ? 0.91 : 1), i === 7 ? 0.05 + 0.151 * outer : 0.156);
        masks.push([a, b, c, q]);
        if (i !== 7) pen(a, q, t0 * 0.86, 1.3, 0.77);
      }
      ledge(y1, r1, t1, i === 2 || i === 8 ? 3.5 : 1.55);
    }
    // A bundle of attached colonettes. Light catches one arris of each
    // shaft, leaving a hard narrow cut and a broad shadow on the other.
    for (let i = -6; i <= 6; i++) {
      const a = (i * PI) / 13.4;
      const shadow = point(a, 0.57, 0.562);
      const stop = point(a, 4.87, 0.562);
      pen(shadow, stop, 0.74 + 0.21 * cos(i * 2.9), max(1.45, zoom * (i % 2 ? 0.061 : 0.027)), 0.84, 2.1);
      if (i % 2 !== 0) {
        pen(point(a + 0.081, 0.57, 0.55), point(a + 0.081, 4.87, 0.55), 0.87, 1.29, 0.82, 2.1);
      }
      if (i % 2 === 0) {
        const crown = point(a, 5.055, 0.66);
        for (const s of [-1, 1]) {
          curve(
            (t) => point(a + s * (0.125 * sin(t * PI) + 0.086 * t), 5.03 + 0.266 * t, 0.656 + t * 0.179),
            9,
            0.89,
            1.85,
            0.85,
            1.83,
          );
          const bud = point(a + s * 0.142, 5.25, 0.78);
          pen(crown, bud, 0.6, 1.3);
          oval(bud, zoom * 0.035, zoom * 0.06, 0.84, 1.75);
        }
      }
    }
    for (let j = 0; j < 7; j++) {
      ledge(0.96 + j * 0.603, 0.553, 0.51, 1.55);
    }
    // Crocket leaves curl back on the abacus, above the bundled shafts.
    if (d === rows[0]) {
      for (let j = -5; j <= 5; j++) {
        const a = (j * PI) / 11;
        const bottom = point(a, 5.057, 0.72);
        for (const s of [-1, 1]) {
          const leaf = (t: number) => {
            const q = a + s * (0.162 * sin(PI * t * 0.57) + 0.036 * sin(t * 16.8));
            return point(q, 5.04 + 0.28 * t, 0.73 + 0.126 * sin(t * 2.13));
          };
          curve(leaf, 16, 0.91, 1.87, 0.91, 1.9);
          curve((t) => point(a + s * 0.062 * sin(t * PI), 5.04 + 0.26 * t, 0.74 + 0.13 * t), 12, 0.87, 1.7);
          for (const t of [0.4, 0.56, 0.73, 0.92]) {
            pen(leaf(t), between(bottom, leaf(1), t * 0.7), 0.68, 1.56);
          }
        }
      }
      for (let i = 0; i < 32; i++) {
        const angle = (i / 31 - 0.5) * PI;
        const p = point(angle, 5.504, 0.885);
        pen(p, point(angle, 5.551, 0.895), 0.94, 1.67, 0.88, 1.8);
      }
    }
    for (const [a, b, c, d] of masks) block(a, b, c, d);
  }

  function rib(path: Curve, scale: number, i: number) {
    const n = 36,
      thick = max(1.4, scale);
    let a = path(0);
    for (let j = 1; j <= n; j++) {
      const b = path(j / n),
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = hypot(dx, dy);
      const nx = (-dy / l) * thick,
        ny = (dx / l) * thick;
      pen(a, b, 0.96 * i, 2.17 * thick, 0.89, 2.1);
      for (const dir of [-1, 1]) {
        const v = dir * 1.76;
        pen(offset(a, v * nx, v * ny), offset(b, v * nx, v * ny), i, 0.99, 0.84, 1.9);
      }
      if (!(j % 2)) pen(offset(a, -2 * nx, -2 * ny), offset(a, 2 * nx, 2 * ny), 0.71 * i, 1.12, 0.71);
      a = b;
    }
  }

  function vault() {
    for (let j = 0; j < rows.length; j++) {
      const d = rows[j],
        end = rows[j + 1];
      const K = focal / d;
      const boss = view(0, crown, d);
      for (const s of [-1, 1]) {
        const transverse = (u: number) => {
          const [k, h] = rising(half, crown - spring, u);
          return view(s * (half - k), spring + h, d);
        };
        rib(transverse, K * 0.061, 0.94);
        if (!end) continue;
        const mid = (end + d) / 2;
        for (const h of [d, end]) {
          const diagonal = (u: number) => {
            const [k] = rising(half, crown - spring, u);
            const a = k / half;
            return view(s * (half - k), spring + (crown - spring) * sqrt(a * (2 - a)), mix(h, mid, a));
          };
          const wall = (u: number) => {
            const base = (end - d) * 0.5;
            const [k, y] = rising(base, 4.0, u);
            return view(s * half, spring + y, mix(h, mid, k / base));
          };
          rib(diagonal, K * 0.035, 0.79);
          rib(wall, K * 0.044, 0.86);
          const bay = (u: number) => {
            const [k, y] = rising(half, crown - spring, u);
            return view(s * (half - k), spring + y, h);
          };
          // Tiercerons split the broad web into a pair of fluted leaves.
          if (j < 3) {
            const leaf = (t: number) => between(diagonal(t), wall(t), 0.45);
            const spandrel = (t: number) => between(diagonal(t), bay(t), 0.52);
            rib(leaf, K * 0.024, 0.57);
            if (j < 2) rib(spandrel, K * 0.019, 0.56);
            for (const u of [0.55, 0.69, 0.83]) {
              const a = diagonal(u),
                b = leaf(u),
                c = leaf(u - 0.12);
              pen(a, c, 0.63, 1.3, 0.74);
              pen(a, b, 0.58, 1.43, 0.78);
              const boss = leaf(u);
              oval(boss, K * 0.048, K * 0.05, 0.8, 1, 0.75);
            }
          }
          for (let l = 0; l < 15; l++) {
            const t = l / 15,
              v = (l + 1) / 15;
            const a = diagonal(t),
              b = diagonal(v);
            fill(a, b, wall(v), wall(t), 0.51, 0.045);
            fill(a, b, bay(v), bay(t), 0.39, 0.037);
            pen(b, bay(v), 0.32, 1.2, 0.72, 2.62);
            pen(b, wall(v), 0.34, 1.1, 0.72, 2.62);
          }
        }
        pen(view(half * s, spring + 4.0, mid), view(0, crown, mid), 0.65, 2.1);
      }
      if (end) {
        pen(boss, view(0, crown, end), 0.89, 2.2);
        const key = view(0, crown, (d + end) / 2);
        oval(key, K * 0.28, K * 0.165, 0.87, 2.1);
        star(key, K * 0.19, 0.87, 12);
      }
    }
  }

  function aisles() {
    // The lancets are in a second wall behind the arcade. Their tracery
    // shortens with distance and the rose lights are seen obliquely.
    for (const s of [-1, 1]) {
      for (let j = 0; j < rows.length - 1; j++) {
        const d = rows[j] + 3;
        const world = (u: number, y: number) => view(s * 6.66, y, d + u);
        const tracery = (u: number, y: number, r: number, i: number, w = 1.5) => {
          curve((t) => world(u + r * cos(t * TAU), y + r * sin(t * TAU)), 24, i, w, 0.83, 2);
        };
        for (const x of [-1.665, -0.555, 0.555, 1.665]) {
          for (const r of [0.49, 0.404]) {
            for (const sign of [-1, 1]) {
              const col = x + sign * r;
              pen(world(col, 1.23), world(col, 6.58), 0.68, 1.47, 0.85, 2);
              curve(
                (t) => {
                  const [u, h] = rising(r, (0.91 * r) / 0.49, t);
                  return world(x + sign * (r - u), 6.58 + h);
                },
                12,
                0.84,
                2.1,
                0.78,
                1.95,
              );
              const rail = x + 0.216 * sign;
              pen(world(rail, 1.22), world(rail, 6.34), 0.36, 1.26, 0.78, 2.65);
            }
          }
          tracery(x, 6.62, 0.196, 0.83);
          for (const y of [2.4, 3.8, 5.2, 6.35]) pen(world(x - 0.48, y), world(x + 0.48, y), 0.6, 1.18);
          for (const y of [1.71, 3.1, 4.5, 5.85]) {
            for (const sign of [-1, 1]) {
              pen(world(x, y - 0.62), world(x + sign * 0.402, y), 0.42, 1.1, 0.73, 2.3);
              pen(world(x + sign * 0.402, y), world(x, y + 0.62), 0.42, 1.1, 0.73, 2.3);
            }
          }
        }
        for (const y of [1.22, 1.13, 1.06, 7.53, 7.64]) {
          pen(world(-2.2, y), world(2.2, y), 0.75, 1.8);
        }
        for (const r of [0.76, 0.703, 0.581, 0.22]) tracery(0, 8.4, r, 0.88, 2.1);
        for (let l = 0; l < 8; l++) {
          const a = l * PI * 0.25,
            v = 0.4 * cos(a),
            h = 0.4 * sin(a);
          tracery(v, 8.4 + h, 0.162, 0.72);
          pen(world(v * 1.41, 8.4 + h * 1.41), world(v * 1.88, 8.4 + h * 1.88), 0.69, 1.4);
        }
        for (const a of [-1, 1]) {
          for (const r of [0.27, 0.38]) tracery(a * 1.17, 8.05, r, 0.75, 1.71);
          for (const t of [-1, 1]) {
            const u = a * 0.99 + t * 0.11;
            pen(world(u, 7.56), world(u * 1.72, 7.84), 0.59, 1.35);
          }
        }
      }
    }
  }

  function lamps() {
    lampGlass = true;
    for (const side of [-1, 1]) {
      const z = 8 / 4.91 - 1;
      const p = (u: number, v: number): V => [cx + side * (601 + u), 408 + v, z];
      const rail = (u: number, v: number, x: number, y: number, i: number, w = 1.55) => {
        pen(p(u, v), p(x, y), i, w, 0.81, 1.85);
      };
      // A wrought bracket, a chain and an open, faceted oil lamp.
      for (const d of [0, 4]) {
        rail(38, -110 + d, 0, -110 + d, 0.81, 2.3);
        curve((t) => p(37 + d - 32 * sin(t * PI * 0.5), -85 - 23 * cos(t * PI * 0.5)), 14, 0.82, 1.67);
      }
      oval(p(36, -109), 5.1, 7.2, 0.88, 1.2);
      rail(37, -113, 37, -77, 0.85, 2.75);
      for (let j = 0; j < 2; j++) {
        curve(
          (t) => {
            const a = PI * (t * 2.35 - 0.89),
              r = 8.3 - 5.8 * t;
            return p(30 + cos(a) * r, -94 + sin(a) * r + j * 2);
          },
          18,
          0.93,
          1.52,
        );
      }
      rail(0, -110, 0, -48, 0.81);
      for (let y = -99; y < -54; y += 9) oval(p(0, y), 1.6, 2.51, 0.83, 1.37);
      oval(p(0, -53), 3.7, 3.42, 0.89, 2.1);
      for (const s of [-1, 1]) {
        rail(0, -48, s * 18, -23, 0.96, 2);
        rail(s * 18, -23, s * 11, 14, 0.91, 2.1);
        rail(s * 12, 13, 0, 29, 0.92, 2.21);
        rail(s * 7, -20, s * 5, 10, 0.78, 1.14);
        rail(s * 14, -18, 0, -39, 0.54, 1.34);
        for (let i = 0; i < 5; i++) {
          rail(s * (3 + 3 * i), -43 + 4 * i, s * (2 + 3 * i), -31 + 1.6 * i, 0.66);
        }
      }
      for (const [y, r] of [
        [-25, 17],
        [-21, 20],
        [-17, 18],
        [13, 13],
        [15, 11],
        [22, 7],
        [27, 3],
      ]) {
        oval(p(0, y), r, r * 0.19, 0.96, 1.98);
      }
      star(p(0, 29), 4.3, 0.96, 6);
      for (const s of [-1, 1]) curve((t) => p(s * 2.8 * sin(t * PI), 4 - 12 * t), 6, 0.57, 1.25);
      rail(-3.2, 6, 3.2, 6, 0.86, 2.3);
    }
    lampGlass = false;
  }

  pews();
  for (const s of [-1, 1]) pier(s, rows[0]);
  stair();
  altar();
  for (let j = 1; j < rows.length; j++) for (const s of [-1, 1]) pier(s, rows[j]);
  vault();
  aisles();
  choir();
  pavement();
  lamps();
}
