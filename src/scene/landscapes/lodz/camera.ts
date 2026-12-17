import {
  type Field,
  Kind,
  type V,
  PI,
  abs,
  between,
  cos,
  ease,
  floor,
  hypot,
  max,
  min,
  mix,
  sin,
} from "../../geometry/field";

// Metres. The entrance to the canopy is at z=0. The viewer is just
// above street level on the other side of the junction. The long
// axis of the station runs away from us in positive z.
const angle = -0.045,
  C = cos(angle),
  S = sin(angle);
export const lens = 890;
export const origin: V = [-14.9, 3.03, -35.6];
const eye = origin[1],
  horizon = 427;
export function project([x, y, z]: V): V {
  const side = x - origin[0],
    front = z - origin[2];
  const q = 1 / (C * front - S * side);
  return [720 + lens * (C * side + S * front) * q, horizon + lens * (eye - y) * q, q];
}
export const floorDepth = (y: number) => (y - horizon) / (lens * eye);
export function onGround(x: number, y: number): V {
  const d = 1 / floorDepth(y);
  const side = ((x - 720) * d) / lens;
  return [C * side - S * d + origin[0], 0, S * side + C * d + origin[2]];
}

const stride = 1536,
  rows = 992;
const reserve = 65536 * 7;

// Glass and the station lights stay bright in the distance. The city
// and paving fade more quickly to keep the silhouette of the tram clear.
function exposure(kind: Kind, inverseDepth: number) {
  const far = 0.354 + 0.646 * ease(0.005, 0.031, inverseDepth);
  switch (kind) {
    case Kind.Disc:
    case Kind.Chapel:
    case Kind.Meadow:
      return 0.842 + 0.158 * far;
    case Kind.Film:
      return far * (0.362 + 0.638 * ease(0.011, 0.026, inverseDepth));
    case Kind.High:
      return 0.556 + 0.393 * far;
    case Kind.Wood:
      return 0.83 + 0.293 * far;
    default:
      return far;
  }
}

// Store reciprocal camera distance. It interpolates linearly on screen,
// including over the curved roof's individual triangular facets.
// A hidden arm or a window behind the tram mustn't shine through at night.
export class Camera {
  readonly rnd: () => number;
  private film: Field;
  private z = new Float32Array(stride * rows);
  private sheet = new Float32Array(reserve);
  private runs: Float32Array[] = [];
  private length = 0;
  constructor(field: Field) {
    this.film = field;
    this.rnd = field.rnd;
  }

  sample(x: number, y: number, q: number, tone: number, k: Kind, size: number, glyph?: string) {
    if (q <= 0 || x < -43 || x > 1483 || y < -38 || y > 937 || tone < 0.025) return;
    if (this.z[(floor(y) + 44) * stride + floor(x) + 48] > q * 1.0041) return;
    if (this.length === reserve) {
      this.runs.push(this.sheet);
      this.sheet = new Float32Array(reserve);
      this.length = 0;
    }
    const a = this.sheet,
      i = this.length;
    a[i] = x;
    a[i + 1] = y;
    a[i + 2] = q;
    a[i + 3] = tone;
    a[i + 4] = k;
    a[i + 5] = size;
    a[i + 6] = glyph?.charCodeAt(0) ?? 0;
    this.length += 7;
  }

  finish() {
    this.runs.push(this.sheet.subarray(0, this.length));
    for (const a of this.runs)
      for (let i = 0; i < a.length; i += 7) {
        const x = a[i],
          y = a[i + 1],
          q = a[i + 2];
        if (this.z[(floor(y) + 44) * stride + floor(x) + 48] > q * 1.0041) continue;
        const k = a[i + 4];
        const strength = exposure(k, q) * (0.184 + 0.816 * ease(13, 116, y));
        const code = a[i + 6];
        // Zero is just in front of the canopy. Keep the nearest
        // paving below the depth of the turntable in the foreground.
        const z = (32 * q - 1) / (32 * q + 1);
        this.film.mark(
          k,
          x,
          y,
          z > 0 ? z * 0.878 : z,
          a[i + 3] * strength,
          a[i + 5],
          code ? String.fromCharCode(code) : undefined,
        );
      }
  }

  private seal(a: V, b: V, c: V) {
    if (a[1] > b[1]) [a, b] = [b, a];
    if (b[1] > c[1]) [b, c] = [c, b];
    if (a[1] > b[1]) [a, b] = [b, a];
    if (c[1] <= a[1] || a[2] < 0 || b[2] < 0 || c[2] < 0) return;
    const top = max(-39, Math.ceil(a[1] - 0.5)),
      end = min(938, Math.ceil(c[1] - 0.5));
    const z = this.z;
    for (let i = top; i < end; i++) {
      const y = i + 0.5,
        t = (y - a[1]) / (c[1] - a[1]);
      const r = y < b[1] ? a : b,
        s = y < b[1] ? b : c,
        u = (y - r[1]) / (s[1] - r[1]);
      const x0 = mix(a[0], c[0], t),
        x1 = mix(r[0], s[0], u);
      const l = max(-44, Math.ceil(min(x0, x1) - 0.5)),
        h = min(1484, Math.ceil(max(x0, x1) - 0.5));
      if (h <= l) continue;
      const q = mix(a[2], c[2], t),
        m = (mix(r[2], s[2], u) - q) / (x1 - x0);
      let j = (i + 44) * stride + l + 48;
      for (let x = l; x < h; x++, j++) {
        const w = q + m * (x + 0.5 - x0);
        if (z[j] < w) z[j] = w;
      }
    }
  }

