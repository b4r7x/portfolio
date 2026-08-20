import { PROJECTS, type ProjectVisualKind } from "../../../shared/projects";
import type { MaterialPreviewMode } from "../../../shared/material-preview";
import { expandVisualStateValues } from "../layout";
import { VISUAL_MANIFEST } from "../visual-state-manifest";

export const VISUAL_LAYOUT = VISUAL_MANIFEST.layout;
export const { journeyStateCount: JOURNEY_STATE_COUNT, stateCount: STATE_COUNT } = VISUAL_LAYOUT;

export type MaterialProfile = {
  readonly surface: number;
  readonly wire: number;
  readonly points: number;
  readonly glyphs: number;
  readonly dissolve: number;
};

export const MATERIAL_PREVIEW_PROFILES = {
  solid: { surface: 1, wire: 0.08, points: 0.04, glyphs: 0, dissolve: 0 },
  wire: { surface: 0.02, wire: 1, points: 0.08, glyphs: 0, dissolve: 0 },
  points: { surface: 0, wire: 0.08, points: 1, glyphs: 0, dissolve: 0 },
  glyphs: { surface: 0, wire: 0.06, points: 1, glyphs: 1, dissolve: 0.02 },
} as const satisfies Readonly<Record<MaterialPreviewMode, MaterialProfile>>;

export type ThreadState = {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotationX: number;
  readonly rotationY: number;
  readonly rotationZ: number;
  readonly cameraZ: number;
  readonly cameraFov: number;
  readonly inverted: boolean;
  readonly material: MaterialProfile;
};

