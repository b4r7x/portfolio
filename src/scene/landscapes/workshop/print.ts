import { focal } from "../../geometry/coordinates";
import {
  type Field,
  between,
  Kind,
  PI,
  abs,
  cos,
  sin,
  sqrt,
  min,
  max,
  floor,
  hypot,
  random,
  type V,
} from "../../geometry/field";

export type ProfilePoint = [depth: number, radius: number];
export type Space = (u: number, v: number, w?: number) => V;
export type Path = (t: number) => V;
export const tau = PI * 2;
const ca = cos((22 * PI) / 180),
  sa = sin((22 * PI) / 180);
export const add = (a: V, b: V, t = 1): V => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const length = (a: V) => hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => {
  const d = length(a) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
};
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function bezier(a: V, b: V, c: V, d: V): Path {
  return (t) => {
    const v = 1 - t,
      l = v * v * v,
      m = 3 * t * v * v,
      n = 3 * t * t * v,
      s = t * t * t;
    return [
      l * a[0] + m * b[0] + n * c[0] + s * d[0],
      l * a[1] + m * b[1] + n * c[1] + s * d[1],
      l * a[2] + m * b[2] + n * c[2] + s * d[2],
    ];
  };
}

// Construction coordinates are (across, above tabletop, towards the viewer).
// The desk rises into the distance. Its surface crosses the housing at 626.
export function project([x, h, d]: V): V {
  const z = ca * d + sa * h,
    mag = 1 / (1 - z / focal);
  return [1000 + (x - 1000) * mag, 450 + (176 + sa * d - ca * h) * mag, z];
}

export function camera(x: number, y: number, z: number): V {
  return [x, (626 - y) * ca + z * sa, (y - 626) * sa + z * ca];
}

