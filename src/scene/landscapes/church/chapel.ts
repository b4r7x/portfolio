import type { V } from "../../geometry/field";

// An exterior study of Jaszczurówka. The axes of the two stair flights,
// the gallery and the sacristy matter as much as the front elevation.
// Work in thousandths of the height, then centre the assembled silhouette.
type Wall = (u: number, y: number, relief?: number) => V;
const { sin, cos, PI, hypot, max, abs } = Math;
const addScaled = (a: V, b: V, t = 1): V => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const delta = (a: V, b: V): V => addScaled(a, b, -1);
const between = (a: V, b: V, t: number): V => addScaled(a, delta(b, a), t);
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function unit(v: V): V {
  const d = hypot(...v);
  return [v[0] / d, v[1] / d, v[2] / d];
}

// Counter-clockwise on the face when viewed from outside. Positive relief
// is towards the viewer. The first face is the west door, looking east.
const front =
  (z: number, x = 0): Wall =>
  (u, y, r = 0) => [x + u, y, z + r];
const back =
  (z: number, x = 0): Wall =>
  (u, y, r = 0) => [x - u, y, z - r];
const south =
  (x: number, z = 0): Wall =>
  (u, y, r = 0) => [x + r, y, z - u];
const north =
  (x: number, z = 0): Wall =>
  (u, y, r = 0) => [x - r, y, z + u];

