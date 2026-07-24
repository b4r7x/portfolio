// Pure, scrub-safe node geometry for the constellation machine, in the SAME
// object-space scale as glyph-machines.ts (reactor rIn/rOut). Verified in the
// prototype (.nuke/prototypes/2026-07-15-constellation): 31 nodes, FIELD →
// REGISTER (focused) → CONDENSE onto the reactor blade geometry, precursors
// leading the core. glyph-machines maps each node to organism texels and emits
// its glyph ring at `nodePos(...)`; `focused` produces REGISTER; the FIELD→
// trefoil CONDENSE is the existing cross-machine morph to `reactor` (do NOT
// bake CONDENSE here — see INTEGRATION-SPEC §2/§3).

import {
  CONSTELLATION_NODES,
  CONSTELLATION_CATEGORIES,
  CONSTELLATION_CENTROIDS,
  type ConstellationCategory,
  type ConstellationRole,
} from "./data";
import { createConstellationLabels, CONSTELLATION_NAME_STEP } from "./labels";
import { dockCondense } from "./dock";
import { hashUnit } from "../deterministic-hash";

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// Matches sampleReactor: 3 blades at TAU/4 + b*TAU/3, wedge TAU/6, rIn/rOut.
const RIN = 0.92;
const ROUT = 2.42;
const BLADE_SPAN = TAU / 6;
const bladeCenter = (b: number): number => TAU / 4 + b * (TAU / 3);

type Vec = { readonly x: number; readonly y: number };

export type ConstellationGeoNode = {
  readonly name: string;
  readonly cat: ConstellationCategory;
  readonly kind: ConstellationRole;
  readonly field: Vec;
  readonly centroid: Vec;
  readonly trefoil: Vec;
};

const catList = (cat: ConstellationCategory): number[] =>
  CONSTELLATION_NODES.map((n, i) => (n.cat === cat ? i : -1)).filter((i) => i >= 0);

function fieldPos(i: number): Vec {
  const s = CONSTELLATION_NODES[i];
  const c = CONSTELLATION_CENTROIDS[s.cat];
  if (s.cat === "react") {
    if (s.role === "hub") return c;
    if (s.role === "sat") {
      const satIdx = CONSTELLATION_NODES.filter((n) => n.role === "sat").findIndex((n) => n.name === s.name);
      const a = TAU / 4 + (satIdx / 7) * TAU;
      return { x: c.x + Math.cos(a) * 0.72, y: c.y + Math.sin(a) * 0.72 };
    }
    const extIdx = CONSTELLATION_NODES.filter((n) => n.cat === "react" && n.role === "node").findIndex((n) => n.name === s.name);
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
  if (s.role === "precursor") {
    const pk = CONSTELLATION_NODES.filter((n) => n.role === "precursor").findIndex((n) => n.name === s.name);
    if (pk === 0) return { x: 0, y: 0 };
    const a = TAU / 4 + (pk - 1) * (TAU / 2);
    return { x: Math.cos(a) * 0.42, y: Math.sin(a) * 0.42 };
  }
  const order = CONSTELLATION_NODES.filter((n) => n.role !== "precursor").findIndex((n) => n.name === s.name);
  const blade = order % 3;
  const within = Math.floor(order / 3);
  const rowU = within < 5 ? 0.34 : 0.72;
  const v = 0.12 + ((within % 5) / 4) * 0.76;
  const radius = RIN + rowU * (ROUT - RIN);
  const angle = bladeCenter(blade) - BLADE_SPAN / 2 + v * BLADE_SPAN;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export const CONSTELLATION_GEO: readonly ConstellationGeoNode[] = CONSTELLATION_NODES.map((s, i) => ({
  name: s.name,
  cat: s.cat,
  kind: s.role,
  field: fieldPos(i),
  centroid: CONSTELLATION_CENTROIDS[s.cat],
  trefoil: trefoilTarget(i),
}));

export const CONSTELLATION_REGISTRY_LABELS = CONSTELLATION_CATEGORIES.map(
  (c) => ({ ...c, at: CONSTELLATION_CENTROIDS[c.key] }),
);

const constellationLabels = createConstellationLabels(CONSTELLATION_GEO);
export const CONSTELLATION_FIELD_LABELS = constellationLabels.fieldLabels;
export const insideLabelCapsule = constellationLabels.insideLabelCapsule;
export { CONSTELLATION_NAME_STEP };

// FIELD (focused=false) → REGISTER (focused=true) node position. CONDENSE is the
// organism's cross-machine morph to reactor; call with the reactor sample.
export function nodePos(node: ConstellationGeoNode, focused: boolean): Vec {
  if (!focused) return node.field;
  return { x: lerp(node.field.x, node.centroid.x, 0.72), y: lerp(node.field.y, node.centroid.y, 0.72) };
}

export { dockCondense };
