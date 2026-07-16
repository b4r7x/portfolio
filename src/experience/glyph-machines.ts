import {
  CONSTELLATION_FIELD_LABELS,
  CONSTELLATION_GEO,
  CONSTELLATION_NAME_STEP,
  CONSTELLATION_REGISTRY_LABELS,
  insideLabelCapsule,
  nodePos,
  type ConstellationGeoNode,
} from "./constellation-geometry";

const TAU = Math.PI * 2;

// The four project machines, sampled as pure functions on the organism's
// 48-strand x 128-sample grid. Each sample is one screen-aligned glyph quad:
// position, point-size class, ink shade, a flow lane for scroll/time drift,
// and the character itself. The same function feeds the position texture and
// the glyph-index texture, so silhouette and typography can never drift apart.

export type MachineKind = "diffraction" | "relay" | "reactor" | "constellation";

// 0 static / 1 lane drift +x / 2 return drift -x / 3 aperture vortex.
export type MachineFlow = 0 | 1 | 2 | 3;

export type MachineSample = {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly shade: number;
  readonly flow: MachineFlow;
  readonly glyph: string;
};

// Object-space lane extents; the shader wraps flowing glyphs inside these.
export const LANE_MIN = -3.6;
export const LANE_SPAN = 5.8;
export const RETURN_MAX = 1.55;
export const RETURN_SPAN = 5.15;

// w = flow * 1000 + shadeNinths * 100 + sizeTwentieths. shade 0 parks a
// sample: the point fragment shader multiplies it away entirely.
export function packMachineAux(flow: MachineFlow, shade: number, size: number): number {
  const shadeQ = Math.round(Math.min(1, Math.max(0, shade)) * 9);
  const sizeQ = Math.round(Math.min(4.95, Math.max(0, size)) * 20);
  return flow * 1000 + shadeQ * 100 + sizeQ;
}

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

