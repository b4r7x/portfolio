import {
  CONSTELLATION_FIELD_LABELS,
  CONSTELLATION_GEO,
  CONSTELLATION_NAME_STEP,
  CONSTELLATION_REGISTRY_LABELS,
  insideLabelCapsule,
  nodePos,
  type ConstellationGeoNode,
} from "../constellation/geometry";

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

function constellationSample(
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

export const sampleConstellation: MachineSampler = (strand, sample, _strands, samples, focused) =>
  constellationSample(strand, sample, samples, focused);
