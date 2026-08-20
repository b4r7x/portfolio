const TAU = Math.PI * 2;

// Sedno: the decision spine. One vertical log, written solid down to where
// the human left off and dotted below it; every decision is a fork whose
// rejected alternatives branch off and die in a struck box while the chosen
// path stays the trunk. Tickets hang on the trunk, one current at a time.
// Sampled as a pure function on the organism's 48-strand x 128-sample grid,
// same contract as the other four machines.

import type { MachineSample, MachineSampler } from "./contract";
import { hashUnit } from "../deterministic-hash";
import { parked, pick } from "./sample-primitives";

/* ------------------------------------------------------------------ */
const SEDNO_PHRASE = "DECIDE/CUT/RUN/RESUME/";
const SPINE_TOP = 2.7;
const SPINE_BOTTOM = -2.95;
const TICKET_COUNT = 11;
const CURSOR_TICKET = 7;
const RAIL_X = -3.45;
const LABEL_X = 0.42;
const RESUME_X = 0.9;
const LABEL_STEP = 0.135;

function forkY(fork: number): number {
  return 1.9 - fork;
}

// One ticket above the first fork, then two in every gap below a fork.
function ticketY(ticket: number): number {
  if (ticket === 0) return 2.45;
  const pair = Math.floor((ticket - 1) / 2);
  return forkY(pair) - 0.45 - ((ticket - 1) % 2) * 0.27;
}

const CURSOR_Y = ticketY(CURSOR_TICKET);