function sampleAperture(
  strand: number,
  sample: number,
  strands: number,
  samples: number,
  focused: boolean,
): MachineSample {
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

/* ------------------------------------------------------------------ */
/* tiny-spec: three compiler lanes PLAN -> BUILD -> VALIDATE. Tokens   */
/* stream along the rails, a gate sits on the validate lane, and one   */
/* rejected token loops back through the return rail.                  */
/* ------------------------------------------------------------------ */

const TOKEN_CHARS = "+=<>/#:~";
const LANE_Y = [1.58, 0.04, -1.5] as const;
const LANE_LABELS = ["01/PLAN", "02/BUILD", "03/VALIDATE"] as const;
const LANE_MAX = LANE_MIN + LANE_SPAN;
const GATE_X = RETURN_MAX;
const RETURN_Y = -2.42;

function tokenX(lane: number, token: number): number {
  return LANE_MIN + 0.25 + hashUnit(lane * 31 + token, 41) * (LANE_SPAN - 0.5);
}

// One streamed token = a framed block with its character inside, a dark
// offset "side face", and a trailing dot; the rest of the cluster parks.
function tokenSample(
  lane: number,
  token: number,
  inCluster: number,
  x: number,
  glyph: string,
  bold: number,
  flow: MachineFlow,
): MachineSample {
  const y = LANE_Y[lane] + (hashUnit(lane * 89 + token, 43) - 0.5) * 0.05;
  if (inCluster === 0) {
    return { x, y, z: 0, size: bold, shade: 1, flow, glyph: "☐" };
  }
  if (inCluster === 1) {
    return { x, y, z: 0.02, size: bold * 0.6, shade: 1, flow, glyph };
  }
  if (inCluster === 2) {
    return { x: x + 0.06, y: y - 0.06, z: -0.1, size: bold, shade: 0.3, flow, glyph: "☐" };
  }
  if (inCluster === 3) {
    return { x: x - 0.26, y, z: 0, size: 0.55, shade: 0.3, flow, glyph: "·" };
  }
  return { ...parked(x, y, 0), flow };
}

function returnRailPoint(t: number): { x: number; y: number } {
  const drop = 0.6;
  const run = GATE_X - LANE_MIN;
  const rise = LANE_Y[0] - 0.3 - RETURN_Y;
  const total = drop + run + rise;
  const d = t * total;
  if (d < drop) return { x: GATE_X, y: LANE_Y[2] - 0.32 - d };
  if (d < drop + run) return { x: GATE_X - (d - drop), y: RETURN_Y };
  return { x: LANE_MIN, y: RETURN_Y + (d - drop - run) };
}

function sampleRelay(
  strand: number,
  sample: number,
  samples: number,
): MachineSample {
  // 0-2 lane labels with dotted leaders.
  if (strand < 3) {
    const label = LANE_LABELS[strand];
    const y = LANE_Y[strand] + 0.46;
    if (sample < label.length) {
      return {
        x: LANE_MIN + sample * 0.135,
        y,
        z: 0,
        size: 1.2,
        shade: 1,
        flow: 0,
        glyph: label[sample],
      };
    }
    const start = LANE_MIN + label.length * 0.135 + 0.2;
    const t = (sample - label.length) / (samples - label.length);
    if (sample % 2 !== 0) return parked(start, y, 0);
    return {
      x: start + t * (LANE_MAX - start),
      y,
      z: 0,
      size: 0.5,
      shade: 0.34,
      flow: 0,
      glyph: ".",
    };
  }

  // 3-5 chevron rails that drift along the lanes.
  if (strand < 6) {
    const lane = strand - 3;
    const t = sample / (samples - 1);
    const chevron = sample % 7 === 0;
    return {
      x: LANE_MIN + t * LANE_SPAN,
      y: LANE_Y[lane],
      z: 0,
      size: chevron ? 1 : 0.78,
      shade: chevron ? 0.85 : 0.62,
      flow: 1,
      glyph: chevron ? ">" : "-",
    };
  }

  // 6-11 tokens, two strands per lane.
  if (strand < 12) {
    const lane = Math.floor((strand - 6) / 2);
    const variant = (strand - 6) % 2;
    const token = Math.floor(sample / 8);
    const inCluster = sample % 8;
    const seed = lane * 977 + token * 7 + variant;
    if (variant === 1) {
      // Second stream per lane: half independent tokens, half welded as a
      // companion character onto the first stream's tokens.
      if (inCluster > 1) return { ...parked(tokenX(lane, token), LANE_Y[lane], 0), flow: 1 };
      if (token % 2 === 0) {
        const x = LANE_MIN + 0.55 + hashUnit(lane * 53 + token, 46) * (LANE_SPAN - 0.9);
        return tokenSample(lane, token + 40, inCluster, x, pick(TOKEN_CHARS, seed, 47), 1.7, 1);
      }
      if (token % 3 === 1) {
        return tokenSample(lane, token, inCluster, tokenX(lane, token) + 0.16, pick(TOKEN_CHARS, seed, 47), 1.7, 1);
      }
      return { ...parked(tokenX(lane, token), LANE_Y[lane], 0), flow: 1 };
    }
    return tokenSample(lane, token, inCluster, tokenX(lane, token), pick(TOKEN_CHARS, seed, 53), 2.1, 1);
  }

  // 12-13 the validate gate: a banded block of '='.
  if (strand < 14) {
    const column = (strand - 12) * 3 + (sample % 3);
    const row = Math.floor(sample / 3) % 22;
    return {
      x: GATE_X - 0.125 + column * 0.05,
      y: LANE_Y[2] - 0.4 + (row / 21) * 0.8,
      z: 0.05,
      size: 1.15,
      shade: 1,
      flow: 0,
      glyph: "=",
    };
  }

  // 14 the rejection arc that peels a token off the gate.
  if (strand === 14) {
    if (sample % 8 !== 0) return parked(GATE_X, LANE_Y[2] - 0.6, 0);
    const t = sample / (samples - 1);
    const angle = Math.PI * 0.5 * t;
    return {
      x: GATE_X - 0.35 + Math.cos(angle) * 0.35,
      y: LANE_Y[2] - 0.1 - Math.sin(angle) * (LANE_Y[2] - RETURN_Y - 0.1),
      z: 0,
      size: 1.25,
      shade: 0.8,
      flow: 0,
      glyph: "-",
    };
  }

  // 15-16 the return rail dots.
  if (strand < 17) {
    const offset = (strand - 15) * 0.5;
    const point = returnRailPoint((sample + offset) / samples);
    if (sample % 2 !== 0) return parked(point.x, point.y, 0);
    return { x: point.x, y: point.y, z: 0, size: 0.7, shade: 0.6, flow: 0, glyph: "·" };
  }

  // 17 rejected tokens travelling back to PLAN.
  if (strand === 17) {
    const token = Math.floor(sample / 32);
    const inCluster = sample % 32;
    if (token >= 3 || inCluster > 3) {
      return { ...parked(LANE_MIN + 1 + token, RETURN_Y, 0), flow: 2 };
    }
    const x = LANE_MIN + 0.6 + hashUnit(token, 59) * (RETURN_SPAN - 1.2);
    if (inCluster === 0) return { x, y: RETURN_Y, z: 0, size: 1.9, shade: 1, flow: 2, glyph: "☐" };
    if (inCluster === 1) return { x, y: RETURN_Y, z: 0.02, size: 1.2, shade: 1, flow: 2, glyph: "-" };
    if (inCluster === 2) {
      return { x: x + 0.06, y: RETURN_Y - 0.06, z: -0.1, size: 1.9, shade: 0.3, flow: 2, glyph: "☐" };
    }
    return { x: x + 0.26, y: RETURN_Y, z: 0, size: 0.5, shade: 0.2, flow: 2, glyph: "·" };
  }

  // 18 RETRY label plus direction arrows on the return rail.
  if (strand === 18) {
    const label = "RETRY";
    if (sample < label.length) {
      return {
        x: GATE_X - 1.35 + sample * 0.13,
        y: RETURN_Y - 0.34,
        z: 0,
        size: 0.95,
        shade: 0.55,
        flow: 0,
        glyph: label[sample],
      };
    }
    const arrow = sample - label.length;
    if (arrow % 12 !== 0 || arrow / 12 >= 10) return parked(GATE_X - 1.35, RETURN_Y - 0.34, 0);
    return {
      x: GATE_X - 0.4 - (arrow / 12) * 0.5,
      y: RETURN_Y + 0.17,
      z: 0,
      size: 0.7,
      shade: 0.45,
      flow: 0,
      glyph: "<",
    };
  }

  // 19-20 hand-off connectors between lane ends.
  if (strand < 21) {
    const link = strand - 19;
    const fromY = LANE_Y[link];
    const toY = LANE_Y[link + 1];
    const midY = (fromY + toY) / 2;
    const half = sample < samples / 2;
    const t = (sample % (samples / 2)) / (samples / 2 - 1);
    const x = half ? LANE_MAX : LANE_MIN;
    const y = half ? fromY + t * (midY - fromY) : midY + t * (toY - midY);
    if (sample % 2 !== 0) return parked(x, y, 0);
    return { x, y, z: 0, size: 0.5, shade: 0.42, flow: 0, glyph: "·" };
  }

  // 21-26 faint evidence dust above and between the lanes.
  if (strand < 27) {
    const seed = strand * 131 + sample;
    const x = LANE_MIN + hashUnit(seed, 61) * LANE_SPAN;
    const y = -2.1 + hashUnit(seed, 67) * 4.4;
    if (sample % 5 !== 0) return parked(x, y, 0);
    return {
      x,
      y,
      z: -0.6,
      size: 0.55,
      shade: 0.26,
      flow: 0,
      glyph: pick(":·.", seed, 71),
    };
  }

  // Spare strands park along the lanes so transitions stream through them.
  const lane = strand % 3;
  const t = sample / (samples - 1);
  return parked(LANE_MIN + t * LANE_SPAN, LANE_Y[lane], 0);
}

/* ------------------------------------------------------------------ */
/* nuke-skills: the radiation trefoil set in glyphs. Three filled      */
/* blades around a core, a dashed containment ring, an orbital accent  */
/* and the constitution spelled around the rim.                        */
/* ------------------------------------------------------------------ */

const BLADE_CHARS = "##++=/:·";
const BLADE_SPAN = TAU / 6;
const NUKE_PHRASE = "EVIDENCE/BEFORE/CONFIDENCE/";

function bladeCenter(blade: number): number {
  return TAU / 4 + blade * (TAU / 3);
}

function sampleReactor(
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

/* ------------------------------------------------------------------ */
/* agent-skills: the CONSTELLATION. 31 named skill nodes in 6 category */
/* clusters; the router hub spokes to its 7 satellites and the 3 audit */
/* precursors sit as filled discs. `focused` = REGISTER (clusters      */
/* tighten, node names hand off to category labels). The CONDENSE onto */
/* the trefoil is NOT baked here: the strand allocation is aligned to  */
/* sampleReactor (nodes→blade fill 0-23, precursors→core 27-32, labels */
/* →containment 33-36, spokes/dust→orbital+scatter 37-47) so the       */
/* organism's plain cross-machine morph condenses the field correctly. */
/* ------------------------------------------------------------------ */

// Non-precursor node → blade-fill strand, mirroring the geometry module's
// trefoil targets (blade = order % 3) so each node morphs into its own wedge.
const CONSTELLATION_STRAND_NODES: readonly (readonly number[])[] = (() => {
  const table: number[][] = Array.from({ length: 24 }, () => []);
  let order = 0;
  CONSTELLATION_GEO.forEach((node, index) => {
    if (node.kind === "precursor") return;
    const blade = order % 3;
    const within = Math.floor(order / 3);
    table[blade * 8 + (within % 8)].push(index);
    order += 1;
  });
  return table;
})();

const CONSTELLATION_PRECURSORS = CONSTELLATION_GEO
  .map((node, index) => (node.kind === "precursor" ? index : -1))
  .filter((index) => index >= 0);
const CONSTELLATION_SATS = CONSTELLATION_GEO
  .map((node, index) => (node.kind === "sat" ? index : -1))
  .filter((index) => index >= 0);
const CONSTELLATION_REACT_TOOLS = CONSTELLATION_GEO
  .map((node, index) => (node.kind === "node" && node.cat === "react" ? index : -1))
  .filter((index) => index >= 0);
const CONSTELLATION_HUB = CONSTELLATION_GEO.findIndex((node) => node.kind === "hub");

// Inter-cluster backbone (prototype `backbone()`): dotted centroid links,
// audit tying back to its lineage sources. Indexes into the registry labels.
const CONSTELLATION_BACKBONE = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [5, 1],
] as const;

const CONSTELLATION_RING_R = 0.11;
const CONSTELLATION_HUB_R = 0.2;

function constellationRing(
  node: ConstellationGeoNode,
  nodeIndex: number,
  i: number,
  focused: boolean,
): MachineSample {
  const p = nodePos(node, focused);
  // Focused = the tiny fig.01 frame; the rings carry the clump reading there.
  const lift = focused ? 1.2 : 1;
  if (node.kind === "hub") {
    // Double ring + center dot — the router.
    if (i === 0) return { x: p.x, y: p.y, z: 0.06, size: 1.3 * lift, shade: 1, flow: 0, glyph: "#" };
    if (i < 4) {
      const angle = ((i - 1) / 3) * TAU + 0.5;
      return {
        x: p.x + Math.cos(angle) * CONSTELLATION_HUB_R * 0.55,
        y: p.y + Math.sin(angle) * CONSTELLATION_HUB_R * 0.55,
        z: 0.04,
        size: 1 * lift,
        shade: 1,
        flow: 0,
        glyph: "·",
      };
    }
    const angle = ((i - 4) / 4) * TAU + 0.9;
    return {
      x: p.x + Math.cos(angle) * CONSTELLATION_HUB_R,
      y: p.y + Math.sin(angle) * CONSTELLATION_HUB_R,
      z: 0.04,
      size: 1.1 * lift,
      shade: 1,
      flow: 0,
      glyph: "+",
    };
  }
  const angle = (i / 8) * TAU + nodeIndex * 0.7;
  return {
    x: p.x + Math.cos(angle) * CONSTELLATION_RING_R,
    y: p.y + Math.sin(angle) * CONSTELLATION_RING_R,
    z: (hashUnit(nodeIndex * 8 + i, 61) - 0.5) * 0.1,
    size: (i % 4 === 0 ? 1.1 : 0.95) * lift,
    shade: 1,
    flow: 0,
    glyph: i % 4 === 0 ? "+" : "·",
  };
}

// The skill name on a baseline beside its node — FIELD only; REGISTER parks it
// and hands legibility to the category labels (same trick as LENS_NAMES).
// Placement comes from the geometry module's resolved layout, so no two label
// runs overlap at rest and edges know the capsules to stay out of.
function constellationName(
  node: ConstellationGeoNode,
  nodeIndex: number,
  i: number,
  focused: boolean,
): MachineSample {
  const name = node.name.toUpperCase();
  const label = CONSTELLATION_FIELD_LABELS[nodeIndex];
  const x = label.x + i * CONSTELLATION_NAME_STEP;
  if (focused || i >= name.length) return parked(x, label.y, 0);
  // Full ink: atlas glyphs at ~10px carry far less stroke coverage than the
  // prototype's crisp canvas text, so the prototype's 0.62 alpha reads as
  // dissolve here (parity finding 5.1, 2026-07-15).
  return {
    x,
    y: label.y,
    z: 0,
    size: node.kind === "hub" ? 1.1 : 1,
    shade: 1,
    flow: 0,
    glyph: name[i],
  };
}

// Dotted tether from the node toward its cluster centroid. Static (flow 0):
// the field's x extent leaves the lane-drift wrap window, which would
// teleport drifting dots across the machine.
function constellationTether(
  node: ConstellationGeoNode,
  i: number,
  focused: boolean,
): MachineSample {
  const p = nodePos(node, focused);
  const t = 0.14 + (i / 23) * 0.72;
  const x = p.x + (node.centroid.x - p.x) * t;
  const y = p.y + (node.centroid.y - p.y) * t;
  if (node.kind === "hub" || i % 2 !== 0) return parked(x, y, 0);
  if (!focused && insideLabelCapsule(x, y)) return parked(x, y, 0);
  return { x, y, z: -0.05, size: 0.6, shade: 0.2, flow: 0, glyph: "·" };
}

// Ordered concentric rings, not hash-scatter: the golden-angle spiral packed
// 200+ overlapping glyphs into the disc and read as an ink smudge (parity
// finding 5.3). Center + rings + a dense rim = the prototype's clean filled
// disc in glyph vocabulary.
const CONSTELLATION_DISC_RINGS_A = [
  { count: 1, radius: 0, size: 1 },
  { count: 8, radius: 0.055, size: 0.85 },
  { count: 16, radius: 0.105, size: 0.8 },
  { count: 24, radius: 0.145, size: 0.85 },
] as const;
const CONSTELLATION_DISC_RINGS_B = [
  { count: 24, radius: 0.145, size: 0.85 },
  { count: 16, radius: 0.08, size: 0.8 },
] as const;

function constellationDisc(
  node: ConstellationGeoNode,
  i: number,
  role: number,
  focused: boolean,
): MachineSample {
  const p = nodePos(node, focused);
  const rings = role === 0 ? CONSTELLATION_DISC_RINGS_A : CONSTELLATION_DISC_RINGS_B;
  let local = i;
  for (const [ringIndex, ring] of rings.entries()) {
    if (local >= ring.count) {
      local -= ring.count;
      continue;
    }
    const angle = (local / ring.count) * TAU + ringIndex * 0.35 + role * 0.13;
    return {
      x: p.x + Math.cos(angle) * ring.radius,
      y: p.y + Math.sin(angle) * ring.radius,
      z: 0.04,
      size: ring.size,
      shade: 1,
      flow: 0,
      glyph: "#",
    };
  }
  return parked(p.x, p.y, 0);
}

function sampleConstellation(
  strand: number,
  sample: number,
  samples: number,
  focused: boolean,
): MachineSample {
  // 0-23 the 28 non-precursor nodes, blade-aligned; one or two 64-sample node
  // runs per strand: 0-7 ring, 8-39 name baseline, 40-63 centroid tether.
  if (strand < 24) {
    const run = CONSTELLATION_STRAND_NODES[strand];
    const nodeIndex = run[sample < 64 ? 0 : 1];
    const local = sample % 64;
    if (nodeIndex === undefined) {
      const anchor = nodePos(CONSTELLATION_GEO[run[0]], focused);
      return parked(anchor.x, anchor.y, 0);
    }
    const node = CONSTELLATION_GEO[nodeIndex];
    if (local < 8) return constellationRing(node, nodeIndex, local, focused);
    if (local < 40) return constellationName(node, nodeIndex, local - 8, focused);
    return constellationTether(node, local - 40, focused);
  }

  // 24-26 the dotted inter-cluster backbone (morphs into blade outlines).
  if (strand < 27) {
    const linkOffset = (strand - 24) * 3;
    const linkSpan = Math.floor(samples / 3);
    const slot = Math.min(2, Math.floor(sample / linkSpan));
    const link = CONSTELLATION_BACKBONE[linkOffset + slot];
    const local = sample - slot * linkSpan;
    if (link === undefined) {
      const at = CONSTELLATION_REGISTRY_LABELS[0].at;
      return parked(at.x, at.y, 0);
    }
    const from = CONSTELLATION_REGISTRY_LABELS[link[0]].at;
    const to = CONSTELLATION_REGISTRY_LABELS[link[1]].at;
    const t = local / (linkSpan - 1);
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    if (local % 2 !== 0) return parked(x, y, 0);
    if (!focused && insideLabelCapsule(x, y)) return parked(x, y, 0);
    return { x, y, z: -0.08, size: 0.55, shade: 0.3, flow: 0, glyph: "·" };
  }

  // 27-32 the three precursor discs, two strands each (morph into the core so
  // the lineage leads the condensation). First strand of the pair also spells
  // the name (FIELD) and tethers to the audit centroid.
  if (strand < 33) {
    const pair = Math.floor((strand - 27) / 2);
    const role = (strand - 27) % 2;
    const node = CONSTELLATION_GEO[CONSTELLATION_PRECURSORS[pair]];
    if (role === 1) return constellationDisc(node, sample, 1, focused);
    if (sample < 80) return constellationDisc(node, sample, 0, focused);
    if (sample < 104) {
      const name = node.name.toUpperCase();
      const label = CONSTELLATION_FIELD_LABELS[CONSTELLATION_PRECURSORS[pair]];
      const i = sample - 80;
      const x = label.x + i * CONSTELLATION_NAME_STEP;
      if (focused || i >= name.length) return parked(x, label.y, 0);
      return { x, y: label.y, z: 0, size: 1, shade: 1, flow: 0, glyph: name[i] };
    }
    return constellationTether(node, sample - 104, focused);
  }

  // 33-35 the category registry labels — REGISTER only (morph into the dashed
  // containment rings). Two categories per strand.
  if (strand < 36) {
    const catIndex = (strand - 33) * 2 + (sample < 64 ? 0 : 1);
    const category = CONSTELLATION_REGISTRY_LABELS[catIndex];
    const text = `${category.label.toUpperCase()}/ ${category.count}`;
    const step = 0.12;
    const y = category.at.y + 0.62;
    const i = sample % 64;
    const x = category.at.x - (text.length * step) / 2 + i * step;
    if (!focused || i >= text.length) return parked(category.at.x, y, 0);
    return { x, y, z: 0.02, size: 1.3, shade: 1, flow: 0, glyph: text[i] };
  }

  // 36 containment dust ring (morphs into the constitution ring).
  if (strand === 36) {
    const angle = (sample / samples) * TAU;
    const x = Math.cos(angle) * 3.3;
    const y = Math.sin(angle) * 3.3 * 0.92;
    if (sample % 4 !== 0) return parked(x, y, 0);
    return { x, y, z: -0.2, size: 0.55, shade: 0.18, flow: 0, glyph: "·" };
  }

  // 37 hub → 7 satellites (dotted spokes), 38 hub → the 3 adjacent react
  // tools (fainter) — the router reads as a router.
  if (strand < 39) {
    const targets = strand === 37 ? CONSTELLATION_SATS : CONSTELLATION_REACT_TOOLS;
    const runSpan = Math.floor(samples / targets.length);
    const spoke = Math.min(targets.length - 1, Math.floor(sample / runSpan));
    const local = sample - spoke * runSpan;
    const hub = nodePos(CONSTELLATION_GEO[CONSTELLATION_HUB], focused);
    const target = nodePos(CONSTELLATION_GEO[targets[spoke]], focused);
    const t = 0.1 + (local / (runSpan - 1)) * 0.8;
    const x = hub.x + (target.x - hub.x) * t;
    const y = hub.y + (target.y - hub.y) * t;
    // Satellite spokes emit every sample — the hub-and-spoke routing is the
    // FIELD's whole argument and read as invisible at half density (parity
    // finding 5.2, 2026-07-15).
    const emitEvery = strand === 37 ? 1 : 2;
    if (local % emitEvery !== 0 || sample >= runSpan * targets.length) return parked(x, y, 0);
    if (!focused && insideLabelCapsule(x, y)) return parked(x, y, 0);
    return {
      x,
      y,
      z: -0.04,
      size: 0.6,
      shade: strand === 37 ? 0.45 : 0.28,
      flow: 0,
      glyph: "·",
    };
  }

  // 39-47 sparse evidence dust between the clusters (morphs into the
  // reactor's orbital accent and scatter).
  const seed = strand * 149 + sample;
  const angle = hashUnit(seed, 21) * TAU;
  const radius = 0.8 + hashUnit(seed, 27) * 2.8;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius * 0.92;
  if (sample % 9 !== 0) return parked(x, y, 0);
  if (!focused && insideLabelCapsule(x, y)) return parked(x, y, 0);
  return {
    x,
    y,
    z: (hashUnit(seed, 33) - 0.5) * 0.9,
    size: 0.55,
    shade: 0.2,
    flow: 0,
    glyph: pick("+·:", seed, 39),
  };
}

export function sampleMachine(
  kind: MachineKind,
  focused: boolean,
  strand: number,
  sample: number,
  strands: number,
  samples: number,
): MachineSample {
  switch (kind) {
    case "diffraction": return sampleAperture(strand, sample, strands, samples, focused);
    case "relay": return sampleRelay(strand, sample, samples);
    case "reactor": return sampleReactor(strand, sample, samples, focused);
    case "constellation": return sampleConstellation(strand, sample, samples, focused);
  }
}
