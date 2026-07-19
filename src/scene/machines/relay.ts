// The four project machines, sampled as pure functions on the organism's
// 48-strand x 128-sample grid. Each sample is one screen-aligned glyph quad:
// position, point-size class, ink shade, a flow lane for scroll/time drift,
// and the character itself. The same function feeds the position texture and
// the glyph-index texture, so silhouette and typography can never drift apart.

import type { MachineFlow, MachineSample, MachineSampler } from "./contract";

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
const TOKEN_CHARS = "+=<>/#:~";
const LANE_MIN = -3.6;
const LANE_SPAN = 5.8;
const RETURN_MAX = 1.55;
const RETURN_SPAN = 5.15;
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

function relaySample(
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

export const sampleRelay: MachineSampler = (strand, sample, _strands, samples) =>
  relaySample(strand, sample, samples);
