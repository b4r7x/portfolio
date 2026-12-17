import { limit } from "../../geometry/field";

const { sqrt, atan2, fround } = Math;
export const turn = 2 * Math.PI;
export type Path = (u: number) => [number, number];
type Punch = (x: number, y: number, tangent: number, m: number) => void;

// Each cubic starts at the end of the preceding segment.
type Cubic = [
  controlX1: number,
  controlY1: number,
  controlX2: number,
  controlY2: number,
  endX: number,
  endY: number,
];

export function bezier(x: number, y: number, ...segments: [Cubic, ...Cubic[]]): Path {
  return (t) => {
    const position = limit(t) * segments.length;
    const index = Math.min(segments.length - 1, Math.floor(position));
    const previous = segments[index - 1],
      current = segments[index];
    const u = position - index,
      v = 1 - u;
    const value = (start: number, i: 0 | 1) =>
      start * v * v * v +
      3 * current[i] * v * v * u +
      3 * current[i + 2] * v * u * u +
      current[i + 4] * u * u * u;
    return [value(previous ? previous[4] : x, 0), value(previous ? previous[5] : y, 1)];
  };
}

export const enum Line {
  Moon,
  Halo,
  Cloud,
  Bird,
  Fuji,
  Ridge,
  Island,
  Sea,
  Light,
  Swell,
  Break,
  Spray,
  Flat,
  Wake,
  Bank,
  Mist,
  Bough,
  FarBoat,
  Lantern,
  Distant,
  Roof,
  Reflection,
}

export type Imprint = (
  kind: Line,
  x: number,
  y: number,
  glyph: string,
  ink: number,
  size: number,
  tangent: number,
  u: number,
  v: number,
) => void;

// The coast, harbour and surf use distinct starting positions in the same
// random sequence, so changing one group of strokes cannot move another.
export class Block {
  private key: number;
  private readonly print: Imprint;

  constructor(seed: number, print: Imprint) {
    this.key = seed;
    this.print = print;
  }

  rnd = () => (this.key = (Math.imul(this.key, 1_664_525) + 1_013_904_223) >>> 0) / 4_294_967_296;
  pick = (bag: string) => bag[Math.floor(this.rnd() * bag.length)];

  // Cloud drift and droplet trajectories occupy fixed slots in the seed
  // sequence. Reserve them to keep the next stroke in the same position.
  reserve(count: number) {
    for (let i = 0; i < count; i++) this.rnd();
  }

  dots = (
    kind: Line,
    x: number,
    y: number,
    glyph: string,
    ink: number,
    size: number,
    tangent = 0,
    u = 0,
    v = 0,
  ) => {
    if (ink === 0 || size <= 0) return;
    // Each stroke occupies two random samples, including uninked cuts.
    this.rnd();
    this.rnd();
    if (ink < 0) return;
    // Projection and clipping depend on the single-precision coordinates
    // of the print. Round at the boundary so it can be streamed directly.
    this.print(
      kind,
      fround(x),
      fround(y),
      glyph,
      fround(ink),
      fround(size),
      fround(tangent),
      fround(u),
      fround(v),
    );
  };

  brush = (path: Path, space: number, stamp: Punch) => {
    // Use arc length, even where points gather at the tops of the curls.
    const [x0, y0] = path(0);
    let x = x0,
      y = y0,
      carry = space * this.rnd();
    const samples = 112;
    for (let i = 1; i <= samples; i++) {
      const [x1, y1] = path(i / samples);
      const dx = x1 - x,
        dy = y1 - y;
      const len = sqrt(dx * dx + dy * dy);
      while (carry < len) {
        const f = carry / len;
        stamp(x + dx * f, y + dy * f, atan2(dy, dx), (i - 1 + f) / samples);
        carry += space;
      }
      carry -= len;
      x = x1;
      y = y1;
    }
  };
}