const REFERENCE_STATES = [
  {
    x: 0.35,
    y: 0.08,
    scale: 1.18,
    rotationX: -0.18,
    rotationY: 0.28,
    rotationZ: -0.08,
    cameraZ: 10.6,
    cameraFov: 33,
    inverted: false,
    material: { surface: 0.22, wire: 0.62, points: 0.94, glyphs: 1, dissolve: 0 },
  },
  {
    x: 1.08,
    y: 0,
    scale: 0.7,
    rotationX: 0.08,
    rotationY: -0.16,
    rotationZ: 0.03,
    cameraZ: 10.8,
    cameraFov: 34,
    inverted: true,
    material: { surface: 0.34, wire: 0.42, points: 0.12, glyphs: 0.08, dissolve: 0 },
  },
  {
    x: 0.58,
    y: 0,
    scale: 0.94,
    rotationX: 0.42,
    rotationY: -0.32,
    rotationZ: -0.12,
    cameraZ: 10.4,
    cameraFov: 32,
    inverted: false,
    material: { surface: 0.04, wire: 1, points: 0.18, glyphs: 0.12, dissolve: 0 },
  },
  {
    x: 1.45,
    y: 0.05,
    scale: 0.76,
    rotationX: -0.16,
    rotationY: 0.38,
    rotationZ: 0.06,
    cameraZ: 10.7,
    cameraFov: 34,
    inverted: true,
    material: { surface: 0.06, wire: 0.2, points: 0.72, glyphs: 0.58, dissolve: 0.03 },
  },
  {
    x: 2.2,
    y: 0.05,
    scale: 0.92,
    rotationX: -0.05,
    rotationY: -0.12,
    rotationZ: 0.02,
    cameraZ: 10.6,
    cameraFov: 33,
    inverted: true,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: -1.15,
    y: 0.3,
    scale: 0.9,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    cameraZ: 10.6,
    cameraFov: 33,
    inverted: false,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: -2.25,
    y: 0,
    scale: 0.9,
    rotationX: -0.05,
    rotationY: -0.1,
    rotationZ: 0,
    cameraZ: 10.5,
    cameraFov: 33,
    inverted: true,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: 0.4,
    y: 0.05,
    scale: 1.08,
    rotationX: 0,
    rotationY: -0.12,
    rotationZ: 0,
    cameraZ: 10.7,
    cameraFov: 34,
    inverted: false,
    material: { surface: 0, wire: 0.12, points: 1, glyphs: 1, dissolve: 0.46 },
  },
  {
    x: 2.72,
    y: 1.55,
    scale: 0.3,
    rotationX: -0.04,
    rotationY: -0.08,
    rotationZ: 0.02,
    cameraZ: 13,
    cameraFov: 33,
    inverted: false,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: 3,
    y: 1.62,
    scale: 0.46,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    cameraZ: 13,
    cameraFov: 33,
    inverted: false,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: 2.72,
    y: 1.55,
    scale: 0.38,
    rotationX: -0.04,
    rotationY: 0.08,
    rotationZ: 0,
    cameraZ: 13,
    cameraFov: 33,
    inverted: false,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: 2.2,
    y: 0.05,
    scale: 0.88,
    rotationX: -0.06,
    rotationY: 0.12,
    rotationZ: 0.02,
    cameraZ: 10.6,
    cameraFov: 33,
    inverted: true,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: 2.72,
    y: 1.55,
    scale: 0.42,
    rotationX: -0.04,
    rotationY: 0.06,
    rotationZ: 0,
    cameraZ: 13,
    cameraFov: 33,
    inverted: false,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: 2.2,
    y: 0.05,
    scale: 0.9,
    rotationX: -0.05,
    rotationY: 0.1,
    rotationZ: 0,
    cameraZ: 10.6,
    cameraFov: 33,
    inverted: true,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
  {
    x: 2.72,
    y: 1.55,
    scale: 0.42,
    rotationX: -0.04,
    rotationY: 0.05,
    rotationZ: 0,
    cameraZ: 13,
    cameraFov: 33,
    inverted: false,
    material: { surface: 0, wire: 0, points: 1, glyphs: 1, dissolve: 0 },
  },
] as const satisfies readonly ThreadState[];

export const STATES = expandVisualStateValues(
  REFERENCE_STATES,
  VISUAL_MANIFEST.referenceStateIndices,
);
// Mobile accent (2026-08-17, user-directed "the 3D takes the section over"):
// at phone width the organism carried its desktop density under the copy and
// became the subject of every landing beat — worst on the instrument beat,
// where the locked POINTS preview printed a solid white mass across the lower
// third. Every journey state BETWEEN the deer intro and the contact ending
// damps to an accent: a smaller footprint, a narrower surviving rank window
// (the material thresholds ARE the strand count), and less material alpha.
// The two deer beats are excluded — there the organism is the picture itself,
// not the accompaniment.
export const MOBILE_ACCENT_STATES: readonly number[] = Array.from(
  { length: VISUAL_LAYOUT.contactState - 1 },
  (_, offset) => offset + 1,
);
// Only the two pure-texture channels thin. A wire strand and a circle sprite
// carry nothing but tone, and overlapping circles fill in to one mass long
// before anything else does — that is what made the locked POINTS preview a
// solid white disc. A glyph sprite carries a CHARACTER: dropping a third of a
// machine's glyph rows turns its labels into noise, so glyph-dominant
// material keeps every sprite and pays for the accent in footprint and alpha.
export const MOBILE_ACCENT_WIRE_DENSITY = 0.62;
export const MOBILE_ACCENT_CIRCLE_DENSITY = 0.3;
export const MOBILE_ACCENT_OPACITY = 0.74;
// Fraction of the sprite the circle DISC spans on a phone (2026-08-17, second
// rejection of the POINTS preview). The disc is the one mark whose size never
// followed the object: the sprite is a CSS-constant size on both breakpoints,
// but the phone draws the organism about 250px across where the desktop draws
// it at 840. The lattice pitch shrinks with the footprint and the disc does
// not, so neighbours overlap three deep and the cloud composites to one soft
// white mass — thinning the count and the alpha only dims that mass, it never
// separates it back into marks. A fraction of the sprite restores the desktop
// disc-to-object ratio while the glyph mark, the only one that has to stay
// legible, keeps the whole sprite.
export const MOBILE_CIRCLE_SPREAD = 0.5;
// The footprint lever multiplies the FITTED scale in placement.ts, never the
// base scale here: on a clearance-fitted beat the band fit divides by an
// envelope derived from that same base, so a factor folded in ahead of it is
// solved straight back out (2026-08-17 — the work index kept its full-band
// mass while about and instrument only escaped by saturating the fill window).
export const MOBILE_ACCENT_SCALE = 0.74;
export const MOBILE_SCALES = VISUAL_MANIFEST.mobileScales;
export const MOBILE_Y_OFFSETS = VISUAL_MANIFEST.mobileYOffsets;
export const TRANSITION_STRENGTHS = VISUAL_MANIFEST.transitionStrengths;

export const VISUAL_KIND_STATES = {
  diffraction: VISUAL_MANIFEST.statesForKind("diffraction"),
  relay: VISUAL_MANIFEST.statesForKind("relay"),
  reactor: VISUAL_MANIFEST.statesForKind("reactor"),
  constellation: VISUAL_MANIFEST.statesForKind("constellation"),
  sedno: VISUAL_MANIFEST.statesForKind("sedno"),
} satisfies Readonly<Record<ProjectVisualKind, readonly number[]>>;

export const REACTOR_JOURNEY_STATES = PROJECTS.flatMap((project, projectIndex) => (
  project.visual.kind === "reactor" ? [VISUAL_LAYOUT.journeyState(projectIndex)] : []
));

export const CASE_MACHINE_BRIGHT = 0.95;
export const CASE_DOCK_FIT = 0.76;
export const CASE_MOBILE_FILL = 1.1;
// Seats WHOLE inside the band (2026-08-17): the 2026-07-27 overfill hung the
// machine past the fold and made it the loudest thing on the beat. The accent
// contain-fits its reserved band with a hair of air on the fitted axis, so the
// pose can no longer reach the copy above it.
export const JOURNEY_MOBILE_FILL = 0.92;
export const WORK_INDEX_BAND_GAP_PX = 23;
export const LOOM_X_CONTAIN = 0.58;
export const LOOM_X_CONTAIN_MIN = 375;
export const LOOM_X_CONTAIN_REF = 390;