export function chapel(): Float32Array {
  const mesh: number[] = [];
  let seed = 1904;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const tri = (a: V, b: V, c: V, i: number) => {
    mesh.push(a[0], a[1], a[2], i, b[0], b[1], b[2], i, c[0], c[1], c[2], i);
  };
  const quad = (a: V, b: V, c: V, d: V, i: number) => {
    tri(a, b, c, i);
    tri(a, c, d, i);
  };
  const solid = (a: V, b: V, c: V, d: V, v: V, i: number) => {
    const A = addScaled(a, v),
      B = addScaled(b, v),
      C = addScaled(c, v),
      D = addScaled(d, v);
    quad(a, b, c, d, i);
    quad(D, C, B, A, i);
    quad(a, A, B, b, i);
    quad(b, B, C, c, i);
    quad(c, C, D, d, i);
    quad(d, D, A, a, i);
  };
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, i: number) => {
    solid([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, z0 - z1], i);
  };
  const deck = (l: number, y: number, b: number, r: number, f: number, i: number) => {
    quad([l, y, f], [r, y, f], [r, y, b], [l, y, b], i);
  };
  const timber = (a: V, b: V, w: number, i: number, h = w) => {
    const axis = unit(delta(b, a));
    const across = unit(cross(axis, abs(axis[2]) > 0.94 ? [1, 0, 0] : [0, 0, 1]));
    const depth = cross(across, axis);
    const p = addScaled(a, depth, h / 2),
      q = addScaled(b, depth, h / 2);
    solid(
      addScaled(p, across, -w / 2),
      addScaled(p, across, w / 2),
      addScaled(q, across, w / 2),
      addScaled(q, across, -w / 2),
      [-depth[0] * h, -depth[1] * h, -depth[2] * h],
      i,
    );
  };
  const pane = (p: Wall, l: number, y: number, r: number, t: number, z: number, i: number) => {
    quad(p(l, y, z), p(r, y, z), p(r, t, z), p(l, t, z), i);
  };
  const stroke = (p: Wall, x: number, y: number, u: number, v: number, w: number, z: number, i: number) => {
    const s = w / (2 * hypot(u - x, v - y)),
      a = (v - y) * s,
      b = (x - u) * s;
    quad(p(x - a, y - b, z), p(x + a, y + b, z), p(u + a, v + b, z), p(u - a, v - b, z), i);
  };
  const diamond = (p: Wall, x: number, y: number, w: number, h: number, z: number, i: number) => {
    quad(p(x - w, y, z), p(x, y - h, z), p(x + w, y, z), p(x, y + h, z), i);
  };
  const rim = (
    p: Wall,
    x: number,
    y: number,
    rx: number,
    ry: number,
    w: number,
    z: number,
    i: number,
    n = 10,
  ) => {
    const point = (a: number, d: number) => p(x + (rx + d) * cos(a), y + (ry + d) * sin(a), z);
    for (let j = 0; j < n; j++) {
      const a = (j * PI) / n,
        b = ((j + 1) * PI) / n;
      quad(point(a, 0), point(a, w), point(b, w), point(b, 0), i);
    }
  };
  const arch = (
    p: Wall,
    x: number,
    y: number,
    r: number,
    top: number,
    bow: number,
    z: number,
    i: number,
    n = 10,
  ) => {
    const t = top - bow;
    if (t - y > 1e-4) pane(p, x - r, y, x + r, t, z, i);
    const point = (a: number) => p(x + r * cos(a), t + bow * sin(a), z);
    for (let j = 0; j < n; j++) tri(p(x, t, z), point((j * PI) / n), point(((j + 1) * PI) / n), i);
  };
  // An actual void, open all the way through the curved timber braces.
  function spandrel(p: Wall, l: number, r: number, top: number, curve: number, d: number) {
    const x = (l + r) / 2,
      rad = (r - l) / 2,
      y = top - curve - 5;
    const n = 10;
    for (let j = 0; j < n; j++) {
      const a = (j * PI) / n,
        b = ((j + 1) * PI) / n;
      const x0 = x - rad * cos(a),
        x1 = x - rad * cos(b);
      const y0 = y + curve * sin(a),
        y1 = y + curve * sin(b);
      quad(p(x0, y0), p(x1, y1), p(x1, top), p(x0, top), 0.62);
      quad(p(x0, top, -d), p(x1, top, -d), p(x1, y1, -d), p(x0, y0, -d), 0.73);
      quad(p(x0, y0), p(x0, y0, -d), p(x1, y1, -d), p(x1, y1), 0.96);
    }
    rim(p, x, y, rad, curve, 4.2, 0.6, 0.09);
    rim(p, x, y, rad + 3.8, curve + 3.8, 1.7, 0.8, 0.93);
    for (const dir of [-1, 1]) {
      diamond(p, x + dir * (rad - 4), top - 5, 2.4, 3.5, 1.2, 0.09);
    }
    if (rad > 20) {
      for (let j = 1; j < 10; j++) {
        const a = (j * PI) / 10;
        diamond(p, x + (rad + 2) * cos(a), y + (curve + 2) * sin(a), 1.24, 1.64, 1.3, 0.87);
      }
    }
  }

  // Staggered courses of cut shingles make the broken slope
  // legible even when the nave is only a few dozen glyphs wide.
  type Eave = [x: number, z: number, y: number];
  const ring = (x: number, z: number, [w, d, y]: Eave): V[] => [
    [x - w, y, z + d],
    [x + w, y, z + d],
    [x + w, y, z - d],
    [x - w, y, z - d],
  ];
  function shingles(a: V, b: V, c: V, d: V, n: number, value: number, pitch = 16) {
    const point = (u: number, v: number) => between(between(a, c, v), between(b, d, v), u);
    for (let row = 0; row < n; row++) {
      const bottom = row / n,
        top = (row + 1) / n,
        lap = (row + 0.175) / n;
      const tone = value + rand() * 0.1;
      quad(point(0, bottom), point(1, bottom), point(1, lap), point(0, lap), 0.96);
      const count = 1 + Math.floor(hypot(...delta(point(0, top), point(1, top))) / (pitch * 3.65));
      let u = 0;
      for (let k = 0; k < count; k++) {
        const t = k === count - 1 ? 1 : (k + 0.9 + 0.2 * rand()) / count;
        quad(point(u, lap), point(t, lap), point(t, top), point(u, top), tone + rand() * 0.1 - 0.07);
        u = t;
      }
    }
  }

  function roof(x: number, z: number, levels: Eave[], pitch = 12, value = 0.64) {
    const floor = ring(x, z, levels[0]);
    quad(floor[3], floor[2], floor[1], floor[0], 0.95);
    for (let i = 1; i < levels.length; i++) {
      const lo = ring(x, z, levels[i - 1]),
        hi = ring(x, z, levels[i]);
      const [w, d, y] = levels[i - 1],
        [W, D, Y] = levels[i];
      for (let j = 0; j < 4; j++) {
        const run = j % 2 ? w - W : d - D;
        if (run === 0) continue;
        const adjacent = (j + 1) % 4;
        const length = hypot(run, Y - y);
        const n = max(1, Math.round(length / pitch));
        shingles(lo[j], lo[adjacent], hi[j], hi[adjacent], n, value, pitch);
        timber(lo[j], lo[adjacent], i === 1 ? 6.2 : 3.8, 0.89);
      }
    }
    const cap = ring(x, z, levels[levels.length - 1]);
    quad(cap[0], cap[1], cap[2], cap[3], 0.93);
  }

  function fan(p: Wall, x: number, y: number, w: number, h: number, rays: number, z = 0) {
    // Gable rays radiate from a low half-disc to the bargeboards.
    tri(p(x - w, y, z), p(x + w, y, z), p(x, y + h, z), 0.24);
    for (let n = 0; n < rays; n++) {
      const t = (PI * (n + 0.5)) / rays,
        dx = cos(t),
        dy = sin(t);
      const length = 1 / (abs(dx) / w + dy / h);
      const xx = x + length * dx,
        yy = y + length * dy;
      stroke(p, x, y, xx, yy, n % 2 ? 2.45 : 3.55, z + 1, n % 2 ? 0.58 : 0.93);
    }
    for (const sign of [-1, 1]) {
      for (let j = 1; j < 7; j++) {
        const v = j / 7;
        diamond(p, x + sign * w * (1 - v) * 0.87, y + h * v * 0.87, 1.9, 2.85, z + 1.6, 0.59);
      }
    }
    const disc = w * 0.2;
    arch(p, x, y, disc, y + disc, disc, z + 1.6, 0.89);
    rim(p, x, y, disc, disc, 2.1, z + 2, 0.06);
    for (const dir of [-1, 1]) {
      const a = p(x + w * dir, y, z + 1),
        t = p(x, y + h, z + 1);
      timber(a, t, 5, 0.79);
    }
    timber(p(x - w, y, z + 1), p(x + w, y, z + 1), 5, 0.69);
  }

  function framedWindow(p: Wall, x: number, y: number, w: number, h: number, z: number) {
    const r = w / 2,
      t = y + h - r;
    if (h > 62) {
      pane(p, x - r - 5, t, x + r + 5, y + h + 6, z - 0.25, 0.41);
      for (const sign of [-1, 1]) {
        const xx = x + sign * (r - 0.1);
        diamond(p, xx, y + h, 3.6, 4.5, z + 0.18, 0.08);
        diamond(p, xx, y + h, 1.7, 2.8, z + 0.4, 0.91);
        diamond(p, xx, y + h - 8, 1.85, 2.5, z + 0.4, 0.92);
      }
    }
    const inset = 3;
    arch(p, x, y - 2, r + 4, y + h + 4, r + 4, z, 0.09);
    arch(p, x, y, r, y + h, r, z + 0.7, 0.96);
    rim(p, x, t, r - 2, r - 2, 2, z + 1, 0.63);
    pane(p, x - 1.42, y, x + 1.42, t - 1, z + 1, 0.12);
    pane(p, x - r, y + h * 0.36, x + r, y + h * 0.36 + 2.25, z + 1, 0.13);
    for (const sign of [-1, 1]) {
      const u = x + sign * r * 0.48;
      rim(p, u, t - 1, r * 0.43, r * 0.63, 1.8, z + 1.1, 0.07, 6);
      diamond(p, u, y + h * 0.22, r * 0.21, h * 0.075, z + 1.1, 0.48);
      diamond(p, x + sign * (r - inset), t + 1, 1.5, 2.5, z + 1.1, 0.3);
    }
    diamond(p, x, t + r * 0.58, 3.8, 4.24, z + 1.34, 0.08);
    pane(p, x - r - 4, y - 4, x + r + 4, y - 1.6, z + 1.23, 0.7);
    if (h > 63) timber(p(x - r - 6, y - 5, 3), p(x + r + 6, y - 5, 3), 4.8, 0.58, 6);
  }

  function doorway(p: Wall, x: number, y: number, w: number, h: number, z: number) {
    const t = y + h - w * 0.37;
    arch(p, x, y, w / 2 + 6, y + h + 6, w * 0.37 + 6, z, 0.11);
    arch(p, x, y, w / 2 + 3, y + h + 3, w * 0.37 + 3, z + 0.8, 0.97);
    arch(p, x, y, w / 2, y + h, w * 0.37, z + 1.56, 0.57);
    for (let i = -3; i <= 3; i++) pane(p, x + (i * w) / 8 - 1, y, x + (i * w) / 8 + 1, t, z + 2, 0.87);
    for (const dir of [-1, 1]) {
      const u = x + dir * w * 0.24;
      diamond(p, u, y + h * 0.43, w * 0.2, h * 0.2, z + 2.1, 0.17);
      diamond(p, u, y + h * 0.43, w * 0.14, h * 0.14, z + 2.4, 0.62);
      pane(p, u - w * 0.19, y + 8, u + w * 0.19, y + 11, z + 2.6, 0.27);
    }
    rim(p, x, t, w / 2, w * 0.37, 2, z + 2, 0.89);
  }

  // Three adjoining plinths and a separate raised landing. The slant
  // stairs turn at right angles to the entrance, as on the hillside.
  function stone(x: number, z: number, w: number, d: number) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2;
    quad([l, 0, b], [r, 0, b], [r, 0, f], [l, 0, f], 0.8);
    const faces: [Wall, number][] = [
      [front(f, x), w],
      [back(b, x), w],
      [south(r, z), d],
      [north(l, z), d],
    ];
    for (const [p, length] of faces) {
      const half = length / 2;
      pane(p, -half, 0, half, 115, 0, 0.49);
      pane(p, -half - 5, 115, half + 5, 120, 5, 0.79);
      pane(p, -half - 3, 120, half + 3, 126, 3, 0.33);
      quad(p(-half, 115), p(-half - 5, 115, 5), p(half + 5, 115, 5), p(half, 115), 0.69);
      quad(p(-half - 5, 120, 5), p(half + 5, 120, 5), p(half + 3, 120, 3), p(-half - 3, 120, 3), 0.28);
      quad(p(-half - 3, 126, 3), p(half + 3, 126, 3), p(half, 126), p(-half, 126), 0.19);
      for (let j = 0; j < 5; j++) {
        const bottom = j * 23,
          top = bottom + 22;
        let u = -length / 2 + 1.5;
        while (u < length / 2 - 5) {
          const end = Math.min(u + 24 + 42 * rand(), length / 2 - 1.6);
          const bx = Math.min(3.2, (end - u) * 0.3);
          quad(
            p(u + bx, bottom + 1, 0.65),
            p(end, bottom + 1, 0.65),
            p(end - bx * rand(), top, 0.65),
            p(u, top - 2 * rand(), 0.65),
            0.11 + 0.18 * rand(),
          );
          u = end + 2;
        }
      }
    }
  }

  function cellar(p: Wall, x: number, r: number, h: number) {
    arch(p, x, 0, r + 6, h + 5, h + 5, 1.3, 0.04);
    arch(p, x, 0, r, h, h, 2, 0.97);
    rim(p, x, 0, r, h, 2.4, 2.6, 0.59);
    for (let i = -5; i <= 5; i++) {
      const dx = i * r * 0.173,
        dy = h * Math.sqrt(1 - (dx / r) ** 2);
      pane(p, x + dx - 1.8, 0, x + dx + 1.8, dy, 3, 0.18);
    }
  }

  stone(31, 2, 416, 336);
  stone(0, 214, 478, 88);
  stone(-105, 329, 246, 144);
  stone(0, -305, 254, 290);
  stone(199, -254, 158, 174);
  deck(-239, 126, 166, 239, 258, 0.52);
  deck(175, 126, -166, 239, 166, 0.55);
  deck(-228, 126, 258, 18, 401, 0.49);
  deck(-177, 126, -168, -175, 166, 0.54);
  deck(-127, 126, -450, 127, -442, 0.44);
  deck(-127, 126, -442, -123, -160, 0.42);
  deck(123, 126, -442, 127, -160, 0.49);
  deck(120, 126, -341, 278, -335, 0.48);
  deck(120, 126, -173, 278, -167, 0.43);
  deck(276, 126, -335, 278, -173, 0.36);
  cellar(front(401), -105, 80, 65);
  cellar(south(18), -329, 44, 55);
  for (const z of [-45, 99]) {
    cellar(south(239), -z, 54, 55);
    cellar(north(-177), z, 54, 55);
  }

  cellar(back(-450), 0, 59, 59);
  function railing(p: Wall, l: number, r: number, h: number, n: number) {
    for (let i = 0; i <= n; i++) {
      const u = l + ((r - l) * i) / n;
      timber(p(u, h), p(u, h + 54), 9, 0.62);
    }
    for (const y of [h + 19, h + 47]) timber(p(l, y), p(r, y), 8, 0.76);
  }

  railing(front(400), -225, 15, 126, 3);
  railing(north(-225), 257, 399, 126, 2);
  function stairs(p: Wall, landing: number, length: number, offset: number, w: number, n: number) {
    const h = 126 / n,
      step = length / n;
    for (let j = 0; j < n; j++) {
      const u = landing + j * step,
        y = 126 - j * h;
      timber(
        p(u + step / 2, y - h / 2, offset - w / 2),
        p(u + step / 2, y - h / 2, offset + w / 2),
        h,
        0.37,
        step + 0.2,
      );
      timber(
        p(u + step / 2, y - 2, offset - w / 2 - 2),
        p(u + step / 2, y - 2, offset + w / 2 + 2),
        4,
        0.87,
        step + 2,
      );
    }
    for (const side of [-1, 1]) {
      const z = offset + side * w * 0.5;
      const mark = (u: number, y: number) => p(landing + u * length, 126 * (1 - u) + y, z);
      timber(mark(0, -4), mark(0.91, -4), 12, 0.59);
      timber(mark(0, 48), mark(1, 48), 9, 0.73);
      for (const t of [0, 0.5, 1]) timber(mark(t, 0), mark(t, 52), 9, 0.78);
    }
  }
  // Support the outer stair along the rising stonework.
  const stairLanding = front(-90);
  tri(stairLanding(237, 0), stairLanding(343, 0), stairLanding(237, 118), 0.35);
  tri(stairLanding(237, 0, -58), stairLanding(237, 118, -58), stairLanding(343, 0, -58), 0.38);
  quad(
    stairLanding(237, 0),
    stairLanding(237, 0, -58),
    stairLanding(343, 0, -58),
    stairLanding(343, 0),
    0.78,
  );
  for (let j = 0; j < 4; j++) {
    const y = 23 * j + 1,
      edge = 340 - y * 0.9;
    const cut = 268 - 6 * (j % 2);
    if (edge > cut + 22) {
      pane(stairLanding, 241, y, cut - 2, y + 20, 0.8, 0.18);
      quad(
        stairLanding(cut, y, 0.8),
        stairLanding(edge, y, 0.8),
        stairLanding(edge - 18, y + 20, 0.8),
        stairLanding(cut + 2, y + 20, 0.8),
        0.22,
      );
    } else if (edge > 262) {
      quad(
        stairLanding(241, y, 0.8),
        stairLanding(edge, y, 0.8),
        stairLanding(edge - 18, y + 20, 0.8),
        stairLanding(241, y + 20, 0.8),
        0.2,
      );
    }
  }

  stairs(front(0), 16, 220, 330, 105, 11);
  stairs(front(0), 237, 108, -119, 58, 9);

  // Print only the exposed faces. A stack of solid logs would spend
  // most of the surface samples on horizontal cuts inside the wall.
  function logs(x: number, z: number, w: number, d: number, h: number, count: number) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2;
    const unit = (h - 125) / count;
    const sides: [Wall, number][] = [
      [front(f, x), w],
      [south(r, z), d],
      [back(b, x), w],
      [north(l, z), d],
    ];
    for (let j = 0; j < count; j++) {
      const y = 125 + j * unit,
        level = y + unit,
        base = 0.19 + 0.13 * rand();
      const shadow = 0.58 + (y - 125) * 0.00128 + rand() * 0.05;
      for (const [i, [p, length]] of sides.entries()) {
        const end = length / 2,
          reach = j % 2 === i % 2 ? 7 : 15;
        const shade = h > 430 && y < 310 && i < 2 ? shadow : j === count - 1 ? 0.52 : base;
        quad(p(-end, y), p(end, y), p(end, y + 1.45, -1.6), p(-end, y + 1.45, -1.6), 0.85);
        quad(p(-end, y + 1.45, -1.6), p(end, y + 1.45, -1.6), p(end, y + 3), p(-end, y + 3), 0.69);
        pane(p, -end, y + 3, end, level, 0, shade);
        // The ends of adjacent courses interlock in alternating pairs.
        for (const s of [-1, 1]) {
          const u = (end - 6) * s,
            tone = base + (reach > 10 ? 0.21 : 0.07);
          const a = u - 7,
            b = u + 7,
            t = y + 0.44,
            v = level - 0.6;
          pane(p, a, t, b, v, reach, tone);
          quad(p(a, t), p(a, t, reach), p(a, v, reach), p(a, v), 0.52);
          quad(p(b, t, reach), p(b, t), p(b, v), p(b, v, reach), 0.49);
          quad(p(a, v, reach), p(b, v, reach), p(b, v), p(a, v), 0.28);
          quad(p(a, t), p(b, t), p(b, t, reach), p(a, t, reach), 0.76);
        }
      }
    }
  }

  logs(0, 0, 350, 333, 455, 19);
  logs(0, -300, 246, 284, 361, 14);
  logs(199, -254, 153, 162, 291, 10);

  function gallery(p: Wall, posts: number[], doorIndex: number, shared?: number) {
    const l = posts[0],
      r = posts[posts.length - 1];
    timber(p(l, 133), p(r, 133), 13, 0.72);
    timber(p(l, 255), p(r, 255), 12, 0.83, 15);
    for (const x of posts) {
      if (x !== shared) timber(p(x, 126), p(x, 281), 11, 0.22, 13);
      for (const y of [145, 245, 258]) timber(p(x - 7, y), p(x + 7, y), 6, 0.81, 16);
      pane(p, x - 1.6, 151, x + 1.6, 245, 6.9, 0.06);
      timber(p(x, 274, -24), p(x, 277, 19), 9, 0.61, 9);
    }
    for (let i = 1; i < posts.length; i++) {
      const left = posts[i - 1],
        right = posts[i];
      if (i !== doorIndex) {
        for (const y of [149, 174]) timber(p(left, y), p(right, y), 7, 0.69);
      }
      spandrel(
        (x, y, z = 0) => p(x, y, z + 6.6),
        left + 4.8,
        right - 4.8,
        253,
        Math.min(33, (right - left) * 0.4),
        13.2,
      );
    }
  }

  gallery(front(252), [-234, -171, -106, -12, 52, 119, 234], 3);
  gallery(south(234), [-252, -178, -112, -46, 20, 85, 155], 6, -252);
  gallery(north(-234), [172, 252], 0, 252);
  // A single L-shaped shed roof over the west and south arcades.
  const corner: V = [267, 280, 280],
    hip: V = [171, 313, 165];
  shingles([-267, 280, 280], corner, [-267, 313, 165], hip, 8, 0.57);
  shingles(corner, [267, 280, -180], hip, [171, 313, -180], 8, 0.57);
  box(-267, 275, 165, 267, 280, 280, 0.9);
  box(171, 275, -180, 267, 280, 165, 0.9);
  box(-267, 280, 163, -172, 313, 165, 0.71);
  tri([-267, 280, 165], [-267, 280, 280], [-267, 313, 165], 0.48);
  timber([-267, 280, 280], corner, 6.6, 0.89);
  timber([267, 280, -180], corner, 6.6, 0.89);
  timber(corner, hip, 5, 0.9);
  doorway(front(166.5), -59, 126, 78, 133, 2.1);
  framedWindow(south(175), 104, 161, 39, 80, 2.1);
  for (const x of [-129, 38, 119]) framedWindow(front(166.5), x, 165, 32, 63, 2.1);
  for (const z of [-95, 70]) framedWindow(north(-175), z, 161, 42, 111, 2.1);
  for (const z of [-27, 73, 137]) framedWindow(south(175), -z, 161, 39, 80, 2.1);

  // A deep, open niche with a little carving under the entry gable.
  const west = front(300, -59);
  roof(
    -59,
    233,
    [
      [67, 67, 280],
      [2, 67, 374],
    ],
    13,
    0.62,
  );
  tri(west(-63, 281, -5), west(63, 281, -5), west(0, 371, -5), 0.82);
  arch(west, 0, 281, 34, 335, 32, -3, 0.99);
  rim(west, 0, 303, 34, 32, 5, 1, 0.28);
  for (const s of [-1, 1]) {
    timber(west(33 * s, 277, 2), west(33 * s, 305, 2), 5, 0.41);
    timber(west(67 * s, 279, 2), west(0, 374, 2), 7, 0.21);
    timber(west(61 * s, 280, 3), west(0, 364, 3), 3, 0.77);
  }

  timber(west(-67, 281, 1), west(67, 281, 1), 6, 0.55);
  quad(west(-11, 284, 1), west(11, 284, 1), west(6, 310, 1), west(-4, 310, 1), 0.2);
  diamond(west, -2, 316, 5.3, 7, 2, 0.06);
  stroke(west, -4, 310, 4, 284, 2, 2, 0.74);
  stroke(west, -8, 298, -8, 315, 3.8, 2, 0.1);
  stroke(west, -8, 315, -3, 313, 2.2, 2.3, 0.16);
  stroke(west, 5, 308, -5, 301, 3, 2, 0.24);
  pane(west, -14, 282, 13, 286, 3, 0.41);
  timber(west(0, 369), west(0, 411), 4.8, 0.97);
  timber(west(-10, 402), west(10, 402), 4, 0.96);

  // Three-panel tracery in the nave. There are two paired windows on
  // each long wall and an asymmetrical pair above the door.
  for (const x of [51, 110]) framedWindow(front(166.5), x, 323, 48, 104, 2.4);
  for (const p of [south(175), north(-175)]) {
    for (const x of [-111, -71, 51, 91]) framedWindow(p, x, 318, 33, 106, 2.4);
  }

  roof(
    0,
    0,
    [
      [254, 240, 449],
      [186, 193, 492],
      [2, 193, 692],
    ],
    12.7,
    0.58,
  );
  for (const p of [south(175), north(-175), front(166.5), back(-166.5)]) {
    for (let i = -3; i <= 3; i++) {
      const dx = 47 * i;
      timber(p(dx, 434), p(dx, 447, 68), 9, 0.63);
      timber(p(dx, 406), p(dx, 440, 44), 7, 0.54);
    }
  }
  for (const s of [-1, 1]) {
    timber([s * 184, 490, -192], [s * 184, 490, 192], 7, 0.79);
    timber([s * 251, 446, -239], [s * 251, 446, 239], 6, 0.88);
  }
  const mainGable = (p: Wall) => {
    tri(p(-186, 492), p(186, 492), p(0, 695), 0.32);
    for (const x of [-45, 0, 45]) framedWindow(p, x, 498, 36, 77, 2.1);
    for (const s of [-1, 1]) {
      timber(p(183 * s, 492), p(0, 692), 7, 0.87);
      timber(p(173 * s, 492, 1), p(0, 682, 1), 4, 0.08);
      timber(p(70 * s, 490, 4), p(70 * s, 590, 4), 9, 0.57);
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const u = (76 + t * 91) * s,
          v = 493 + 92 * (1 - t);
        stroke(p, 75 * s, 493, u, v, 3.8, 1.3, 0.86);
      }
    }
    pane(p, -172, 490, 172, 495, 2.7, 0.96);
    fan(p, 0, 591, 89, 101, 9, 2.7);
  };
  mainGable(front(193));
  fan(back(-193), 0, 492, 186, 202, 15);
  timber([-183, 491, -194], [183, 491, -194], 7, 0.81);
  roof(
    0,
    192,
    [
      [99, 32, 584],
      [2, 32, 697],
    ],
    12,
    0.55,
  );
  fan(front(224), 0, 587, 91, 107, 9, 1);
  box(-98, 577, 193, 98, 584, 225, 0.84);
  timber([0, 687, 224], [0, 756, 224], 5.5, 0.97);
  timber([-13, 741, 224], [13, 741, 224], 4.7, 0.97);
  timber([0, 691, -197], [0, 691, 212], 10, 0.86);

  // Lower, straight-ended chancel and transverse sacristy. The little
  // dormer lights the loft above the side door.
  roof(
    0,
    -302,
    [
      [162, 181, 344],
      [134, 164, 371],
      [2, 164, 535],
    ],
    14,
    0.55,
  );
  for (const p of [front(-138), back(-466)]) fan(p, 0, 371, 134, 164, 11);
  for (const z of [-383, -233]) framedWindow(north(-123), z, 176, 49, 133, 2.2);
  framedWindow(south(123), 390, 184, 50, 126, 2.2);
  timber([0, 536, -464], [0, 536, -138], 8, 0.95);
  for (const x of [-97, -50, 0, 50, 97]) {
    timber([x, 319, -443], [x, 342, -478], 8, 0.6);
  }

  timber([0, 534, -465], [0, 575, -465], 5.5, 0.9);
  timber([-11, 561, -465], [11, 561, -465], 4.6, 0.9);
  roof(
    207,
    -254,
    [
      [112, 121, 282],
      [96, 95, 307],
      [96, 2, 438],
    ],
    13,
    0.61,
  );
  fan(south(303, -254), 0, 307, 95, 131, 9);
  fan(north(111, -254), 0, 307, 95, 131, 9);
  for (const x of [-17, 17]) framedWindow(south(275.5, -254), x, 155, 27, 105, 3.2);
  framedWindow(back(-335, 197), 0, 156, 42, 110, 2.7);
  doorway(front(-173, 210), 0, 126, 52, 119, 2.7);
  box(192, 314, -211, 239, 359, -153, 0.34);
  roof(
    215.5,
    -180,
    [
      [36, 37, 358],
      [26, 37, 365],
      [2, 37, 401],
    ],
    10,
    0.63,
  );
  fan(front(-143, 215.5), 0, 365, 25, 36, 5);
  framedWindow(front(-153, 215.5), 0, 317, 22, 36, 1);
  timber([215, 397, -152], [215, 435, -152], 4.6, 0.89);
  timber([205, 426, -152], [225, 426, -152], 4.2, 0.89);
  timber([303, 435, -254], [303, 466, -254], 5, 0.85);

  // The belfry sits at the west end of the ridge. Its twelve openings
  // are pierced, so the bell and the sky read through from either side.
  const tower = 113;
  box(-49, 618, tower - 49, 49, 722, tower + 49, 0.39);
  box(-54, 714, tower - 54, 54, 722, tower + 54, 0.86);
  const faces = [front(tower + 49), south(49, tower), back(tower - 49), north(-49, tower)];
  for (const p of faces) {
    for (const dir of [-1, 1]) {
      timber(p(47 * dir, 627, 1), p(47 * dir, 716, 1), 6, 0.74);
      for (let j = 0; j < 4; j++) stroke(p, 0, 673, dir * 42, 632 + j * 26, 3.8, 1, 0.85);
    }
    for (const x of [-48, -16, 16]) timber(p(x, 720), p(x, 790), 8.6, 0.66);
    for (const x of [-48, -16, 16])
      spandrel((u, y, z = 0) => p(u, y, z + 4), x + 3.45, x + 28.55, 779, 13, 8);
    timber(p(-52, 783), p(52, 783), 10, 0.79);
    for (const x of [-40, 0, 40]) timber(p(x, 780), p(x, 792, 25), 6, 0.82);
  }
  const bell = (levels: [number, number][], sides: number, i: number) => {
    const point = (n: number, [r, y]: [number, number]): V => [
      cos((n * 2 * PI) / sides) * r,
      y,
      tower + sin((n * 2 * PI) / sides) * r,
    ];
    for (let n = 0; n < sides; n++) {
      for (let j = 1; j < levels.length; j++) {
        const a = levels[j - 1],
          b = levels[j];
        quad(point(n + 1, a), point(n, a), point(n, b), point(n + 1, b), i);
      }
    }
  };
  bell(
    [
      [21, 731],
      [22, 735],
      [15, 743],
      [12, 762],
      [7, 767],
    ],
    12,
    0.88,
  );
  timber([0, 726, tower], [0, 789, tower], 5, 0.95);
  roof(
    0,
    tower,
    [
      [81, 81, 790],
      [51, 51, 805],
      [11, 11, 889],
      [4, 4, 913],
    ],
    10,
    0.53,
  );
  bell(
    [
      [6, 900],
      [10, 908],
      [6, 916],
      [9, 924],
      [5, 930],
    ],
    8,
    0.87,
  );
  for (const s of [-1, 1]) {
    timber([0, 911, tower], [s * 13, 928, tower], 5, 0.85);
    timber([s * 13, 928, tower], [s * 18, 924, tower], 4, 0.85);
  }

  box(-5.3, 910, tower - 5.3, 5.3, 1000, tower + 5.3, 1);
  box(-31, 970, tower - 5.5, 31, 980, tower + 5.5, 1);

  let x0 = 0,
    x1 = 0,
    z0 = 0,
    z1 = 0;
  for (let i = 0; i < mesh.length; i += 4) {
    x0 = Math.min(x0, mesh[i]);
    x1 = max(x1, mesh[i]);
    z0 = Math.min(z0, mesh[i + 2]);
    z1 = max(z1, mesh[i + 2]);
  }
  const result = new Float32Array(mesh);
  for (let j = 0; j < result.length; j += 4) {
    result[j] = (mesh[j] - (x0 + x1) / 2) / 1000;
    result[j + 1] = max(0, mesh[j + 1]) / 1000;
    result[j + 2] = (mesh[j + 2] - (z0 + z1) / 2) / 1000;
  }
  return result;
}
