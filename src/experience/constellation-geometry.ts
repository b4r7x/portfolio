// Pure, scrub-safe node geometry for the constellation machine, in the SAME
// object-space scale as glyph-machines.ts (reactor rIn/rOut). Verified in the
// prototype (.nuke/prototypes/2026-07-15-constellation): 31 nodes, FIELD →
// REGISTER (focused) → CONDENSE onto the reactor blade geometry, precursors
// leading the core. glyph-machines maps each node to organism texels and emits
// its glyph ring at `nodePos(...)`; `focused` produces REGISTER; the FIELD→
// trefoil CONDENSE is the existing cross-machine morph to `reactor` (do NOT
// bake CONDENSE here — see INTEGRATION-SPEC §2/§3).

import { CONSTELLATION_NODES, CONSTELLATION_CATEGORIES, type ConstellationCategory } from "./constellation-data";

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
function hashUnit(value: number, salt: number): number {
  let h = (Math.imul(value + 1, 0x45d9_f3b) + Math.imul(salt + 7, 0x9e37_79b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb_352d);
  h = Math.imul(h ^ (h >>> 15), 0x846c_a68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

// Matches sampleReactor: 3 blades at TAU/4 + b*TAU/3, wedge TAU/6, rIn/rOut.
const RIN = 0.92;
const ROUT = 2.42;
const BLADE_SPAN = TAU / 6;
const bladeCenter = (b: number): number => TAU / 4 + b * (TAU / 3);

const CENTROIDS: Record<ConstellationCategory, { x: number; y: number }> = {
  react: { x: -2.55, y: 0.35 },
  quality: { x: -0.35, y: 2.45 },
  release: { x: 2.35, y: 1.35 },
  guards: { x: 2.75, y: -0.95 },
  write: { x: 1.05, y: -2.45 },
  audit: { x: -1.75, y: -2.05 },
};

type Vec = { readonly x: number; readonly y: number };
export type ConstellationNodeKind = "hub" | "precursor" | "sat" | "node";

export type ConstellationGeoNode = {
  readonly name: string;
  readonly cat: ConstellationCategory;
  readonly kind: ConstellationNodeKind;
  readonly field: Vec;      // FIELD (unfocused resting)
  readonly centroid: Vec;   // cluster centroid (REGISTER pulls toward it)
  readonly trefoil: Vec;    // CONDENSE target on the reactor geometry
};

const catList = (cat: ConstellationCategory): number[] =>
  CONSTELLATION_NODES.map((n, i) => (n.cat === cat ? i : -1)).filter((i) => i >= 0);

function fieldPos(i: number): Vec {
  const s = CONSTELLATION_NODES[i];
  const c = CENTROIDS[s.cat];
  if (s.cat === "react") {
    if (s.hub) return c;
    if (s.sat) {
      const satIdx = CONSTELLATION_NODES.filter((n) => n.sat).findIndex((n) => n.name === s.name);
      const a = TAU / 4 + (satIdx / 7) * TAU;
      return { x: c.x + Math.cos(a) * 0.72, y: c.y + Math.sin(a) * 0.72 };
    }
    const extIdx = CONSTELLATION_NODES.filter((n) => n.cat === "react" && !n.sat && !n.hub).findIndex((n) => n.name === s.name);
    const a = Math.PI * (0.78 + extIdx * 0.28);
    return { x: c.x + Math.cos(a) * 1.18, y: c.y + Math.sin(a) * 1.18 };
  }
  const list = catList(s.cat);
  const k = list.indexOf(i);
  const a = k * 2.399963 + hashUnit(i, 3) * 0.5;
  const r = 0.28 + Math.sqrt((k + 0.5) / list.length) * 0.5 + hashUnit(i, 5) * 0.06;
  return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * 0.92 };
}

function trefoilTarget(i: number): Vec {
  const s = CONSTELLATION_NODES[i];
  if (s.precursor) {
    const pk = CONSTELLATION_NODES.filter((n) => n.precursor).findIndex((n) => n.name === s.name);
    if (pk === 0) return { x: 0, y: 0 };
    const a = TAU / 4 + (pk - 1) * (TAU / 2);
    return { x: Math.cos(a) * 0.42, y: Math.sin(a) * 0.42 };
  }
  const order = CONSTELLATION_NODES.filter((n) => !n.precursor).findIndex((n) => n.name === s.name);
  const blade = order % 3;
  const within = Math.floor(order / 3); // 0..9
  const rowU = within < 5 ? 0.34 : 0.72;
  const v = 0.12 + ((within % 5) / 4) * 0.76;
  const radius = RIN + rowU * (ROUT - RIN);
  const angle = bladeCenter(blade) - BLADE_SPAN / 2 + v * BLADE_SPAN;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export const CONSTELLATION_GEO: readonly ConstellationGeoNode[] = CONSTELLATION_NODES.map((s, i) => ({
  name: s.name,
  cat: s.cat,
  kind: s.hub ? "hub" : s.precursor ? "precursor" : s.sat ? "sat" : "node",
  field: fieldPos(i),
  centroid: CENTROIDS[s.cat],
  trefoil: trefoilTarget(i),
}));

export const CONSTELLATION_REGISTRY_LABELS = CONSTELLATION_CATEGORIES.map(
  (c) => ({ ...c, at: CENTROIDS[c.key] }),
);

// FIELD name-label layout, resolved once so no two label runs overlap at rest
// (jury: SECURITY-SURFACE-AUDIT printed over HANDOFF-READINESS etc.). Labels
// keep their side and x anchor; overlapping pairs are pushed apart along y,
// and runs are pushed off other nodes' ring/disc markers. Deterministic, so
// every texture bake sees the same layout.
export const CONSTELLATION_NAME_STEP = 0.09;

export type ConstellationLabel = { readonly x: number; readonly y: number };

const LABEL_GAP: Record<ConstellationNodeKind, number> = {
  hub: 0.34, precursor: 0.3, sat: 0.25, node: 0.25,
};
const MARKER_CLEAR: Record<ConstellationNodeKind, number> = {
  hub: 0.26, precursor: 0.2, sat: 0.16, node: 0.16,
};
const LABEL_CLEAR_Y = 0.17;
const LABEL_PAD_X = 0.06;

const FIELD_LABELS = CONSTELLATION_GEO.map((node, index) => {
  const width = node.name.length * CONSTELLATION_NAME_STEP;
  return {
    x: node.field.x >= 0
      ? node.field.x - LABEL_GAP[node.kind] - width
      : node.field.x + LABEL_GAP[node.kind],
    y: node.field.y + (node.kind === "hub" ? 0 : index % 2 === 0 ? 0.06 : -0.06),
    w: width,
  };
});

const labelsOverlapX = (a: { x: number; w: number }, b: { x: number; w: number }): boolean =>
  a.x < b.x + b.w + LABEL_PAD_X && b.x < a.x + a.w + LABEL_PAD_X;

// First push runs off other nodes' ring/disc markers (bounded: few conflicts).
for (let pass = 0; pass < 8; pass += 1) {
  let moved = false;
  for (const [i, label] of FIELD_LABELS.entries()) {
    for (const [j, other] of CONSTELLATION_GEO.entries()) {
      if (i === j) continue;
      const clear = MARKER_CLEAR[other.kind];
      if (other.field.x < label.x - clear || other.field.x > label.x + label.w + clear) continue;
      const dy = label.y - other.field.y;
      if (Math.abs(dy) >= clear) continue;
      label.y += (clear - Math.abs(dy) + 0.005) * (dy >= 0 ? 1 : -1);
      moved = true;
    }
  }
  if (!moved) break;
}

// Then a monotone downward sweep: in y order, each label sits at least
// LABEL_CLEAR_Y below every earlier label whose run it crosses in x. All
// pushes go one way, so this terminates with zero label-label overlap
// (the symmetric pair relaxation could oscillate and leave the long
// TEST-BEHAVIOR-NOT-IMPLEMENTATION run printed over its neighbours).
const sweepOrder = FIELD_LABELS.map((_, index) => index)
  .sort((a, b) => FIELD_LABELS[a].y - FIELD_LABELS[b].y || a - b);
for (const [k, index] of sweepOrder.entries()) {
  const label = FIELD_LABELS[index];
  for (const earlier of sweepOrder.slice(0, k)) {
    const placed = FIELD_LABELS[earlier];
    if (!labelsOverlapX(label, placed)) continue;
    label.y = Math.max(label.y, placed.y + LABEL_CLEAR_Y);
  }
}

export const CONSTELLATION_FIELD_LABELS: readonly ConstellationLabel[] =
  FIELD_LABELS.map(({ x, y }) => ({ x, y }));

// Dilated capsules around each FIELD glyph run; web edges (tethers, spokes,
// backbone, dust) inside one are parked so text never has lines through it.
const CAPSULE_PAD_X = 0.1;
const CAPSULE_R = 0.13;
const LABEL_CAPSULES = FIELD_LABELS.map((label) => ({
  x0: label.x - CAPSULE_PAD_X,
  x1: label.x + label.w + CAPSULE_PAD_X,
  y: label.y,
}));

export function insideLabelCapsule(x: number, y: number): boolean {
  for (const capsule of LABEL_CAPSULES) {
    if (x >= capsule.x0 && x <= capsule.x1 && Math.abs(y - capsule.y) < CAPSULE_R) return true;
  }
  return false;
}

// FIELD (focused=false) → REGISTER (focused=true) node position. CONDENSE is the
// organism's cross-machine morph to reactor; call with the reactor sample.
export function nodePos(node: ConstellationGeoNode, focused: boolean): Vec {
  if (!focused) return node.field;
  return { x: lerp(node.field.x, node.centroid.x, 0.72), y: lerp(node.field.y, node.centroid.y, 0.72) };
}

// DOCK interpolant (fig.01, 2026-07-16): REGISTER keeps the centroids ~2.4
// units apart, so fitting its bounding box into the 22rem frame leaves six
// faint clumps in vacuum. dockCondense pulls the layout toward the hub to
// ~45% spread: near a cluster the displacement is that cluster's own (locally
// constant, so rings/discs/spokes/label runs translate rigidly and the dock
// refit renders them ~2x larger), far from every cluster it decays to a
// uniform 45% compression (containment ring, dust). The organism applies it
// only when baking the focused constellation state — FIELD (journey) and the
// other machines never see it.
const DOCK_SPREAD = 0.45;
const DOCK_SIGMA_SQ = 1.2 * 1.2;
const DOCK_SELF_WEIGHT = 0.12;

export function dockCondense(x: number, y: number): Vec {
  let weight = DOCK_SELF_WEIGHT;
  let anchorX = x * DOCK_SELF_WEIGHT;
  let anchorY = y * DOCK_SELF_WEIGHT;
  for (const c of Object.values(CENTROIDS)) {
    const w = Math.exp(-((x - c.x) ** 2 + (y - c.y) ** 2) / DOCK_SIGMA_SQ);
    weight += w;
    anchorX += c.x * w;
    anchorY += c.y * w;
  }
  const pull = 1 - DOCK_SPREAD;
  return {
    x: x - (anchorX / weight) * pull,
    y: y - (anchorY / weight) * pull,
  };
}
