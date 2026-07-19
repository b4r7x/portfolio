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
const BLADE_CHARS = "##++=/:·";
const BLADE_SPAN = TAU / 6;
const NUKE_PHRASE = "EVIDENCE/BEFORE/CONFIDENCE/";

function bladeCenter(blade: number): number {
  return TAU / 4 + blade * (TAU / 3);
}

function reactorSample(
  strand: number,
  sample: number,
  samples: number,
  focused: boolean,
): MachineSample {
  const bladeLift = focused ? 0.24 : 0;
  const rIn = 0.78 + bladeLift;
  const rOut = 2.55 + bladeLift;

  // 0-23 blade fill: eight strands per blade, four radial sub-rows each.
  if (strand < 24) {
    const blade = Math.floor(strand / 8);
    const strandRow = strand % 8;
    const sub = Math.floor(sample / 32);
    const column = sample % 32;
    const row = strandRow * 4 + sub;
    const u = (row + 0.5) / 32;
    const radius = rIn + u * (rOut - rIn);
    const v = (column + (row % 2) * 0.5) / 32;
    const angle = bladeCenter(blade) - BLADE_SPAN / 2 + v * BLADE_SPAN;
    const edge = u < 0.07 || u > 0.93 || v < 0.05 || v > 0.95;
    const seed = strand * samples + sample;
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      z: (hashUnit(seed, 73) - 0.5) * 0.14,
      size: edge ? 1.1 : 0.85 + hashUnit(seed, 79) * 0.18,
      shade: edge ? 1 : 0.75 + hashUnit(seed, 83) * 0.25,
      flow: 0,
      glyph: edge ? "#" : pick(BLADE_CHARS, seed, 89),
    };
  }

  // 24-26 blade perimeter outlines.
  if (strand < 27) {
    const blade = strand - 24;
    const center = bladeCenter(blade);
    const start = center - BLADE_SPAN / 2;
    const arcIn = BLADE_SPAN * rIn;
    const radial = rOut - rIn;
    const arcOut = BLADE_SPAN * rOut;
    const total = arcIn + radial * 2 + arcOut;
    const d = (sample / (samples - 1)) * total;
    let angle: number;
    let radius: number;
    if (d < arcIn) {
      angle = start + (d / arcIn) * BLADE_SPAN;
      radius = rIn;
    } else if (d < arcIn + radial) {
      angle = start + BLADE_SPAN;
      radius = rIn + (d - arcIn);
    } else if (d < arcIn + radial + arcOut) {
      angle = start + BLADE_SPAN - ((d - arcIn - radial) / arcOut) * BLADE_SPAN;
      radius = rOut;
    } else {
      angle = start;
      radius = rOut - (d - arcIn - radial - arcOut);
    }
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      z: 0.05,
      size: 1.05,
      shade: 0.95,
      flow: 0,
      glyph: "#",
    };
  }

  // 27-32 the solid core.
  if (strand < 33) {
    const ring = strand - 27;
    const radius = 0.1 + ring * 0.076;
    const angle = (sample / samples) * TAU + ring * 0.35;
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      z: 0.1,
      size: 0.8,
      shade: 1,
      flow: 0,
      glyph: sample % 4 === 0 ? "+" : "#",
    };
  }

  // 33-35 dashed containment rings.
  if (strand < 36) {
    const ring = strand - 33;
    const radius = 2.86 + ring * 0.12 + (focused ? 0.16 : 0);
    const angle = (sample / samples) * TAU + ring * 0.07;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (Math.floor(sample / 5) % 2 !== 0) return parked(x, y, 0);
    return { x, y, z: 0, size: 0.9, shade: 0.6 + ring * 0.08, flow: 0, glyph: "#" };
  }

  // 36 the constitution ring.
  if (strand === 36) {
    const radius = 3.24 + (focused ? 0.16 : 0);
    const angle = TAU / 4 - (sample / samples) * TAU;
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      z: 0,
      size: 0.6,
      shade: 0.42,
      flow: 0,
      glyph: NUKE_PHRASE[sample % NUKE_PHRASE.length],
    };
  }

  // 37-39 the atomic orbital accent.
  if (strand < 40) {
    const orbit = strand - 37;
    const a = 3.55 + (focused ? 0.2 : 0);
    const b = 1.15 + orbit * 0.06;
    const tilt = -0.42 - orbit * 0.05;
    const angle = (sample / samples) * TAU + orbit * 0.7;
    const ex = Math.cos(angle) * a;
    const ey = Math.sin(angle) * b;
    const x = ex * Math.cos(tilt) - ey * Math.sin(tilt);
    const y = ex * Math.sin(tilt) + ey * Math.cos(tilt);
    if (sample % 2 !== 0) return parked(x, y, 0);
    const mark = sample % 10 === 0;
    return {
      x,
      y,
      z: 0.3,
      size: mark ? 0.95 : 0.62,
      shade: mark ? 0.85 : 0.5,
      flow: 0,
      glyph: mark ? "+" : "·",
    };
  }

  // 40-47 sparse evidence scatter around the mark.
  const seed = strand * 151 + sample;
  const angle = hashUnit(seed, 97) * TAU;
  const radius = 3.3 + hashUnit(seed, 101) * 1.1;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius * 0.94;
  if (sample % 11 !== 0) return parked(x, y, 0);
  return {
    x,
    y,
    z: (hashUnit(seed, 103) - 0.5) * 1.2,
    size: 0.6,
    shade: 0.28,
    flow: 0,
    glyph: pick("+·:", seed, 107),
  };
}

export const sampleReactor: MachineSampler = (strand, sample, _strands, samples, focused) =>
  reactorSample(strand, sample, samples, focused);