function axes(o: V, a: V, b: V, c: V = cross(a, b)): Space {
  return (x, y, z = 0) => [
    o[0] + a[0] * x + b[0] * y + c[0] * z,
    o[1] + a[1] * x + b[1] * y + c[1] * z,
    o[2] + a[2] * x + b[2] * y + c[2] * z,
  ];
}
export const upright = (o: V, yaw = 0) => axes(o, [cos(yaw), 0, sin(yaw)], [0, 1, 0]);
export const flat = (o: V, yaw = 0) => axes(o, [cos(yaw), 0, sin(yaw)], [-sin(yaw), 0, cos(yaw)], [0, 1, 0]);
export function along(a: V, b: V): Space {
  const n = unit(sub(b, a));
  const u = unit(cross(abs(n[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0], n));
  return axes(a, u, cross(n, u), n);
}
export const wheel = (s: Space, x: number, y: number, d: number, r: number, a: number) =>
  s(x + r * cos(a), y + r * sin(a), d);
export function outline(
  s: Space,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  z: number,
  n = 5,
): V[] {
  const a: V[] = [];
  for (let i = 0; i < 4; i++) {
    const u = x + (i === 0 || i === 3 ? 1 : -1) * (w * 0.5 - r);
    const v = y + (i < 2 ? 1 : -1) * (h * 0.5 - r);
    for (let j = 0; j <= n; j++) {
      const t = PI * 0.5 * (i + j / n);
      a.push(s(u + r * cos(t), v + r * sin(t), z));
    }
  }
  return a;
}

// Hidden-line removal for the actual solid faces. Leave the openings in
// the case, cups and lens transparent. Every visible stamp retains its own
// depth so that the live camera can still dolly and turn around the desk.
const stride = 1536;
export class Press {
  private depth = new Float32Array(stride * 992).fill(-4096);
  private points = new Float32Array(262144 * 7);
  private n = 0;
  readonly rnd = random(461744);
  kind = Kind.Film;
  mark(p: V, tone: number, size = 0.91, ch?: string) {
    if (tone < 0.021) return;
    const [x, y, z] = project(p);
    if (x < -46 || x >= 1486 || y < -39 || y >= 945) return;
    let data = this.points;
    if (this.n + 7 > data.length) {
      const next = new Float32Array(data.length * 2);
      next.set(data);
      this.points = data = next;
    }
    const j = this.n;
    data[j] = x;
    data[j + 1] = y;
    data[j + 2] = z;
    data[j + 3] = this.kind;
    data[j + 4] = min(1.28, tone);
    data[j + 5] = size;
    data[j + 6] = ch ? ch.charCodeAt(0) : 0;
    this.n += 7;
  }

  print(field: Field) {
    const data = this.points;
    for (let i = 0; i < this.n; i += 7) {
      const x = data[i],
        y = data[i + 1],
        z = data[i + 2];
      const face = this.depth[(floor(y) + 40) * stride + floor(x) + 48];
      if (z + 2.03 < face) continue;
      const ch = data[i + 6];
      field.mark(
        data[i + 3],
        x,
        y,
        z / 600,
        data[i + 4],
        data[i + 5],
        ch ? String.fromCharCode(ch) : undefined,
      );
    }
  }

  line(a: V, b: V, tone: number, size = 0.91, rate = 0.79, ch?: string, width = 0.65) {
    const d = length(sub(a, b)),
      n = Math.ceil(d * rate);
    const rand = this.rnd;
    for (let i = 0; i < n; i++) {
      const p = between(a, b, (i + rand()) / n);
      p[0] += width * (rand() - 0.5);
      p[1] += width * (rand() - 0.5);
      this.mark(p, tone * (0.74 + 0.41 * rand()), size, ch);
    }
  }

  path(curve: Path, n: number, tone: number, size = 0.91, ch?: string, width = 0.54) {
    const rand = this.rnd;
    for (let i = 0; i < n; i++) {
      const p = curve((i + rand()) / n);
      p[0] += (rand() - 0.5) * width;
      p[1] += (rand() - 0.5) * width;
      this.mark(p, tone * (0.774 + 0.351 * rand()), size, ch);
    }
  }

  rim(ring: V[], tone: number, size = 0.89, rate = 0.786, ch?: string) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
      this.line(ring[j], ring[i], tone, size, rate, ch);
  }

  tri(a: V, b: V, c: V, tone: number, density = 0.084, size = 0.89) {
    const [x, y, z] = project(a),
      [bx, by, bz] = project(b),
      [cx, cy, cz] = project(c);
    const u = bx - x,
      v = by - y,
      m = cx - x,
      n = cy - y,
      area = u * n - v * m;
    if (abs(area) < 0.001) return;
    const x0 = max(-47, floor(min(x, bx, cx))),
      x1 = min(1486, Math.ceil(max(x, bx, cx)));
    const y0 = max(-39, floor(min(y, by, cy))),
      y1 = min(945, Math.ceil(max(y, by, cy)));
    const buf = this.depth;
    const i0 = 1 / (focal - z),
      du = 1 / (focal - bz) - i0,
      dv = 1 / (focal - cz) - i0;
    for (let j = y0; j < y1; j++) {
      let i = (j + 40) * stride + x0 + 48;
      const q = j + 0.5 - y;
      let g = ((x0 + 0.5 - x) * n - q * m) / area,
        h = (q * u - (x0 + 0.5 - x) * v) / area;
      for (let k = x0; k < x1; k++, i++, g += n / area, h -= v / area) {
        if (g >= 0 && h >= 0 && g + h <= 1) buf[i] = max(buf[i], focal - 1 / (i0 + g * du + h * dv));
      }
    }
    if (tone < 0.021 || x0 >= x1 || y0 >= y1) return;
    const rand = this.rnd,
      end = floor(abs(area) * 0.5 * density + rand());
    for (let i = 0; i < end; i++) {
      const t = sqrt(rand()),
        s = t * rand(),
        q = t - s,
        l = 1 - t;
      this.mark(
        [a[0] * l + b[0] * q + c[0] * s, a[1] * l + b[1] * q + c[1] * s, a[2] * l + b[2] * q + c[2] * s],
        tone * (0.623 + 0.631 * rand()),
        size * (0.863 + 0.329 * rand()),
      );
    }
  }

  quad(a: V, b: V, c: V, d: V, tone: number, density = 0.084, size = 0.89) {
    this.tri(a, b, c, tone, density, size);
    this.tri(c, d, a, tone, density, size);
  }

  cover(poly: V[], tone: number, density = 0.089, size = 0.9) {
    for (let i = 2; i < poly.length; i++) this.tri(poly[0], poly[i - 1], poly[i], tone, density, size);
  }

  bridge(a: V[], b: V[], tone: number, density = 0.122, size = 0.89) {
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      this.quad(a[j], a[i], b[i], b[j], tone, density, size);
    }
  }

  plate(
    s: Space,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    z: number,
    tone: number,
    edge = 0.82,
    density = 0.083,
  ) {
    const ring = outline(s, x, y, w, h, r, z);
    this.cover(ring, tone, density);
    if (edge > 0) this.rim(ring, edge);
  }

  box(
    s: Space,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    z0: number,
    z1: number,
    tone = 0.43,
    side = 0.61,
    edge = 0.827,
  ) {
    const back = outline(s, x, y, w, h, r, z0);
    const top = outline(s, x, y, w, h, r, z1);
    this.bridge(back, top, side, 0.109);
    this.cover(top, tone, 0.092);
    if (edge > 0) {
      this.rim(top, edge);
      this.rim(back, edge * 0.7);
    }
  }

  circle(
    s: Space,
    x: number,
    y: number,
    z: number,
    r: number,
    tone: number,
    size = 0.894,
    rate = 0.816,
    ch?: string,
  ) {
    const n = max(1, Math.ceil(tau * r * rate));
    this.path((t) => wheel(s, x, y, z, r, tau * t), n, tone, size, ch);
  }
  // Turned pieces, including concentric rings, dials and handles. The
  // profile runs along the lathe axis as pairs of depth and radius.
  lathe(s: Space, profile: ProfilePoint[], tone: number, n = 24, density = 0.14, edge = 0.67) {
    let previous: V[] = [];
    for (let j = 0; j < profile.length; j++) {
      const [z, r] = profile[j];
      const ring = Array.from({ length: n }, (_, i) => wheel(s, 0, 0, z, r, (tau * i) / n));
      if (j) {
        for (let i = 0, k = n - 1; i < n; k = i++) {
          const shade = tone * (0.79 + 0.31 * sin((i * tau) / n + 0.7));
          this.quad(previous[k], previous[i], ring[i], ring[k], shade, density);
        }
      }
      if (edge > 0 && r > 0.2) this.circle(s, 0, 0, z, r, edge, 0.819, 0.719);
      previous = ring;
    }
  }

  rod(a: V, b: V, radius: number, tone: number, n = 10) {
    const s = along(a, b),
      l = length(sub(a, b));
    this.lathe(
      s,
      [
        [0, radius],
        [l, radius],
        [l, 0],
      ],
      tone,
      n,
      0.201,
      0.637,
    );
    this.line(s(radius, 0, 0), s(radius, 0, l), tone, 0.87, 0.59);
    this.line(s(-radius, 0, 0), s(-radius, 0, l), tone * 0.731, 0.83, 0.557);
  }

  cable(curve: Path, radius: number, tone: number) {
    const rand = this.rnd;
    let old = curve(0),
      d = 0;
    for (let i = 1; i <= 16; i++) {
      const q = curve(i / 16);
      d += length(sub(old, q));
      old = q;
    }
    for (let j = 0; j < d * 1.23; j++) {
      const t = j / (d * 1.23),
        s = along(curve(t), curve(t + 0.002));
      const q = radius * (0.86 + 0.25 * rand());
      this.mark(s(q, 0), tone, 0.888);
      this.mark(s(-q, 0), tone * 0.891, 0.85);
      if (j % 3 === 0) this.mark(s(0, q * 0.61), tone * 0.48, 0.823, "-");
    }
  }
}
