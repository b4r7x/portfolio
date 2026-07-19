const TAU = Math.PI * 2;

// The four project machines, sampled as pure functions on the organism's
// 48-strand x 128-sample grid. Each sample is one screen-aligned glyph quad:
// position, point-size class, ink shade, a flow lane for scroll/time drift,
// and the character itself. The same function feeds the position texture and
// the glyph-index texture, so silhouette and typography can never drift apart.

import type { MachineSample, MachineSampler } from "./contract";

function hashUnit(value: number, salt: number): number {
  let hashed = (Math.imul(value + 1, 0x45d9_f3b) + Math.imul(salt + 7, 0x9e37_79b1)) >>> 0;
  hashed = Math.imul(hashed ^ (hashed >>> 16), 0x7feb_352d);
  hashed = Math.imul(hashed ^ (hashed >>> 15), 0x846c_a68b);
  return ((hashed ^ (hashed >>> 16)) >>> 0) / 4_294_967_296;
}

function pick(chars: string, value: number, salt: number): string {
  return chars[Math.floor(hashUnit(value, salt) * chars.length)];
}

function parked(x: number, y: number, z: number): MachineSample {
  return { x, y, z, size: 0.4, shade: 0, flow: 0, glyph: "." };
}

/* ------------------------------------------------------------------ */
/* Diffgazer: a glyph aperture. Concentric character rings converge on */
/* a bright core; five ring-bands are the five review lenses, each     */
/* sealed by a ring that spells its lens name.                         */
/* ------------------------------------------------------------------ */

const APERTURE_CHARS = "+-=:/|·#<>~";
const LENS_NAMES = [
  "CORRECTNESS/",
  "SECURITY/",
  "PERFORMANCE/",
  "SIMPLICITY/",
  "TESTS/",
] as const;

export const sampleDiffraction: MachineSampler = (
  strand: number,
  sample: number,
  strands: number,
  samples: number,
  focused: boolean,
): MachineSample => {
  const ringCount = strands - 6;
  if (strand < ringCount) {
    const u = strand / (ringCount - 1);
    const group = Math.min(4, Math.floor((strand * 5) / ringCount));
    const groupEnd = Math.ceil(((group + 1) * ringCount) / 5) - 1;
    const boundary = strand === groupEnd;
    const gap = group * (focused ? 0.24 : 0.12);
    const radius = (focused ? 0.72 : 0.62)
      + (focused ? 2.95 : 2.68) * u ** 1.9
      + gap;
    const angle = (sample / samples) * TAU + strand * 2.399_963;
    const position = {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius * 0.94,
      z: -(1 - u) * 1.9,
    };
    if (boundary) {
      // Space the lens name out so it stays legible on tight inner rings.
      const step = Math.max(1, Math.ceil(0.11 / ((TAU * radius) / samples)));
      if (sample % step !== 0) return { ...parked(position.x, position.y, position.z), flow: 3 };
      const name = LENS_NAMES[group];
      return {
        ...position,
        size: (0.78 + u * 0.9) * (focused ? 1.08 : 1),
        shade: 1,
        flow: 3,
        glyph: name[(sample / step) % name.length],
      };
    }
    return {
      ...position,
      size: (0.68 + u * 1.05) * (focused ? 1.08 : 1),
      shade: 1 - u * 0.3,
      flow: 3,
      glyph: pick(APERTURE_CHARS, strand * samples + sample, 5),
    };
  }

  const extra = strand - ringCount;
  if (extra < 2) {
    // Chunky rim blocks on the right edge, echoing the near wall of the
    // approved tunnel shot.
    const cluster = Math.floor(sample / 8);
    const inCluster = sample % 8;
    const seed = extra * 64 + cluster;
    const angle = (hashUnit(seed, 11) - 0.5) * 1.2;
    const radius = 3.35 + hashUnit(seed, 13) * 0.85;
    const x = Math.cos(angle) * radius + (inCluster % 2) * 0.1;
    const y = Math.sin(angle) * radius * 0.94 + Math.floor(inCluster / 2) * 0.1 - 0.1;
    if (inCluster > 3) return parked(x, y, 0);
    return {
      x,
      y,
      z: 0.2,
      size: 1.45 + hashUnit(seed, 17) * 0.4,
      shade: 0.8,
      flow: 0,
      glyph: "#",
    };
  }

  // Idle evidence dust drifting around the instrument.
  const seed = extra * 128 + sample;
  const angle = hashUnit(seed, 23) * TAU;
  const radius = 3.4 + hashUnit(seed, 29) * 1.3;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius * 0.9;
  if (sample % 8 !== 0) return parked(x, y, 0);
  return {
    x,
    y,
    z: (hashUnit(seed, 31) - 0.5) * 1.4,
    size: 0.55,
    shade: 0.24,
    flow: 0,
    glyph: pick("+·:", seed, 37),
  };
}