  dot(p: V, ink: number, k = Kind.Film, size = 0.772, glyph?: string) {
    const [x, y, q] = project(p);
    this.sample(x, y, q, ink, k, size, glyph);
  }
  // Polygon fill uses the same homogeneous coordinates as the depth pass.
  face(v: V[], ink = 0, density = 0.158, k = Kind.Film, solid = true, size = 0.758, glyph?: string) {
    const pts = v.map(project),
      rand = this.rnd;
    const [a] = pts;
    for (let j = 2; j < pts.length; j++) {
      const b = pts[j - 1],
        c = pts[j];
      if (a[2] <= 0 || b[2] <= 0 || c[2] <= 0) continue;
      if (solid) this.seal(a, b, c);
      if (!ink) continue;
      const area = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * 0.5;
      const count = Math.round(density * area);
      for (let i = 0; i < count; i++) {
        let u = rand(),
          w = rand();
        if (u + w > 1) {
          u = 1 - u;
          w = 1 - w;
        }
        const t = 1 - u - w;
        this.sample(
          a[0] * t + b[0] * u + c[0] * w,
          a[1] * t + b[1] * u + c[1] * w,
          a[2] * t + b[2] * u + c[2] * w,
          ink * (0.643 + 0.626 * rand()),
          k,
          size * (0.824 + 0.319 * rand()),
          glyph,
        );
      }
    }
  }

  // Cylindrical steel ribs use a dark turned edge, a broad facing
  // surface and a specular seam catching the light on the left.
  line(a: V, b: V, ink = 0.782, width = 0.032, k = Kind.Film, size = 0.728, glyph?: string, bar = false) {
    const p = project(a),
      q = project(b);
    if (p[2] <= 0 || q[2] <= 0) return;
    if (min(p[0], q[0]) > 1495 || max(p[0], q[0]) < -55 || min(p[1], q[1]) > 950 || max(p[1], q[1]) < -55)
      return;
    const dx = q[0] - p[0],
      dy = q[1] - p[1],
      len = hypot(dx, dy);
    if (len < 0.08) return;
    const nx = dy / len,
      ny = -dx / len;
    const l = lens * p[2] * width,
      h = lens * q[2] * width;
    const mean = 0.5 * (l + h),
      solid = bar && mean > 1.17;
    if (solid) {
      const left: V = [p[0] - 0.48 * l * nx, p[1] - 0.48 * l * ny, p[2]];
      const right: V = [p[0] + 0.48 * l * nx, p[1] + 0.48 * l * ny, p[2]];
      const farLeft: V = [q[0] - 0.48 * h * nx, q[1] - 0.48 * h * ny, q[2]];
      const farRight: V = [q[0] + 0.48 * h * nx, q[1] + 0.48 * h * ny, q[2]];
      this.seal(left, right, farRight);
      this.seal(left, farRight, farLeft);
    }
    const n = max(1, Math.round(len * (0.634 + mean * (bar ? 0.327 : 0.279))));
    const type = glyph ?? (abs(nx) < 0.13 ? "-" : abs(ny) < 0.143 ? "|" : undefined);
    const rand = this.rnd;
    for (let j = 0; j < n; j++) {
      const u = (j + 0.978 * rand()) / n;
      const shine = solid && j % 3 === 0;
      const v = shine ? (nx + 0.52 * ny < 0 ? 1 : -1) * (0.496 + 0.262 * rand()) : 2 * rand() - 1;
      const d = max(0.448, mix(l, h, u)) * 0.494 * v;
      const tone = shine ? 1.31 : solid ? 0.701 - 0.207 * v * (nx + 0.52 * ny) - 0.18 * v * v : 1;
      this.sample(
        p[0] + u * dx + d * nx,
        p[1] + u * dy + d * ny,
        mix(p[2], q[2], u),
        ink * tone * (0.784 + 0.388 * rand()),
        k,
        size * (0.912 + 0.18 * rand()),
        solid && j % 3 ? undefined : type,
      );
    }
  }

  run(pts: V[], ink = 0.73, w = 0.032, k = Kind.Film, bar = false) {
    for (let j = 1; j < pts.length; j++) this.line(pts[j - 1], pts[j], ink, w, k, 0.734, undefined, bar);
  }

  bow(a: V, b: V, c: V, ink: number, width: number, k = Kind.Film, bar = true, n = 12) {
    let prev = a;
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      const pt = between(between(a, b, t), between(b, c, t), t);
      this.line(prev, pt, ink, width, k, 0.739, undefined, bar);
      prev = pt;
    }
  }

  light(p: V, w: number, h: number, power: number, k = Kind.Disc, density = 0.88) {
    const [x, y, q] = project(p);
    if (q <= 0) return;
    const rand = this.rnd,
      dx = lens * q * w,
      dy = lens * q * h;
    const count = Math.ceil(dx * dy * density);
    for (let i = 0; i < count; i++) {
      const u = rand() ** 1.236,
        a = 2 * PI * rand();
      this.sample(
        x + dx * cos(a) * u,
        y + dy * sin(a) * u,
        q,
        power * (1 - 0.966 * u) * (0.65 + 0.557 * rand()),
        k,
        0.719 + 0.286 * rand(),
      );
    }
  }
}