function sednoSample(
  strand: number,
  sample: number,
  samples: number,
  focused: boolean,
): MachineSample {
  const spread = focused ? 1.15 : 1;
  const lift = focused ? 1.15 : 1;

  // 0 the written log: a solid trunk from the top down to the cursor.
  if (strand === 0) {
    const t = sample / (samples - 1);
    return {
      x: 0,
      y: SPINE_TOP - t * (SPINE_TOP - CURSOR_Y),
      z: 0,
      size: 0.78,
      shade: 0.62,
      flow: 0,
      glyph: "|",
    };
  }

  // 1 the unwritten remainder: a dotted trunk below the cursor.
  if (strand === 1) {
    const t = sample / (samples - 1);
    const y = CURSOR_Y - t * (CURSOR_Y - SPINE_BOTTOM);
    if (sample % 6 !== 0) return parked(0, y, 0);
    return { x: 0, y, z: 0, size: 0.6, shade: 0.3, flow: 0, glyph: "·" };
  }

  // 2-3 tickets on the trunk, eight samples per ticket: 2 frames and
  // ghosts, 3 the fill and the cursor.
  if (strand < 4) {
    const ticket = Math.floor(sample / 8);
    const inCluster = sample % 8;
    if (ticket >= TICKET_COUNT) return parked(0, SPINE_BOTTOM, 0);
    const y = ticketY(ticket);
    const done = ticket < CURSOR_TICKET;
    const current = ticket === CURSOR_TICKET;
    const bold = (current ? 2.1 : 1.7) * lift;
    if (strand === 2) {
      if (inCluster === 0) {
        return { x: 0, y, z: 0.02, size: bold, shade: done ? 0.9 : current ? 1 : 0.45, flow: 0, glyph: "☐" };
      }
      if (inCluster === 1) {
        return { x: 0.06, y: y - 0.06, z: -0.1, size: bold, shade: current ? 0.3 : 0.2, flow: 0, glyph: "☐" };
      }
      return parked(0, y, 0);
    }
    if (inCluster === 0 && done) return { x: 0, y, z: 0.04, size: lift, shade: 1, flow: 0, glyph: "#" };
    if (inCluster === 0 && current) return { x: 0, y, z: 0.04, size: 1.2 * lift, shade: 1, flow: 0, glyph: "_" };
    if (inCluster === 1 && current) return { x: -0.36, y, z: 0.04, size: 1.2 * lift, shade: 1, flow: 0, glyph: ">" };
    return parked(0, y, 0);
  }

  // 4-13 rejected alternatives: one dotted rib per fork side, dying in a
  // struck box. One side per fork is guaranteed; the hash drops some of
  // the others so forks carry one or two.
  if (strand < 14) {
    const fork = Math.floor((strand - 4) / 2);
    const side = (strand - 4) % 2;
    const dir = side === 0 ? -1 : 1;
    const y0 = forkY(fork);
    const seed = fork * 2 + side;
    if (side !== fork % 2 && hashUnit(seed, 31) < 0.4) return parked(0, y0, 0);
    const tipX = dir * (1.5 + hashUnit(seed, 37)) * spread;
    const tipY = y0 - 0.1 - hashUnit(seed, 41) * 0.14;
    if (sample < 96) {
      const t = sample / 95;
      const x = tipX * t;
      const y = y0 + (tipY - y0) * t;
      if (sample % 3 !== 0 || sample < 3) return parked(x, y, 0);
      return { x, y, z: -0.05, size: 0.6, shade: 0.32, flow: 0, glyph: "·" };
    }
    const boxX = tipX + dir * 0.14;
    const local = sample - 96;
    if (local === 0) return { x: boxX, y: tipY, z: 0, size: 1.7, shade: 0.55, flow: 0, glyph: "☐" };
    if (local === 1) return { x: boxX, y: tipY, z: 0.02, size: 1.1, shade: 0.8, flow: 0, glyph: "/" };
    if (local === 2) return { x: boxX, y: tipY, z: 0.02, size: 1.1, shade: 0.8, flow: 0, glyph: "\\" };
    if (local === 3) return { x: boxX + 0.06, y: tipY - 0.06, z: -0.1, size: 1.7, shade: 0.22, flow: 0, glyph: "☐" };
    return parked(boxX, tipY, 0);
  }

  // 14-18 decision marks: a small ring of glyphs on each fork.
  if (strand < 19) {
    const fork = strand - 14;
    const y0 = forkY(fork);
    if (sample >= 12) return parked(0, y0, 0);
    const angle = (sample / 12) * TAU + fork * 0.4;
    const radius = 0.17 * lift;
    const mark = sample % 3 === 0;
    return {
      x: Math.cos(angle) * radius,
      y: y0 + Math.sin(angle) * radius,
      z: 0.06,
      size: mark ? 0.85 : 0.6,
      shade: mark ? 0.95 : 0.6,
      flow: 0,
      glyph: mark ? "+" : "·",
    };
  }

  // 19 the phrase rail in the left gutter: every 6th sample prints, so the
  // 128-sample strand carries exactly one full phrase and ends on its "/".
  if (strand === 19) {
    const t = sample / (samples - 1);
    const y = SPINE_TOP - t * (SPINE_TOP - SPINE_BOTTOM);
    if (sample % 6 !== 0) return parked(RAIL_X, y, 0);
    return {
      x: RAIL_X,
      y,
      z: 0,
      size: 0.6,
      shade: 0.42,
      flow: 0,
      glyph: SEDNO_PHRASE[(sample / 6) % SEDNO_PHRASE.length],
    };
  }

  // 20 the two file labels that bound the log — FIELD only; the fig.01
  // frame parks them and hands legibility to the silhouette.
  if (strand === 20) {
    const top = sample < 10;
    const label = top ? "CONTEXT.MD" : "LOG.MD";
    const i = top ? sample : sample - 10;
    const y = top ? SPINE_TOP + 0.22 : SPINE_BOTTOM - 0.05;
    if (focused || i >= label.length) return parked(LABEL_X, y, 0);
    return { x: LABEL_X + i * LABEL_STEP, y, z: 0, size: 1, shade: 1, flow: 0, glyph: label[i] };
  }

  // 21-22 the plan header: a banded block of '=' capping the trunk.
  if (strand < 23) {
    const column = (strand - 21) * 4 + (sample % 4);
    const row = Math.floor(sample / 4);
    const x = -0.175 + column * 0.05;
    if (row >= 5) return parked(x, SPINE_TOP + 0.12, 0);
    return { x, y: SPINE_TOP + 0.12 + row * 0.045, z: 0.05, size: 1.15, shade: 1, flow: 0, glyph: "=" };
  }

  // 23 the resume marker beside the current ticket.
  if (strand === 23) {
    const label = "RESUME";
    if (sample < 2) {
      return { x: LABEL_X + sample * 0.18, y: CURSOR_Y, z: 0, size: 0.9, shade: 0.7, flow: 0, glyph: "<" };
    }
    const i = sample - 2;
    if (i >= label.length) return parked(RESUME_X, CURSOR_Y, 0);
    return { x: RESUME_X + i * LABEL_STEP, y: CURSOR_Y, z: 0, size: 0.95, shade: 0.55, flow: 0, glyph: label[i] };
  }

  // 24-39 spare strands park along the trunk so transitions stream through.
  if (strand < 40) {
    const t = sample / (samples - 1);
    return parked(0, SPINE_TOP - t * (SPINE_TOP - SPINE_BOTTOM), 0);
  }

  // 40-47 sparse evidence dust around the ledger, clear of the trunk.
  const seed = strand * 157 + sample;
  const x = -3 + hashUnit(seed, 97) * 6;
  const y = -3.2 + hashUnit(seed, 101) * 6.5;
  if (sample % 11 !== 0 || Math.abs(x) < 0.5) return parked(x, y, 0);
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

export const sampleSedno: MachineSampler = (strand, sample, _strands, samples, focused) =>
  sednoSample(strand, sample, samples, focused);
