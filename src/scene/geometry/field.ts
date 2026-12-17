import { xorshift32 } from "../../shared/deterministic-random";

// Distances on each plate are relative to its printed height. The north
// face has positive z. All glyphs stay attached to their own 3D sample.
export const enum Kind {
  High,
  Face,
  Cross,
  Wood,
  Chapel,
  West,
  East,
  Skiff,
  Cloud,
  Disc,
  Birds,
  Water,
  Bank,
  Meadow,
  Film,
}

export type V = [number, number, number];
export const { PI, sin, cos, sqrt, abs, min, max, hypot, floor } = Math;
export const limit = (v: number) => min(1, max(0, v));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export function ease(a: number, b: number, t: number) {
  const u = limit((t - a) / (b - a));
  return u * u * (3 - 2 * u);
}

// The terrain and glyph samplers share this xorshift32 sequence. A change
// to the number or order of draws changes every subsequent mark.
export function random(start: number) {
  return xorshift32(start);
}

export function between(a: V, b: V, u: number): V {
  return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)];
}

export function normal(a: V, b: V, c: V): V {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return [y * w - v * z, z * u - x * w, x * v - y * u];
}

const ramp = [
  "..,::;-",
  '..:-"!=/\\',
  "-=+~:;cx",
  "^rt>/?+ir",
  "7XZhz=4i",
  "9oawmx3[]",
  "G5%#28eM",
  "WX&0%@M#",
];

export class Field {
  protected sheet = new Float32Array(196608 * 8);
  private backing = new Float32Array(98304 * 4);
  size = 0;
  depth = 0;
  rnd = random(52101);

  mark(kind: number, x: number, y: number, z: number, ink: number, scale = 1, glyph?: string) {
    const offset = this.size;
    if (offset === this.sheet.length) {
      const next = new Float32Array(offset * 2);
      next.set(this.sheet);
      this.sheet = next;
    }
    const cells = ramp[floor(limit(ink + 0.235 * (this.rnd() - 0.5)) * 7.999)];
    const letter = glyph || cells[floor(this.rnd() * cells.length)];
    const data = this.sheet;
    data[offset] = x;
    data[offset + 1] = y;
    data[offset + 2] = z;
    data[offset + 3] = kind;
    data[offset + 4] = max(0, ink);
    data[offset + 5] = scale;
    data[offset + 6] = letter.charCodeAt(0) - 32;
    data[offset + 7] = this.rnd();
    this.size += 8;
  }

  path(kind: number, a: V, b: V, count: number, width: number, ink: number, size: number, glyph?: string) {
    for (let i = 0; i < count; i++) {
      const u = (i + this.rnd()) / count;
      const x = mix(a[0], b[0], u),
        y = mix(a[1], b[1], u),
        z = mix(a[2], b[2], u);
      this.mark(
        kind,
        x + (this.rnd() - 0.5) * width,
        y + (this.rnd() - 0.5) * width,
        z,
        ink * (0.73 + 0.27 * this.rnd()),
        size,
        glyph,
      );
    }
  }

  triangle(kind: number, a: V, b: V, c: V) {
    if (this.depth + 12 > this.backing.length) {
      const next = new Float32Array(this.backing.length * 2);
      next.set(this.backing);
      this.backing = next;
    }
    const data = this.backing;
    for (const point of [a, b, c]) {
      const i = this.depth;
      data[i] = point[0];
      data[i + 1] = point[1];
      data[i + 2] = point[2];
      data[i + 3] = kind;
      this.depth += 4;
    }
  }

  bake() {
    // Generators consume both views before the next fill. Only the final
    // registered scene needs independently owned buffers for transfer.
    return { sheet: this.sheet.subarray(0, this.size), mesh: this.backing.subarray(0, this.depth) };
  }
}

// Sample in proportion to projected area, retaining a few signs on small
// carved facets when the surface is almost edge-on.
export function cast(
  block: Field,
  kind: number,
  mesh: Float32Array,
  yaw: number,
  count: number,
  scale: number,
) {
  const u = cos(yaw),
    v = sin(yaw);
  const local = (i: number): V => [mesh[i] * u - mesh[i + 2] * v, mesh[i + 1], mesh[i + 2] * u + mesh[i] * v];
  const weights = new Float32Array(mesh.length / 12);
  const faces: V[] = [];
  const shades: number[] = [];
  let total = 0;
  for (let i = 0; i < mesh.length; i += 12) {
    const a = local(i),
      b = local(i + 4),
      c = local(i + 8);
    block.triangle(kind, a, b, c);
    const n = normal(a, b, c);
    const length = hypot(...n) || 1e-8;
    const light = ((n[0] * -0.65 + n[1] * 0.69 + n[2] * 0.38) * (n[2] < 0 ? -1 : 1)) / length;
    const tone = mesh[i + 3];
    const weight = (0.82 * abs(n[2]) + 0.18 * length) * (0.16 + 0.84 * tone);
    weights[i / 12] = weight;
    total += weight;
    shades.push(tone * (0.94 - 0.25 * light));
    faces.push(a, b, c);
  }

  const r = block.rnd;
  let sum = 0;
  for (let j = 0; j < weights.length; j++) {
    const a = faces[j * 3],
      b = faces[j * 3 + 1],
      c = faces[j * 3 + 2];
    sum += (weights[j] * count) / total;
    while (sum >= 1) {
      sum--;
      const v = sqrt(r()),
        s = r(),
        p = 1 - v,
        q = v * (1 - s),
        t = v * s;
      block.mark(
        kind,
        a[0] * p + b[0] * q + c[0] * t,
        a[1] * p + b[1] * q + c[1] * t,
        a[2] * p + b[2] * q + c[2] * t,
        shades[j] * (0.69 + 0.38 * r()),
        scale * (0.82 + 0.31 * r()),
      );
    }
  }
}
