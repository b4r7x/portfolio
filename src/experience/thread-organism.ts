import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DataArrayTexture,
  DoubleSide,
  Euler,
  FloatType,
  GLSL3,
  Group,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  NoColorSpace,
  Points,
  PointsMaterial,
  Quaternion,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type PerspectiveCamera,
} from "three";
import { dockCondense } from "./constellation-geometry";
import { PROJECTS, type ProjectVisualKind } from "./data";
import {
  LANE_MIN,
  LANE_SPAN,
  RETURN_MAX,
  RETURN_SPAN,
  packMachineAux,
  sampleMachine,
  type MachineKind,
} from "./glyph-machines";
import { clamp, smooth } from "./math";
import { measureWorkStage } from "./work-stage";
import {
  createVisualStateManifest,
  expandVisualStateValues,
} from "./visual-state-layout";

const VISUAL_MANIFEST = createVisualStateManifest(PROJECTS);
const VISUAL_LAYOUT = VISUAL_MANIFEST.layout;
const { journeyStateCount: JOURNEY_STATE_COUNT, stateCount: STATE_COUNT } = VISUAL_LAYOUT;
const TAU = Math.PI * 2;
const ATLAS_COLUMNS = 8;
const ATLAS_ROWS = 8;
const GLYPHS = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  ..."0123456789",
  " ", "[", "]", "{", "}", "<", ">", "(", ")", "/", "\\",
  "*", "+", "-", "_", "|", "=", ":", ".", "#", "☐", ",", ";",
  "!", "&", "·", "~", "%",
] as const;

// Reference states that render as project machines instead of ribbon forms.
const MACHINE_REFERENCE_STATES: ReadonlyMap<number, { kind: MachineKind; focused: boolean }> =
  new Map([
    [4, { kind: "diffraction", focused: false }],
    [5, { kind: "relay", focused: false }],
    [6, { kind: "reactor", focused: false }],
    [8, { kind: "diffraction", focused: true }],
    [9, { kind: "relay", focused: true }],
    [10, { kind: "reactor", focused: true }],
    // 2026-07-15 (constellation integration): agent-skills, journey + case.
    // Unfocused = the FIELD, focused = REGISTER (tightened clusters, category
    // labels) — the fig.01 case instrument.
    [11, { kind: "constellation", focused: false }],
    [12, { kind: "constellation", focused: true }],
  ]);

const DEFAULT_AUX = packMachineAux(0, 1, 1);

// Case machine (task #2/#3): at settle with the hero in view it densifies into
// the fig.01 frame as a bright, compact instrument (BRIGHT) and stays docked
// there for the whole case scroll — the frame carries it out of view with the
// rest of the hero (2026-07-16: the dock→fullscreen expand is retired; the 2D
// ambient layer is the case's background). Everything is a pure function of
// progress + the live frame rect, so scrubbing back reverses it exactly.
const CASE_MACHINE_BRIGHT = 0.95;
// Docked, the machine's rendered footprint fills this fraction of the fig.01
// frame (glyph sprites and drift extend past sampled centres — the inset
// keeps them inside the hairline).
const CASE_DOCK_FIT = 0.76;
// Mobile case anchor (W2, 2026-07-16, supersedes the M4 watermark): ≤52rem
// shows the fig.01 frame as a full-width band under the case hero copy, so
// the machine docks there through the same measured caseDockPose as desktop
// and rides out of view with the hero. caseMobilePose (viewport contain-fit
// at this fill) remains only as the fallback while the frame is unmeasurable.
const CASE_MOBILE_FILL = 1.1;
// Journey machines on mobile (W2): each project section reserves a stage band
// (.project__stage) below its copy strata and the machine contain-fits that
// band. Exact fit, no over-fill: the wide machines carry bright structure to
// their extent edges (relay lane labels, constellation name runs) — 1.12
// clipped "01/PLAN" to "1/PLAN" at 390 (shots-w2 evidence).
const JOURNEY_MOBILE_FILL = 1;

const STATE_PHRASES = VISUAL_MANIFEST.phrases;

const GLYPH_INDEX = new Map(GLYPHS.map((glyph, index) => [glyph, index]));

type Position = readonly [number, number, number];

type MaterialProfile = {
  readonly surface: number;
  readonly wire: number;
  readonly points: number;
  readonly glyphs: number;
  readonly dissolve: number;
};

export type MaterialPreviewMode = "solid" | "wire" | "points" | "glyphs";

const MATERIAL_PREVIEW_PROFILES = {
  solid: { surface: 1, wire: 0.08, points: 0.04, glyphs: 0, dissolve: 0 },
  wire: { surface: 0.02, wire: 1, points: 0.08, glyphs: 0, dissolve: 0 },
  points: { surface: 0, wire: 0.08, points: 1, glyphs: 0, dissolve: 0 },
  glyphs: { surface: 0, wire: 0.06, points: 1, glyphs: 1, dissolve: 0.02 },
} as const satisfies Readonly<Record<MaterialPreviewMode, MaterialProfile>>;

type ThreadState = {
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
  // 2026-07-16 (awwwards elevation #1): work-index anchor 0.68 -> 1.45. At
  // 0.68 the orbit's left fringe crossed the ledger cap min(36rem, 42vw) and
  // parked dark glyphs under the dark-on-paper statuses at 1280/1440 (same-tone
  // hard-no). 1.45 clears the cap by ~47-50px at both widths; the mobile pose
  // rides the same value through the 0.42 damp (verified at 390x844).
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
  // 2026-07-15 (4th project): nuke-skills moved from row 3 (odd, copy left)
  // to row 4 (even, copy right), so its journey machine mirrors to the left
  // side (x 2.25 -> -2.25, rotationY flipped) to keep the side alternation.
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
  // Case reference states 8/9/10: the project machine settles into the reserved
  // fig.01 instrument frame (upper-right of the case hero) as a compact, dense
  // object. The journey→case travel lerps from the work-index preview anchor
  // (states 4/5/6) into this placement; tuned against the fig.01 frame at
  // 1440x900 (2026-07-15 continuity integration).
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
  // 2026-07-15 (constellation integration) reference states 11/12.
  // 11: the agent-skills journey FIELD — row 3 is odd (copy left), so the
  // machine sits right like the aperture; paper tone keeps the 03→04
  // condensation morph on one background (work/diffraction are already
  // adjacent paper states, same cadence break).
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
  // 12: the constellation case state — the REGISTER tightened into the
  // fig.01 instrument frame, placed like case states 8/9/10. Scale 0.42:
  // at 0.3 the six clumps under-filled the frame next to the reactor's
  // full-frame trefoil (compare-fig01-* evidence, 2026-07-15).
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
] as const satisfies readonly ThreadState[];

const STATES = expandVisualStateValues(
  REFERENCE_STATES,
  VISUAL_MANIFEST.referenceStateIndices,
);
const MOBILE_SCALES = VISUAL_MANIFEST.mobileScales;
const MOBILE_Y_OFFSETS = VISUAL_MANIFEST.mobileYOffsets;
const TRANSITION_STRENGTHS = VISUAL_MANIFEST.transitionStrengths;

const VISUAL_KIND_STATES = {
  diffraction: VISUAL_MANIFEST.statesForKind("diffraction"),
  relay: VISUAL_MANIFEST.statesForKind("relay"),
  reactor: VISUAL_MANIFEST.statesForKind("reactor"),
  constellation: VISUAL_MANIFEST.statesForKind("constellation"),
} satisfies Readonly<Record<ProjectVisualKind, readonly number[]>>;

const REACTOR_JOURNEY_STATES = PROJECTS.flatMap((project, projectIndex) => (
  project.visual.kind === "reactor" ? [VISUAL_LAYOUT.journeyState(projectIndex)] : []
));

// The about (1) and instrument (2) beats each duck the ribbon below their own
// pinned copy line (update() below). The clamp may duck the ribbon below that
// line but never evict it: at least this much viewport stays the organism's
// band on any device height, conceding a bounded overlap only where no clear
// placement exists.
const MIN_RECORD_BAND_PX = 80;
// Work index (3): the orbit's geometry-envelope top (stateTop, an upper bound
// on the visible extent) seats this far under the directory's bottom rule. The
// envelope renders ~14px above the lit pixels at this scale, so this is tuned
// below the ~37px visible gap the approved 390x844 static pose reads — the
// measured alignment then holds that visible gap at every viewport height.
const WORK_INDEX_BAND_GAP_PX = 23;
// About loom (state 1, x = 1.08) horizontal containment on narrow phones
// (2026-07-18, SE pass): the settled/forming ribbon sits right of centre and
// its right half bleeds off the viewport edge below the approved 390px band.
// This fraction is how far the loom's x is pulled toward centre at ≤375px wide
// (ramped in from 390 so 390x844 is an exact no-op). 0.58 lands the settled
// ribbon's right edge ~5% inside the frame at 375x667 (world half-width 1.79,
// settle frustum half-width 2.20).
const LOOM_X_CONTAIN = 0.58;
// Viewport width where the containment reaches full strength; it fades to zero
// at LOOM_X_CONTAIN_REF so the approved band width is untouched.
const LOOM_X_CONTAIN_MIN = 375;
const LOOM_X_CONTAIN_REF = 390;

export type ThreadCaseView =
  | { readonly kind: "index" }
  | {
      readonly kind: "case";
      readonly projectIndex: number;
      readonly progress: number;
      // 0 while the hero (fig.01) is in view; 1 once the case body scrolls
      // past it. Unread since the N10/W2 rework removed the mobile ghost dim —
      // case-controller still computes and emits it, nothing consumes it.
      readonly bodyScroll: number;
      // Next-case handoff (Phase C part 2): while present with progress > 0 the
      // machine travels case-state → case-state (current → toProjectIndex)
      // instead of holding its settled pose. Optional so callers that predate
      // the handoff keep compiling; absent means no handoff.
      readonly handoff?: {
        readonly toProjectIndex: number;
        readonly progress: number;
      } | null;
    };

export type ThreadFrame = {
  readonly statePosition: number;
  readonly pointer: Vector2;
  readonly mobile: boolean;
  readonly time: number;
  readonly motionEnabled: boolean;
  readonly caseView: ThreadCaseView;
  // Per-beat dock-hold weights (0→1), computed in main.ts from the measured
  // pin windows (2026-07-18, "nie lubimy skakania"). Each ramps in on SCROLL
  // across a runway ending at its beat's copy-engage edge and back out past
  // release, so the mobile organism clamps below blend on scroll — the pose
  // docks before any copy inks and never steps at ink time. 0 on desktop and
  // where a beat's mobile composition is not engaged.
  readonly beatHolds: {
    readonly about: number;
    readonly instrument: number;
    readonly work: number;
  };
};

export type ThreadUpdate = {
  readonly inversion: number;
  readonly animate: boolean;
};

function lerp(from: number, to: number, mix: number): number {
  return from + (to - from) * mix;
}

function stage(start: number, end: number, value: number): number {
  return smooth(clamp((value - start) / Math.max(0.000_1, end - start)));
}

function pulse(
  enterStart: number,
  enterEnd: number,
  exitStart: number,
  exitEnd: number,
  value: number,
): number {
  return stage(enterStart, enterEnd, value) * (1 - stage(exitStart, exitEnd, value));
}

function hashUnit(value: number, salt: number): number {
  let hashed = (Math.imul(value + 1, 0x45d9_f3b) + Math.imul(salt + 7, 0x9e37_79b1)) >>> 0;
  hashed = Math.imul(hashed ^ (hashed >>> 16), 0x7feb_352d);
  hashed = Math.imul(hashed ^ (hashed >>> 15), 0x846c_a68b);
  return ((hashed ^ (hashed >>> 16)) >>> 0) / 4_294_967_296;
}

function sampleDebris(
  t: number,
  strand: number,
  edge: number,
  strandIndex: number,
): Position {
  const azimuth = hashUnit(strandIndex, 113) * TAU;
  const elevation = (hashUnit(strandIndex, 127) - 0.5) * Math.PI;
  const radius = 1.1 + hashUnit(strandIndex, 139) * 2.4;
  const directionX = Math.cos(azimuth) * Math.cos(elevation);
  const directionY = Math.sin(elevation);
  const directionZ = Math.sin(azimuth) * Math.cos(elevation);
  const sweep = (t - 0.5) * (0.42 + hashUnit(strandIndex, 151) * 0.85);
  return [
    directionX * radius + sweep * Math.cos(azimuth + strand * TAU) + edge * 0.02,
    directionY * radius + sweep * Math.sin(azimuth * 1.7),
    directionZ * radius + sweep * Math.cos(elevation * 2),
  ];
}

function sampleLoom(t: number, strand: number, edge: number): Position {
  const phase = strand * TAU;
  return [
    (t - 0.5) * 8.4,
    (strand - 0.5) * 5 + Math.sin(t * TAU * 1.5 + phase) * 0.46 + edge * 0.026,
    Math.sin(t * TAU * 2 + phase * 1.3) * 0.72 + Math.cos(t * TAU * 5 - phase) * 0.14,
  ];
}

function sampleAperture(t: number, strand: number, edge: number): Position {
  const angle = t * TAU + strand * 0.82;
  const radius = 0.45 + strand * 2.35 + edge * 0.026;
  return [
    Math.cos(angle) * radius,
    Math.sin(angle) * radius,
    (strand - 0.5) * 1.7 + Math.sin(angle * 3) * 0.13,
  ];
}

function sampleOrbit(t: number, strand: number, edge: number): Position {
  const angle = t * TAU + strand * TAU * 0.37;
  const tilt = (strand - 0.5) * Math.PI * 0.92;
  const radius = 1.25 + ((strand * 13) % 1) * 1.35 + edge * 0.026;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  const z = Math.sin(angle * 3 + strand * TAU) * 0.16;
  return [
    x * Math.cos(tilt) - z * Math.sin(tilt),
    y * 0.82,
    x * Math.sin(tilt) + z * Math.cos(tilt),
  ];
}

function sampleCursor(
  t: number,
  strand: number,
  edge: number,
  strandIndex: number,
  sampleIndex: number,
): Position {
  const scatter = smooth(clamp((strand - 0.52) / 0.48));
  const seed = strandIndex * 10_000 + sampleIndex;
  return [
    (t - 0.5) * 7.1 + (hashUnit(seed, 2) - 0.5) * scatter * 3.2,
    -1.24 + (strand - 0.5) * 0.82 + edge * 0.024 + hashUnit(seed, 4) * scatter * 5.2,
    (hashUnit(seed, 8) - 0.5) * scatter * 3.5,
  ];
}

function sampleTarget(
  state: number,
  t: number,
  strand: number,
  edge: number,
  strandIndex: number,
  sampleIndex: number,
): Position {
  const referenceState = VISUAL_MANIFEST.referenceStateIndices[state];
  if (referenceState === undefined) throw new RangeError(`Unsupported visual state: ${state}`);

  switch (referenceState) {
    case 0: return sampleDebris(t, strand, edge, strandIndex);
    case 1: return sampleLoom(t, strand, edge);
    case 2: return sampleAperture(t, strand, edge);
    case 3: return sampleOrbit(t, strand, edge);
    case 7: return sampleCursor(t, strand, edge, strandIndex, sampleIndex);
    default: return [0, 0, 0];
  }
}

function machineForState(state: number): { kind: MachineKind; focused: boolean } | undefined {
  const referenceState = VISUAL_MANIFEST.referenceStateIndices[state];
  if (referenceState === undefined) throw new RangeError(`Unsupported visual state: ${state}`);
  return MACHINE_REFERENCE_STATES.get(referenceState);
}

type MachineExtent = {
  readonly centerX: number;
  readonly centerY: number;
  readonly halfX: number;
  readonly halfY: number;
};

// Rendered object-space footprint of a machine pose: static samples at their
// positions, lane/return tokens across the full span the shader wraps them
// through, vortex samples as the circle their swirl traces. Parked samples
// (shade 0) are invisible and don't count. The focused pose is what the
// fig.01 dock fit is measured against; the unfocused pose feeds the mobile
// journey band fit — so both fits hold for all machine kinds.
function sampledMachineExtent(
  kind: MachineKind,
  focused: boolean,
  strands: number,
  samples: number,
): MachineExtent {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const extend = (x: number, y: number): void => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  for (let strand = 0; strand < strands; strand += 1) {
    for (let sample = 0; sample < samples; sample += 1) {
      const glyph = sampleMachine(kind, focused, strand, sample, strands, samples);
      if (glyph.shade <= 0) continue;
      if (glyph.flow === 1) {
        extend(LANE_MIN, glyph.y);
        extend(LANE_MIN + LANE_SPAN, glyph.y);
      } else if (glyph.flow === 2) {
        extend(RETURN_MAX - RETURN_SPAN, glyph.y);
        extend(RETURN_MAX, glyph.y);
      } else if (glyph.flow === 3) {
        const radius = Math.max(Math.hypot(glyph.x, glyph.y), 0.45);
        extend(-radius, -radius);
        extend(radius, radius);
      } else if (focused && kind === "constellation") {
        // The dock fit must measure the condensed pose the bake renders.
        const docked = dockCondense(glyph.x, glyph.y);
        extend(docked.x, docked.y);
      } else {
        extend(glyph.x, glyph.y);
      }
    }
  }
  return {
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    halfX: Math.max(0.001, (maxX - minX) / 2),
    halfY: Math.max(0.001, (maxY - minY) / 2),
  };
}

function createTargetTexture(strands: number, samples: number): DataArrayTexture {
  const rows = strands * 2;
  const data = new Float32Array(samples * rows * STATE_COUNT * 4);

  for (let state = 0; state < STATE_COUNT; state += 1) {
    const machine = machineForState(state);
    for (let strandIndex = 0; strandIndex < strands; strandIndex += 1) {
      const strand = strands === 1 ? 0 : strandIndex / (strands - 1);
      for (let edgeIndex = 0; edgeIndex < 2; edgeIndex += 1) {
        const edge = edgeIndex === 0 ? -1 : 1;
        const row = strandIndex * 2 + edgeIndex;
        for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
          const t = sampleIndex / (samples - 1);
          const offset = (((state * rows + row) * samples + sampleIndex) * 4);
          if (machine !== undefined) {
            const glyph = sampleMachine(
              machine.kind,
              machine.focused,
              strandIndex,
              sampleIndex,
              strands,
              samples,
            );
            // Focused constellation = the fig.01 dock; bake the condensed pose.
            const docked = machine.kind === "constellation" && machine.focused
              ? dockCondense(glyph.x, glyph.y)
              : glyph;
            data[offset] = docked.x;
            data[offset + 1] = docked.y;
            data[offset + 2] = glyph.z;
            data[offset + 3] = packMachineAux(glyph.flow, glyph.shade, glyph.size);
            continue;
          }
          const position = sampleTarget(
            state,
            t,
            strand,
            edge,
            strandIndex,
            sampleIndex,
          );
          data[offset] = position[0];
          data[offset + 1] = position[1];
          data[offset + 2] = position[2];
          data[offset + 3] = DEFAULT_AUX;
        }
      }
    }
  }

  const texture = new DataArrayTexture(data, samples, rows, STATE_COUNT);
  texture.format = RGBAFormat;
  texture.type = FloatType;
  texture.colorSpace = NoColorSpace;
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function createGlyphTargetTexture(strands: number, samples: number): DataArrayTexture {
  const data = new Uint8Array(samples * strands * STATE_COUNT);
  for (let state = 0; state < STATE_COUNT; state += 1) {
    const machine = machineForState(state);
    const phrase = STATE_PHRASES[state];
    if (phrase === undefined) throw new RangeError(`Missing glyph phrase for state: ${state}`);
    for (let strand = 0; strand < strands; strand += 1) {
      for (let sample = 0; sample < samples; sample += 1) {
        const glyph = machine === undefined
          ? phrase[(sample + strand * 3) % phrase.length]
          : sampleMachine(machine.kind, machine.focused, strand, sample, strands, samples).glyph;
        data[(state * strands + strand) * samples + sample] = GLYPH_INDEX.get(glyph) ?? 0;
      }
    }
  }
  const texture = new DataArrayTexture(data, samples, strands, STATE_COUNT);
  texture.format = RedFormat;
  texture.type = UnsignedByteType;
  texture.colorSpace = NoColorSpace;
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function setRibbonAttributes(geometry: BufferGeometry, strands: number, samples: number): void {
  const count = strands * samples * 2;
  const position = new Float32Array(count * 3);
  const sample = new Float32Array(count);
  const row = new Float32Array(count);
  const delay = new Float32Array(count);
  const rank = new Float32Array(count);

  let vertex = 0;
  for (let strand = 0; strand < strands; strand += 1) {
    const strandDelay = hashUnit(strand, 19);
    for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
      for (let edge = 0; edge < 2; edge += 1) {
        sample[vertex] = sampleIndex;
        row[vertex] = strand * 2 + edge;
        delay[vertex] = strandDelay * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
        rank[vertex] = hashUnit(vertex, 47);
        vertex += 1;
      }
    }
  }

  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
  geometry.setAttribute("aRow", new BufferAttribute(row, 1));
  geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
  geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
}

function createSurfaceGeometry(strands: number, samples: number): BufferGeometry {
  const geometry = new BufferGeometry();
  setRibbonAttributes(geometry, strands, samples);
  const indices: number[] = [];
  for (let strand = 0; strand < strands; strand += 1) {
    const start = strand * samples * 2;
    for (let sample = 0; sample < samples - 1; sample += 1) {
      const left = start + sample * 2;
      const right = left + 1;
      const nextLeft = left + 2;
      const nextRight = right + 2;
      indices.push(left, nextLeft, right, right, nextLeft, nextRight);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}

// Non-indexed segment pairs: each wire vertex carries its own texel coords AND
// its partner's, so the vertex shader can measure the whole segment on screen
// and collapse overlong ones (scrambled/travelling particles) into degenerates.
// Same segment topology as the old indexed layout; ranks/delays keep the
// original shared-vertex values so the rank culling pattern is unchanged.
function createWireGeometry(strands: number, samples: number): BufferGeometry {
  const segments: [number, number, number, number][] = [];
  for (let strand = 0; strand < strands; strand += 1) {
    const left = strand * 2;
    const right = left + 1;
    for (let sample = 0; sample < samples - 1; sample += 1) {
      segments.push([sample, left, sample + 1, left]);
      segments.push([sample, right, sample + 1, right]);
      if (sample % 8 === 0) segments.push([sample, left, sample, right]);
    }
  }
  const count = segments.length * 2;
  const position = new Float32Array(count * 3);
  const sample = new Float32Array(count);
  const row = new Float32Array(count);
  const delay = new Float32Array(count);
  const rank = new Float32Array(count);
  const partnerSample = new Float32Array(count);
  const partnerRow = new Float32Array(count);
  const partnerDelay = new Float32Array(count);
  const vertexDelay = (sampleIndex: number, rowIndex: number): number =>
    hashUnit(Math.floor(rowIndex / 2), 19) * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
  const vertexRank = (sampleIndex: number, rowIndex: number): number => {
    const strand = Math.floor(rowIndex / 2);
    return hashUnit(strand * samples * 2 + sampleIndex * 2 + (rowIndex % 2), 47);
  };
  segments.forEach(([sampleA, rowA, sampleB, rowB], segmentIndex) => {
    const a = segmentIndex * 2;
    const b = a + 1;
    sample[a] = sampleA;
    row[a] = rowA;
    delay[a] = vertexDelay(sampleA, rowA);
    rank[a] = vertexRank(sampleA, rowA);
    partnerSample[a] = sampleB;
    partnerRow[a] = rowB;
    partnerDelay[a] = vertexDelay(sampleB, rowB);
    sample[b] = sampleB;
    row[b] = rowB;
    delay[b] = vertexDelay(sampleB, rowB);
    rank[b] = vertexRank(sampleB, rowB);
    partnerSample[b] = sampleA;
    partnerRow[b] = rowA;
    partnerDelay[b] = vertexDelay(sampleA, rowA);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
  geometry.setAttribute("aRow", new BufferAttribute(row, 1));
  geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
  geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
  geometry.setAttribute("aPartnerSample", new BufferAttribute(partnerSample, 1));
  geometry.setAttribute("aPartnerRow", new BufferAttribute(partnerRow, 1));
  geometry.setAttribute("aPartnerDelay", new BufferAttribute(partnerDelay, 1));
  return geometry;
}

function createPointGeometry(strands: number, samples: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const count = strands * samples;
  const position = new Float32Array(count * 3);
  const sample = new Float32Array(count);
  const strand = new Float32Array(count);
  const delay = new Float32Array(count);
  const rank = new Float32Array(count);
  const scale = new Float32Array(count);

  let vertex = 0;
  for (let strandIndex = 0; strandIndex < strands; strandIndex += 1) {
    const strandDelay = hashUnit(strandIndex, 19);
    for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
      sample[vertex] = sampleIndex;
      strand[vertex] = strandIndex;
      delay[vertex] = strandDelay * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
      rank[vertex] = hashUnit(vertex, 47);
      scale[vertex] = 0.88 + hashUnit(vertex, 71) * 0.24;
      vertex += 1;
    }
  }

  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
  geometry.setAttribute("aStrand", new BufferAttribute(strand, 1));
  geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
  geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
  geometry.setAttribute("aScale", new BufferAttribute(scale, 1));
  return geometry;
}

function createGlyphAtlas(): CanvasTexture {
  const cell = 72;
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_COLUMNS * cell;
  canvas.height = ATLAS_ROWS * cell;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Could not create the glyph atlas.");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff";
  context.font = '700 54px "Fragment Mono", ui-monospace, monospace';
  context.textAlign = "center";
  context.textBaseline = "middle";
  GLYPHS.forEach((glyph, index) => {
    const column = index % ATLAS_COLUMNS;
    const row = Math.floor(index / ATLAS_COLUMNS);
    if (glyph === "☐") {
      // Token frame: a stroked square, not a font glyph.
      context.strokeStyle = "#fff";
      context.lineWidth = 6;
      context.strokeRect(column * cell + 11, row * cell + 11, cell - 22, cell - 22);
      return;
    }
    context.fillText(glyph, column * cell + cell / 2, row * cell + cell / 2 + 1);
  });
  const atlas = new CanvasTexture(canvas);
  atlas.colorSpace = NoColorSpace;
  atlas.minFilter = LinearFilter;
  atlas.magFilter = LinearFilter;
  atlas.generateMipmaps = false;
  // Rows are indexed top-down in the fragment shader; without this the
  // atlas reads upside down and every glyph lands on the wrong row.
  atlas.flipY = false;
  atlas.needsUpdate = true;
  return atlas;
}

const shaderHelpers = /* glsl */ `
  uniform highp sampler2DArray uTargets;
  uniform int uFromLayer;
  uniform int uToLayer;
  uniform float uMorph;
  uniform float uFlow;

  vec3 hashDirection(vec2 lookup) {
    vec3 value = vec3(
      sin(dot(lookup, vec2(127.1, 311.7))),
      sin(dot(lookup, vec2(269.5, 183.3))),
      sin(dot(lookup, vec2(419.2, 371.9)))
    );
    return normalize(value + vec3(0.001));
  }

  float delayedMorph(float delay) {
    float value = clamp((uMorph - delay * 0.14) / 0.86, 0.0, 1.0);
    return value * value * (3.0 - 2.0 * value);
  }

  // w channel: flow * 1000 + shadeNinths * 100 + sizeTwentieths.
  vec3 decodeAux(float packed) {
    float flowMode = floor(packed / 1000.0);
    float rest = packed - flowMode * 1000.0;
    float shadeQ = floor(rest / 100.0);
    return vec3(flowMode, shadeQ / 9.0, (rest - shadeQ * 100.0) * 0.05);
  }

  // Machine drift: lane tokens stream, rejected tokens ride the return
  // rail backwards, aperture rings swirl toward the core. Applied per
  // layer so the flags never blend across states.
  vec3 applyMachineFlow(vec3 position, float flowMode) {
    if (flowMode < 0.5) return position;
    if (flowMode < 1.5) {
      position.x = mod(
        position.x - ${LANE_MIN.toFixed(2)} + uFlow * 0.62,
        ${LANE_SPAN.toFixed(2)}
      ) + ${LANE_MIN.toFixed(2)};
      return position;
    }
    if (flowMode < 2.5) {
      position.x = ${RETURN_MAX.toFixed(2)} - mod(
        ${RETURN_MAX.toFixed(2)} - position.x + uFlow * 0.5,
        ${RETURN_SPAN.toFixed(2)}
      );
      return position;
    }
    float radius = max(length(position.xy), 0.45);
    float angle = uFlow * 0.16 / radius;
    float ca = cos(angle);
    float sa = sin(angle);
    position.xy = mat2(ca, -sa, sa, ca) * position.xy;
    return position;
  }

  vec3 morphPosition(int sampleIndex, int rowIndex, float delay, out vec2 aux) {
    vec4 fromData = texelFetch(uTargets, ivec3(sampleIndex, rowIndex, uFromLayer), 0);
    vec4 toData = texelFetch(uTargets, ivec3(sampleIndex, rowIndex, uToLayer), 0);
    vec3 fromAux = decodeAux(fromData.w);
    vec3 toAux = decodeAux(toData.w);
    vec3 fromPosition = applyMachineFlow(fromData.xyz, fromAux.x);
    vec3 toPosition = applyMachineFlow(toData.xyz, toAux.x);
    float mixValue = delayedMorph(delay);
    vec3 position = mix(fromPosition, toPosition, mixValue);
    float travel = min(distance(fromPosition, toPosition), 2.4);
    float strandIndex = floor(float(rowIndex) * 0.5);
    position += hashDirection(vec2(strandIndex, 17.0))
      * sin(mixValue * 3.14159265)
      * travel
      * 0.045;
    aux = mix(fromAux.yz, toAux.yz, mixValue);
    return position;
  }

`;

const fragmentMaterialHelpers = /* glsl */ `
  uniform float uMaterialOpacity;
`;

const ribbonVertexShader = /* glsl */ `
  precision highp float;
  precision highp sampler2DArray;

  in float aSample;
  in float aRow;
  in float aDelay;
  in float aRank;
  out vec3 vViewPosition;
  out float vRank;
  out vec2 vThreadUv;
  ${shaderHelpers}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int rowIndex = int(aRow + 0.5);
    vec2 machineAux;
    vec3 objectPosition = morphPosition(sampleIndex, rowIndex, aDelay, machineAux);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = clipPosition;
    vViewPosition = viewPosition.xyz;
    vRank = aRank;
    vThreadUv = vec2(aSample * 0.03125, aRow * 0.071);
  }
`;

// A line between two mid-travel or hash-scattered samples reads as viewport
// scribble, not structure. Each wire vertex knows both segment ends (partner
// attributes), fades the line as its screen length grows, and collapses it to
// an off-screen degenerate past the cap — legit ribbon segments stay well
// under 0.07 NDC, travel scrambles run to 2.0.
const wireVertexShader = /* glsl */ `
  precision highp float;
  precision highp sampler2DArray;

  in float aSample;
  in float aRow;
  in float aDelay;
  in float aRank;
  in float aPartnerSample;
  in float aPartnerRow;
  in float aPartnerDelay;
  out float vRank;
  out float vSegFade;
  ${shaderHelpers}

  void main() {
    vec2 selfAux;
    vec2 partnerAux;
    vec3 selfPosition = morphPosition(int(aSample + 0.5), int(aRow + 0.5), aDelay, selfAux);
    vec3 partnerPosition = morphPosition(
      int(aPartnerSample + 0.5),
      int(aPartnerRow + 0.5),
      aPartnerDelay,
      partnerAux
    );
    vec4 selfClip = projectionMatrix * (modelViewMatrix * vec4(selfPosition, 1.0));
    vec4 partnerClip = projectionMatrix * (modelViewMatrix * vec4(partnerPosition, 1.0));
    vec2 selfNdc = selfClip.xy / max(abs(selfClip.w), 0.0001);
    vec2 partnerNdc = partnerClip.xy / max(abs(partnerClip.w), 0.0001);
    float screenLength = distance(selfNdc, partnerNdc);
    vSegFade = 1.0 - smoothstep(0.07, 0.12, screenLength);
    gl_Position = screenLength > 0.12 ? vec4(2.0, 2.0, 2.0, 1.0) : selfClip;
    vRank = aRank;
  }
`;

const surfaceFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uSurface;
  uniform float uForeground;
  uniform float uDissolve;
  in vec3 vViewPosition;
  in float vRank;
  in vec2 vThreadUv;
  out vec4 outputColor;
  ${fragmentMaterialHelpers}

  void main() {
    if (vRank > uSurface || vRank < uDissolve) discard;
    vec3 normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    if (!gl_FrontFacing) normal *= -1.0;
    float diffuse = 0.34 + abs(dot(normal, normalize(vec3(0.38, 0.72, 0.58)))) * 0.66;
    float ribs = 0.86 + sin(vThreadUv.x * 2.2 + vThreadUv.y) * 0.14;
    outputColor = vec4(vec3(uForeground), diffuse * ribs * uMaterialOpacity);
  }
`;

const wireFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uWire;
  uniform float uForeground;
  uniform float uDissolve;
  in float vRank;
  in float vSegFade;
  out vec4 outputColor;
  ${fragmentMaterialHelpers}

  void main() {
    if (vRank > uWire || vRank < uDissolve || vSegFade < 0.03) discard;
    outputColor = vec4(vec3(uForeground), 0.78 * vSegFade * uMaterialOpacity);
  }
`;

const pointVertexShader = /* glsl */ `
  precision highp float;
  precision highp sampler2DArray;

  uniform float uPointSize;
  uniform float uPointScatter;
  uniform highp sampler2DArray uGlyphTargets;
  in float aSample;
  in float aStrand;
  in float aDelay;
  in float aRank;
  in float aScale;
  out float vRank;
  out float vShade;
  out float vGlyphFrom;
  out float vGlyphTo;
  out float vGlyphMix;
  ${shaderHelpers}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int strandIndex = int(aStrand + 0.5);
    vec2 machineAux;
    vec2 edgeAux;
    vec3 left = morphPosition(sampleIndex, strandIndex * 2, aDelay, machineAux);
    vec3 right = morphPosition(sampleIndex, strandIndex * 2 + 1, aDelay, edgeAux);
    vec3 objectPosition = (left + right) * 0.5;
    objectPosition += hashDirection(vec2(float(strandIndex), 29.0))
      * uPointScatter
      * (0.72 + sin(float(sampleIndex) * 0.19) * 0.28);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = clipPosition;
    gl_PointSize = uPointSize
      * aScale
      * machineAux.y
      * clamp(8.2 / max(-viewPosition.z, 0.1), 0.6, 1.7);
    vRank = aRank;
    vShade = machineAux.x;
    vGlyphFrom = texelFetch(
      uGlyphTargets,
      ivec3(sampleIndex, strandIndex, uFromLayer),
      0
    ).r * 255.0;
    vGlyphTo = texelFetch(
      uGlyphTargets,
      ivec3(sampleIndex, strandIndex, uToLayer),
      0
    ).r * 255.0;
    // Sharpened reveal: past 0.65 the glyph IS its final character. The plain
    // morph value left labels as a double-exposed mush of both alphabets all
    // the way to rest ("HANDO F-READINESS&" in the jury frames) — snapping the
    // character while the position finishes travelling keeps strings clean.
    vGlyphMix = smoothstep(0.35, 0.65, delayedMorph(aDelay));
  }
`;

const pointFragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas;
  uniform float uPoints;
  uniform float uGlyphs;
  uniform float uForeground;
  uniform float uDissolve;
  in float vRank;
  in float vShade;
  in float vGlyphFrom;
  in float vGlyphTo;
  in float vGlyphMix;
  out vec4 outputColor;
  ${fragmentMaterialHelpers}

  float glyphAlpha(float index, vec2 pointUv) {
    float column = mod(index, ${ATLAS_COLUMNS.toFixed(1)});
    float row = floor(index / ${ATLAS_COLUMNS.toFixed(1)});
    vec2 atlasUv = (vec2(column, row) + pointUv) / vec2(
      ${ATLAS_COLUMNS.toFixed(1)},
      ${ATLAS_ROWS.toFixed(1)}
    );
    return texture(uAtlas, atlasUv).a;
  }

  void main() {
    if (vRank > uPoints || vRank < uDissolve) discard;
    vec2 pointUv = vec2(gl_PointCoord.x, gl_PointCoord.y);
    float circle = 1.0 - smoothstep(0.28, 0.5, length(pointUv - 0.5));
    float glyph = mix(
      glyphAlpha(vGlyphFrom, pointUv),
      glyphAlpha(vGlyphTo, pointUv),
      vGlyphMix
    );
    float alpha = mix(circle, glyph, uGlyphs) * vShade;
    if (alpha < 0.06) discard;
    outputColor = vec4(vec3(uForeground), alpha * 0.96 * uMaterialOpacity);
  }
`;

type AtomicOrbit = {
  readonly group: Group;
  readonly ringGeometry: BufferGeometry;
  readonly ringMaterial: LineBasicMaterial;
  readonly electronGeometry: BufferGeometry;
  readonly electronMaterial: PointsMaterial;
  readonly electron: Points;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly speed: number;
  readonly phase: number;
  readonly rotationX: number;
  readonly rotationY: number;
  readonly rotationZ: number;
};

type AtomicField = {
  readonly root: Group;
  readonly orbits: readonly AtomicOrbit[];
};

function createAtomicField(): AtomicField {
  const root = new Group();
  // Matched to the dotted glyph orbit of the reactor machine so the moving
  // electrons ride the ellipse the glyphs draw.
  const definitions = [
    { radiusX: 3.55, radiusY: 1.15, speed: 0.62, phase: 0.2, x: 0, y: 0, z: -0.42 },
    { radiusX: 3.55, radiusY: 1.21, speed: -0.48, phase: 2.4, x: 0, y: 0, z: -0.47 },
    { radiusX: 3.55, radiusY: 1.27, speed: 0.39, phase: 4.1, x: 0, y: 0, z: -0.52 },
  ] as const;
  const segmentCount = 112;
  const orbits = definitions.map((definition, orbitIndex): AtomicOrbit => {
    const ringGeometry = new BufferGeometry();
    const ringPositions = new Float32Array(segmentCount * 3);
    for (let index = 0; index < segmentCount; index += 1) {
      const angle = index / segmentCount * TAU;
      const offset = index * 3;
      ringPositions[offset] = Math.cos(angle) * definition.radiusX;
      ringPositions[offset + 1] = Math.sin(angle) * definition.radiusY;
      ringPositions[offset + 2] = Math.sin(angle * 3 + orbitIndex) * 0.035;
    }
    ringGeometry.setAttribute("position", new BufferAttribute(ringPositions, 3));
    const ringMaterial = new LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    const ring = new LineLoop(ringGeometry, ringMaterial);
    ring.renderOrder = 3;

    const electronGeometry = new BufferGeometry();
    const electronPositions = new Float32Array([
      0, 0, 0,
      0.055, 0.018, 0.01,
      -0.05, 0.022, -0.012,
      0.02, -0.052, 0.018,
      -0.018, 0.048, -0.02,
    ]);
    electronGeometry.setAttribute("position", new BufferAttribute(electronPositions, 3));
    const electronMaterial = new PointsMaterial({
      color: 0xffffff,
      size: 0.12,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    const electron = new Points(electronGeometry, electronMaterial);
    electron.renderOrder = 4;
    const group = new Group();
    group.rotation.set(definition.x, definition.y, definition.z);
    group.add(ring, electron);
    root.add(group);
    return {
      group,
      ringGeometry,
      ringMaterial,
      electronGeometry,
      electronMaterial,
      electron,
      radiusX: definition.radiusX,
      radiusY: definition.radiusY,
      speed: definition.speed,
      phase: definition.phase,
      rotationX: definition.x,
      rotationY: definition.y,
      rotationZ: definition.z,
    };
  });
  root.visible = false;
  return { root, orbits };
}

type DeerFragment = {
  readonly root: Group;
  readonly basePosition: Vector3;
  readonly baseRotation: Euler;
  readonly direction: Vector3;
  readonly scatter: Vector3;
  readonly spin: Vector3;
  readonly phase: number;
};

type DeerField = {
  readonly root: Group;
  readonly fragments: readonly DeerFragment[];
  readonly geometries: ReadonlySet<BufferGeometry>;
  readonly surfaceMaterial: ShaderMaterial;
  readonly wireMaterial: MeshBasicMaterial;
  readonly pointMaterial: PointsMaterial;
  readonly scaleNormalizer: number;
};

function createDeerField(source: Group): DeerField {
  source.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(source);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const root = new Group();
  const surfaceMaterial = new ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0 },
      uForeground: { value: 0.96 },
    },
    vertexShader: `
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = viewPosition.xyz;
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uForeground;
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        float facing = abs(dot(normalize(vViewNormal), normalize(-vViewPosition)));
        float fresnel = pow(1.0 - facing, 2.15);
        float facet = 0.4 + fresnel * 0.6;
        gl_FragColor = vec4(vec3(uForeground), uOpacity * facet);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });
  const wireMaterial = new MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
  const pointMaterial = new PointsMaterial({
    color: 0xffffff,
    size: 0.032,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
  const fragments: DeerFragment[] = [];
  const geometries = new Set<BufferGeometry>();
  let fragmentIndex = 0;

  source.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.geometry instanceof BufferGeometry)) return;
    const position = new Vector3();
    const rotation = new Quaternion();
    const scale = new Vector3();
    node.matrixWorld.decompose(position, rotation, scale);
    position.sub(center);

    const fragmentRoot = new Group();
    fragmentRoot.position.copy(position);
    fragmentRoot.quaternion.copy(rotation);
    fragmentRoot.scale.copy(scale);
    const surface = new Mesh(node.geometry, surfaceMaterial);
    const wire = new Mesh(node.geometry, wireMaterial);
    const points = new Points(node.geometry, pointMaterial);
    surface.renderOrder = 0;
    wire.renderOrder = 1;
    points.renderOrder = 2;
    fragmentRoot.add(surface, wire, points);
    root.add(fragmentRoot);

    const scatter = new Vector3(
      hashUnit(fragmentIndex, 181) - 0.5,
      hashUnit(fragmentIndex, 191) - 0.5,
      hashUnit(fragmentIndex, 199) - 0.5,
    ).normalize();
    const direction = position.clone().normalize().multiplyScalar(0.76)
      .addScaledVector(scatter, 0.48)
      .normalize();
    fragments.push({
      root: fragmentRoot,
      basePosition: position.clone(),
      baseRotation: new Euler().setFromQuaternion(rotation),
      direction,
      scatter,
      spin: new Vector3(
        (hashUnit(fragmentIndex, 211) - 0.5) * 2.6,
        (hashUnit(fragmentIndex, 223) - 0.5) * 2.8,
        (hashUnit(fragmentIndex, 227) - 0.5) * 2.4,
      ),
      phase: hashUnit(fragmentIndex, 233) * TAU,
    });
    geometries.add(node.geometry);
    fragmentIndex += 1;
  });

  const largestDimension = Math.max(size.x, size.y, size.z, 0.001);
  const scaleNormalizer = 1 / largestDimension;
  root.scale.setScalar(5.2 * scaleNormalizer);
  root.position.set(0.25, -0.34, 0);
  root.rotation.y = Math.PI;
  root.visible = false;
  return {
    root,
    fragments,
    geometries,
    surfaceMaterial,
    wireMaterial,
    pointMaterial,
    scaleNormalizer,
  };
}

export class ThreadOrganism {
  readonly root = new Group();

  private readonly targetTexture: DataArrayTexture;
  private readonly glyphTargetTexture: DataArrayTexture;
  private readonly atlas = createGlyphAtlas();
  private readonly surfaceGeometry: BufferGeometry;
  private readonly wireGeometry: BufferGeometry;
  private readonly pointGeometry: BufferGeometry;
  private readonly uniforms;
  private readonly surfaceMaterial: ShaderMaterial;
  private readonly wireMaterial: ShaderMaterial;
  private readonly pointMaterial: ShaderMaterial;
  private readonly surface: Mesh;
  private readonly wire: LineSegments;
  private readonly points: Points;
  private readonly atomicField: AtomicField;
  private readonly deerField: DeerField | null;
  private readonly strands: number;
  private readonly samples: number;
  private intro = 0;
  private contactResolve = 0;
  // J6 (2026-07-15): the case travel seeds from the scroll pose captured at
  // open — layers, mix and bridge context — so the machine never snaps when
  // caseView flips. Allocated once per open, never per frame.
  private caseSeed: { from: number; to: number; rawMix: number } | null = null;
  private readonly machineExtents = new Map<string, MachineExtent>();
  private readonly stateTops = new Map<number, number>();
  private caseFigFrame: HTMLElement | null = null;
  private profileCopy: HTMLElement | null = null;
  private instrumentCopy: HTMLElement | null = null;
  private workDirectory: HTMLElement | null = null;
  // Mobile stage bands (W2), one per project section in DOM order.
  private journeyStages: readonly HTMLElement[] | null = null;
  private readonly handoffPoseCarrier = { x: 0, y: 0, scale: 1 };
  // Mutated in place by caseDockPose (contract 6: no per-frame allocation).
  private readonly casePoseCarrier = { x: 0, y: 0, scale: 1 };
  // Per-endpoint carriers for the mobile journey band poses.
  private readonly journeyFromCarrier = { x: 0, y: 0, scale: 1 };
  private readonly journeyToCarrier = { x: 0, y: 0, scale: 1 };
  private lastCameraFov = -1;
  private materialPreview: MaterialPreviewMode | null = null;
  private previewMix = 0;
  // Mutated in place each frame (contract 6): a fresh object per frame here was
  // a per-frame allocation in the render path.
  private readonly previewProfile: { -readonly [K in keyof MaterialProfile]: MaterialProfile[K] } = {
    ...MATERIAL_PREVIEW_PROFILES.wire,
  };
  private lastPreviewTime = 0;

  constructor(
    private readonly camera: PerspectiveCamera,
    deerSource: Group,
    options?: { deerShell?: boolean },
  ) {
    this.strands = 48;
    this.samples = 128;
    const samples = this.samples;
    this.targetTexture = createTargetTexture(this.strands, samples);
    this.glyphTargetTexture = createGlyphTargetTexture(this.strands, samples);
    this.surfaceGeometry = createSurfaceGeometry(this.strands, samples);
    this.wireGeometry = createWireGeometry(this.strands, samples);
    this.pointGeometry = createPointGeometry(this.strands, samples);
    this.uniforms = {
      uTargets: { value: this.targetTexture },
      uGlyphTargets: { value: this.glyphTargetTexture },
      uAtlas: { value: this.atlas },
      uFromLayer: { value: 0 },
      uToLayer: { value: 0 },
      uMorph: { value: 0 },
      uFlow: { value: 0 },
      uPointScatter: { value: 0 },
      uMaterialOpacity: { value: 1 },
      uSurface: { value: 0 },
      uWire: { value: 0 },
      uPoints: { value: 0 },
      uGlyphs: { value: 1 },
      uDissolve: { value: 0 },
      uForeground: { value: 1 },
      uPointSize: { value: 11 },
    };
    this.surfaceMaterial = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: ribbonVertexShader,
      fragmentShader: surfaceFragmentShader,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      side: DoubleSide,
      toneMapped: false,
    });
    this.wireMaterial = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: wireVertexShader,
      fragmentShader: wireFragmentShader,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.pointMaterial = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: pointVertexShader,
      fragmentShader: pointFragmentShader,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.surface = new Mesh(this.surfaceGeometry, this.surfaceMaterial);
    this.wire = new LineSegments(this.wireGeometry, this.wireMaterial);
    this.points = new Points(this.pointGeometry, this.pointMaterial);
    this.atomicField = createAtomicField();
    this.deerField = options?.deerShell === false ? null : createDeerField(deerSource);
    this.surface.frustumCulled = false;
    this.wire.frustumCulled = false;
    this.points.frustumCulled = false;
    this.surface.renderOrder = 0;
    this.wire.renderOrder = 1;
    this.points.renderOrder = 2;
    this.root.add(
      this.surface,
      this.wire,
      this.points,
      this.atomicField.root,
    );
    if (this.deerField !== null) this.root.add(this.deerField.root);
  }

  setIntro(progress: number): void {
    this.intro = clamp(progress);
  }

  setMaterialPreview(mode: MaterialPreviewMode | null): void {
    this.materialPreview = mode;
  }

  warmup(render: () => void): void {
    const objects = [
      this.surface,
      this.wire,
      this.points,
      this.atomicField.root,
    ];
    if (this.deerField !== null) objects.push(this.deerField.root);
    const visibility = objects.map((object) => object.visible);
    for (const object of objects) object.visible = true;
    try {
      render();
    } finally {
      objects.forEach((object, index) => {
        object.visible = visibility[index] ?? false;
      });
    }
  }

  resize(pixelRatio: number, mobile: boolean): void {
    // Mobile glyphs carry the whole machine reading now (W2 band poses), so
    // they run a touch larger than the old 9px recessed-texture tuning.
    this.uniforms.uPointSize.value = (mobile ? 10 : 11) * pixelRatio;
    if (this.deerField !== null) {
      this.deerField.pointMaterial.size = mobile ? 0.026 : 0.032;
      this.deerField.root.scale.setScalar(
        (mobile ? 4.1 : 5.2) * this.deerField.scaleNormalizer,
      );
    }
    for (const orbit of this.atomicField.orbits) {
      orbit.electronMaterial.size = mobile ? 0.095 : 0.12;
    }
  }

  setForegroundTone(tone: number): void {
    const foreground = lerp(1, 35 / 255, clamp(tone));
    this.uniforms.uForeground.value = foreground;
    if (this.deerField !== null) {
      this.deerField.surfaceMaterial.uniforms.uForeground.value = foreground;
      this.deerField.wireMaterial.color.setScalar(foreground);
      this.deerField.pointMaterial.color.setScalar(foreground);
    }
  }

  // The DIFF ending: main.ts fades the scattered contact cloud out as the deer
  // re-forms. Stored as a factor and folded into materialPresence in update(),
  // so update() stays the single writer of uMaterialOpacity and scrubbing back
  // (resolve -> 0) restores the cloud along the same path. 0 = cloud present,
  // 1 = fully gone.
  setContactResolve(resolve: number): void {
    this.contactResolve = clamp(resolve);
  }

  // The strand centerlines of one visual state (midpoint of the two ribbon
  // edge rows per sample), read back from the same CPU data the target
  // texture was built from, in organism-local space. This is the ground
  // truth the deer's metamorphosis flies its glyphs onto; call it once per
  // needed state and cache the result — it allocates the returned buffer.
  strandCenters(state: number): { data: Float32Array; strands: number; samples: number } {
    if (state < 0 || state >= STATE_COUNT) {
      throw new RangeError(`Unsupported visual state: ${state}`);
    }
    const source = this.targetTexture.image.data as Float32Array;
    const rows = this.strands * 2;
    const data = new Float32Array(this.strands * this.samples * 4);
    for (let strand = 0; strand < this.strands; strand += 1) {
      for (let sample = 0; sample < this.samples; sample += 1) {
        const left = ((state * rows + strand * 2) * this.samples + sample) * 4;
        const right = left + this.samples * 4;
        const out = (strand * this.samples + sample) * 4;
        data[out] = (source[left] + source[right]) * 0.5;
        data[out + 1] = (source[left + 1] + source[right + 1]) * 0.5;
        data[out + 2] = (source[left + 2] + source[right + 2]) * 0.5;
        data[out + 3] = 1;
      }
    }
    return { data, strands: this.strands, samples: this.samples };
  }

  // Highest rendered edge of a state's sampled geometry in organism-local
  // units, read from the same CPU data the target texture was built from.
  // max hypot(y, z) so the bound holds under the states' X tilts; feeds the
  // mobile record clearance. Cached per state.
  private stateTop(state: number): number {
    const cached = this.stateTops.get(state);
    if (cached !== undefined) return cached;
    const source = this.targetTexture.image.data as Float32Array;
    const base = state * this.strands * 2 * this.samples * 4;
    const end = base + this.strands * 2 * this.samples * 4;
    let top = 0;
    for (let offset = base; offset < end; offset += 4) {
      top = Math.max(top, Math.hypot(source[offset + 1], source[offset + 2]));
    }
    this.stateTops.set(state, top);
    return top;
  }

  private machineExtent(kind: MachineKind, focused: boolean): MachineExtent {
    const key = focused ? `${kind}:focused` : kind;
    const cached = this.machineExtents.get(key);
    if (cached !== undefined) return cached;
    const extent = sampledMachineExtent(kind, focused, this.strands, this.samples);
    this.machineExtents.set(key, extent);
    return extent;
  }

  // The case anchor, derived from the measured fig.01 frame rect instead of a
  // static reference pose, so the machine sits inside the hairline with the
  // same inset at every viewport and for every machine kind. Measured per
  // update: cheap on a clean layout, and during the open flight it converges
  // onto the frame's settled position as reveal transforms finish. The live
  // rect keeps the machine riding with the frame as the case body scrolls —
  // it leaves the viewport with the rest of the hero. ≤52rem shows the frame
  // as a full-width band under the hero copy (W2), so the same dock applies
  // there with the mobile camera modifiers mirrored in. Returns null (static
  // fallback) when the frame is not measurable (SSR / mid-boot layout).
  private caseDockPose(
    kind: MachineKind,
    caseState: number,
    mobile: boolean,
    carrier: { x: number; y: number; scale: number } = this.casePoseCarrier,
  ): { x: number; y: number; scale: number } | null {
    this.caseFigFrame ??= document.querySelector<HTMLElement>(".case-view__fig-frame");
    if (this.caseFigFrame === null) return null;
    const rect = this.caseFigFrame.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return null;
    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const state = STATES[caseState];
    // Mirror the render-time mobile camera modifiers (update(): cameraZ * 1.05, fov + 4).
    const halfHeight = Math.tan(((state.cameraFov + (mobile ? 4 : 0)) * Math.PI) / 360)
      * (state.cameraZ * (mobile ? 1.05 : 1));
    const halfWidth = halfHeight * this.camera.aspect;
    const extent = this.machineExtent(kind, true);
    const centerXPx = rect.left + rect.width / 2;
    const centerYPx = rect.top + rect.height / 2;
    const dockCenterX = ((centerXPx / viewportWidth) * 2 - 1) * halfWidth;
    const dockCenterY = (1 - (centerYPx / viewportHeight) * 2) * halfHeight;
    const frameHalfWidth = (rect.width / viewportWidth) * halfWidth;
    const frameHalfHeight = (rect.height / viewportHeight) * halfHeight;
    const scale = CASE_DOCK_FIT
      * Math.min(frameHalfWidth / extent.halfX, frameHalfHeight / extent.halfY);
    const pose = carrier;
    pose.x = dockCenterX - extent.centerX * scale;
    pose.y = dockCenterY - extent.centerY * scale;
    pose.scale = scale;
    return pose;
  }

  // Mobile case fallback: the machine contain-fits the whole viewport as a
  // centered backdrop while the fig frame is unmeasurable. Pose values are
  // FINAL world-space — the update() endpoint math must not apply the mobile
  // journey multipliers on posed endpoints.
  private caseMobilePose(
    kind: MachineKind,
    caseState: number,
    carrier: { x: number; y: number; scale: number } = this.casePoseCarrier,
  ): { x: number; y: number; scale: number } {
    const state = STATES[caseState];
    // Mirror the render-time mobile camera modifiers (update(): cameraZ * 1.05, fov + 4).
    const halfHeight = Math.tan(((state.cameraFov + 4) * Math.PI) / 360) * (state.cameraZ * 1.05);
    const halfWidth = halfHeight * this.camera.aspect;
    const extent = this.machineExtent(kind, true);
    const scale = CASE_MOBILE_FILL * Math.min(halfWidth / extent.halfX, halfHeight / extent.halfY);
    const pose = carrier;
    pose.x = -extent.centerX * scale;
    pose.y = -extent.centerY * scale;
    pose.scale = scale;
    return pose;
  }

  // The mobile journey anchor (W2; ONE pinned stage 2026-07-17): a project
  // machine contain-fits its band, and on the live layout every band takes
  // IDENTICAL absolute geometry inside its always-pinned body — one constant
  // machine slot across all four beats, so no beat boundary can ever move
  // the machine vertically. The band is then read in SETTLED coordinates
  // (its offset inside the body, which pins at viewport top 0): while the
  // section scrolls in or out the target stays the settled slot instead of
  // riding with the page, so entry/exit is a morph through material, not a
  // translation. The static fallback keeps the live rect — riding with the
  // document is normal flow there. Final world-space, like caseMobilePose.
  // Null for non-machine states, on desktop (the band is display: none), or
  // while the band is unmeasurable — callers fall back to the legacy
  // responsive multipliers there.
  private journeyMobilePose(
    stateIndex: number,
    carrier: { x: number; y: number; scale: number },
  ): { x: number; y: number; scale: number } | null {
    if (!VISUAL_LAYOUT.isProjectJourneyState(stateIndex)) return null;
    const machine = machineForState(stateIndex);
    const projectIndex = VISUAL_LAYOUT.projectIndex(stateIndex);
    if (machine === undefined || projectIndex === null) return null;
    this.journeyStages ??= Array.from(
      document.querySelectorAll<HTMLElement>(".project__stage"),
    );
    const stage = this.journeyStages[projectIndex];
    if (stage === undefined) return null;
    const rect = stage.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return null;
    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const state = STATES[stateIndex];
    // Mirror the render-time mobile camera modifiers (update(): cameraZ * 1.05, fov + 4).
    const halfHeight = Math.tan(((state.cameraFov + 4) * Math.PI) / 360) * (state.cameraZ * 1.05);
    const halfWidth = halfHeight * this.camera.aspect;
    const extent = this.machineExtent(machine.kind, machine.focused);
    const centerXPx = rect.left + rect.width / 2;
    const centerYPx = measureWorkStage() !== null
      ? stage.offsetTop + rect.height / 2
      : rect.top + rect.height / 2;
    const bandCenterX = ((centerXPx / viewportWidth) * 2 - 1) * halfWidth;
    const bandCenterY = (1 - (centerYPx / viewportHeight) * 2) * halfHeight;
    const bandHalfWidth = (rect.width / viewportWidth) * halfWidth;
    const bandHalfHeight = (rect.height / viewportHeight) * halfHeight;
    const scale = JOURNEY_MOBILE_FILL
      * Math.min(bandHalfWidth / extent.halfX, bandHalfHeight / extent.halfY);
    const pose = carrier;
    pose.x = bandCenterX - extent.centerX * scale;
    pose.y = bandCenterY - extent.centerY * scale;
    pose.scale = scale;
    return pose;
  }

  update(frame: ThreadFrame): ThreadUpdate {
    const caseActive = frame.caseView.kind === "case";
    const clampedPosition = clamp(frame.statePosition, 0, JOURNEY_STATE_COUNT - 1);
    const journeyFrom = Math.min(JOURNEY_STATE_COUNT - 1, Math.floor(clampedPosition));
    const journeyTo = Math.min(JOURNEY_STATE_COUNT - 1, journeyFrom + 1);
    // J6 fix (2026-07-15, diagnosis .nuke/awwwards-pass/exec-smooth §J6): the
    // case travel used to snap to journeyState(project) the frame caseView
    // flipped, discarding the scroll pose's residual blend and bridge
    // materials — a one-frame scramble at open t≈0 and the reverse snap at
    // close complete. Instead the travel runs in two segments of progress P:
    //   P < SETTLE   — scroll formulas on the CAPTURED (from, to, rawMix),
    //                  rawMix easing to its dominant end, so P=0 is exactly
    //                  the pre-open pose and P=SETTLE is exactly a pure state;
    //   P ≥ SETTLE   — the plain travel dominant → caseState.
    // Close reverses through the same mapping back to the captured pose.
    if (!caseActive) {
      this.caseSeed = null;
    } else if (this.caseSeed === null) {
      this.caseSeed = {
        from: journeyFrom,
        to: journeyTo,
        rawMix: clamp(clampedPosition - journeyFrom),
      };
    }
    const CASE_SETTLE = 0.3;
    // N10 (2026-07-16 night, user-directed): the journey→case travel finishes
    // here, before the quiet resolve below begins — the machine is already at
    // rest in its case pose when it fades into view behind the leaving drain.
    const CASE_TRAVEL_END = 0.75;
    const caseProgress = caseActive ? clamp(frame.caseView.progress) : 0;
    // Next-case handoff (Phase C part 2): a case-state → case-state travel on
    // its own scalar, layered over the settled case (progress stays 1 under
    // it) — handoff p=0 is exactly case A's pose and p=1 exactly case B's, so
    // neither end can snap (the J6 rule extended to the handoff).
    const caseHandoff = caseActive ? frame.caseView.handoff ?? null : null;
    const handoffP = caseHandoff !== null ? clamp(caseHandoff.progress) : 0;
    const handoffLive = caseHandoff !== null && handoffP > 0;
    const seed = this.caseSeed;
    const seedDominant01 = seed !== null && seed.rawMix >= 0.5 ? 1 : 0;
    // travelMode = segment 2 (the actual journey→case travel); segment 1 keeps
    // scroll semantics so every bridge/pulse formula stays continuous.
    const travelMode = handoffLive
      || (caseActive && (seed === null || caseProgress >= CASE_SETTLE));
    const fromIndex = handoffLive && caseActive
      ? VISUAL_LAYOUT.caseState(frame.caseView.projectIndex)
      : caseActive && seed !== null
        ? travelMode
          ? (seedDominant01 === 1 ? seed.to : seed.from)
          : seed.from
        : journeyFrom;
    const toIndex = handoffLive
      ? VISUAL_LAYOUT.caseState(caseHandoff.toProjectIndex)
      : caseActive && seed !== null
        ? travelMode
          ? VISUAL_LAYOUT.caseState(frame.caseView.projectIndex)
          : seed.to
        : journeyTo;
    const rawMix = handoffLive
      ? handoffP
      : caseActive && seed !== null
        ? travelMode
          ? Math.min(1, (caseProgress - CASE_SETTLE) / (CASE_TRAVEL_END - CASE_SETTLE))
          : lerp(seed.rawMix, seedDominant01, caseProgress / CASE_SETTLE)
        : clampedPosition - journeyFrom;
    const mix = smooth(rawMix);
    const from = STATES[fromIndex];
    const to = STATES[toIndex];
    const caseStateIndex = caseActive
      ? VISUAL_LAYOUT.caseState(frame.caseView.projectIndex)
      : -1;
    const caseMachine = caseStateIndex >= 0 ? machineForState(caseStateIndex) : undefined;
    const casePose = caseActive && caseMachine !== undefined
      ? frame.mobile
        ? this.caseDockPose(caseMachine.kind, caseStateIndex, true)
          ?? this.caseMobilePose(caseMachine.kind, caseStateIndex)
        : this.caseDockPose(caseMachine.kind, caseStateIndex, false)
      : null;
    // The handoff's destination machine gets its own pose, written into a
    // second carrier so the two caseDockPose calls never alias.
    const handoffStateIndex = handoffLive
      ? VISUAL_LAYOUT.caseState(caseHandoff.toProjectIndex)
      : -1;
    const handoffMachine = handoffStateIndex >= 0 ? machineForState(handoffStateIndex) : undefined;
    const handoffPose = handoffLive && handoffMachine !== undefined
      ? frame.mobile
        ? this.caseDockPose(handoffMachine.kind, handoffStateIndex, true, this.handoffPoseCarrier)
          ?? this.caseMobilePose(handoffMachine.kind, handoffStateIndex, this.handoffPoseCarrier)
        : this.caseDockPose(handoffMachine.kind, handoffStateIndex, false, this.handoffPoseCarrier)
      : null;
    // Mobile journey machines take their band pose (W2) unless the endpoint
    // is already case-posed (the open/close travel's case end).
    const fromJourneyPose = frame.mobile && !(casePose !== null && fromIndex === caseStateIndex)
      ? this.journeyMobilePose(fromIndex, this.journeyFromCarrier)
      : null;
    const toJourneyPose = frame.mobile
      && !(handoffPose !== null && toIndex === handoffStateIndex)
      && !(casePose !== null && toIndex === caseStateIndex)
      ? this.journeyMobilePose(toIndex, this.journeyToCarrier)
      : null;
    const fromX = casePose !== null && fromIndex === caseStateIndex
      ? casePose.x
      : fromJourneyPose !== null ? fromJourneyPose.x : from.x;
    const fromY = casePose !== null && fromIndex === caseStateIndex
      ? casePose.y
      : fromJourneyPose !== null ? fromJourneyPose.y : from.y;
    const fromScale = casePose !== null && fromIndex === caseStateIndex
      ? casePose.scale
      : fromJourneyPose !== null ? fromJourneyPose.scale : from.scale;
    const toX = handoffPose !== null && toIndex === handoffStateIndex
      ? handoffPose.x
      : casePose !== null && toIndex === caseStateIndex
        ? casePose.x
        : toJourneyPose !== null ? toJourneyPose.x : to.x;
    const toY = handoffPose !== null && toIndex === handoffStateIndex
      ? handoffPose.y
      : casePose !== null && toIndex === caseStateIndex
        ? casePose.y
        : toJourneyPose !== null ? toJourneyPose.y : to.y;
    const toScale = handoffPose !== null && toIndex === handoffStateIndex
      ? handoffPose.scale
      : casePose !== null && toIndex === caseStateIndex
        ? casePose.scale
        : toJourneyPose !== null ? toJourneyPose.scale : to.scale;
    // Mobile pose endpoints are final world-space (caseDockPose / band pose) —
    // they must not pick up the responsive journey multipliers. Unposed
    // endpoints keep them per endpoint, so the open/close travel lerps
    // captured-scroll-pose → posed end exactly (J6: P=0 is the pre-open pose,
    // close reverses).
    const fromPosed = frame.mobile && (
      (casePose !== null && fromIndex === caseStateIndex)
      || fromJourneyPose !== null
    );
    const toPosed = frame.mobile && (
      (handoffPose !== null && toIndex === handoffStateIndex)
      || (casePose !== null && toIndex === caseStateIndex)
      || toJourneyPose !== null
    );
    const transitionStrength = travelMode
      ? 1
      : fromIndex === toIndex ? 0 : (TRANSITION_STRENGTHS[fromIndex] ?? 0);
    const baseSurface = lerp(from.material.surface, to.material.surface, mix);
    const baseWire = lerp(from.material.wire, to.material.wire, mix);
    const basePoints = lerp(from.material.points, to.material.points, mix);
    const baseGlyphs = lerp(from.material.glyphs, to.material.glyphs, mix);
    const baseDissolve = lerp(from.material.dissolve, to.material.dissolve, mix);
    const betweenProjects = !travelMode
      && VISUAL_LAYOUT.isProjectJourneyState(fromIndex)
      && VISUAL_LAYOUT.isProjectJourneyState(toIndex);
    const surfaceBridge = Math.max(
      from.material.surface * (1 - stage(0.06, 0.26, rawMix)),
      to.material.surface * stage(betweenProjects ? 0.62 : 0.78, betweenProjects ? 0.84 : 0.96, rawMix),
    );
    // The connective wire pulse belongs to the early ribbon states only. The
    // machines are typographic objects: their samples sit at hash-scattered
    // positions, so a generic neighbor wire flashed over their travel is the
    // full-viewport hairball the jury flagged at open/close and condense.
    const wirePulse = machineForState(fromIndex) === undefined
      && machineForState(toIndex) === undefined
      ? pulse(0.1, 0.22, 0.36, 0.5, rawMix) * 0.96
      : 0;
    const wireBridge = Math.max(
      from.material.wire * (1 - stage(0.24, 0.46, rawMix)),
      to.material.wire * stage(betweenProjects ? 0.48 : 0.6, betweenProjects ? 0.72 : 0.86, rawMix),
      wirePulse,
    );
    const pointBridge = Math.max(
      from.material.points * (1 - stage(0.36, 0.58, rawMix)),
      to.material.points * stage(0.5, 0.76, rawMix),
      pulse(0.28, 0.4, 0.54, 0.68, rawMix),
    );
    const glyphBridge = Math.max(
      baseGlyphs,
      pulse(0.4, 0.5, 0.64, 0.76, rawMix),
    );
    const dissolveBridge = Math.max(
      baseDissolve,
      betweenProjects
        ? pulse(0.54, 0.6, 0.65, 0.72, rawMix) * 0.68
        : pulse(0.52, 0.61, 0.7, 0.82, rawMix) * 0.93,
    );
    const surface = lerp(baseSurface, surfaceBridge, transitionStrength);
    const wire = lerp(baseWire, wireBridge, transitionStrength);
    const points = lerp(basePoints, pointBridge, transitionStrength);
    const glyphs = lerp(baseGlyphs, glyphBridge, transitionStrength);
    const dissolve = lerp(baseDissolve, dissolveBridge, transitionStrength);
    const deerTransition = !caseActive && journeyFrom === 0;
    // Desktop hero→about: the strands finish their debris→loom travel while
    // the deer's glyph stream is still landing on them (the segment's low
    // bridge strength would otherwise leave them drifting until rawMix 1).
    const geometryMorph = travelMode
      ? smooth(rawMix)
      : deerTransition && !frame.mobile
        ? stage(0.26, 0.72, rawMix)
        : lerp(rawMix, stage(0.42, 0.72, rawMix), transitionStrength);
    const pointScatter = pulse(0.34, 0.43, 0.56, 0.67, rawMix)
      * (travelMode ? 0.2 : 0.12)
      * transitionStrength;
    // Near-threshold flip, not a long lerp: the wide 0.44-0.56 band let a
    // mid-transition park rest the page on 50% gray (jury). The 0.03 ramp is
    // 2-3 frames of damped scroll — reads as a theme snap, never rests gray,
    // and unlike a hard step can only partial-swing if rawMix hovers at 0.5.
    const inversionMix = stage(0.485, 0.515, rawMix);
    const inversion = lerp(from.inverted ? 1 : 0, to.inverted ? 1 : 0, inversionMix);
    const responsiveScale = frame.mobile
      ? lerp(MOBILE_SCALES[fromIndex], MOBILE_SCALES[toIndex], mix)
      : 1;
    const responsiveX = frame.mobile ? 0.42 : 1;
    // Pull the about loom toward centre on phones narrower than the approved
    // band, weighted by the loom's presence in the current pair (state 1) so
    // the containment ramps in with the morph and back out into the instrument
    // beat, and by viewport width so 390px is an exact no-op.
    const loomWeight = (fromIndex === 1 ? 1 - mix : 0) + (toIndex === 1 ? mix : 0);
    const narrowViewport = clamp(
      (LOOM_X_CONTAIN_REF - window.innerWidth)
        / (LOOM_X_CONTAIN_REF - LOOM_X_CONTAIN_MIN),
    );
    const loomXDamp = frame.mobile
      ? 1 - LOOM_X_CONTAIN * narrowViewport * loomWeight
      : 1;
    // 0 on desktop and on the approved 390px band, ramping to 1 at ≤375px —
    // the same width gate the loom containment uses, so every narrow-phone
    // adjustment leaves 390x844 untouched.
    const narrowMobile = frame.mobile ? narrowViewport : 0;
    const stateWeight = (states: readonly number[]): number => (
      (states.includes(fromIndex) ? 1 - mix : 0)
      + (states.includes(toIndex) ? mix : 0)
    );
    const diffWeight = stateWeight(VISUAL_KIND_STATES.diffraction);
    const relayWeight = stateWeight(VISUAL_KIND_STATES.relay);
    const nukeWeight = stateWeight(VISUAL_KIND_STATES.reactor);
    const constellationWeight = stateWeight(VISUAL_KIND_STATES.constellation);
    const instrumentWeight = stateWeight([2]);
    const enteringReactor = !REACTOR_JOURNEY_STATES.includes(fromIndex)
      && REACTOR_JOURNEY_STATES.includes(toIndex);
    const leavingReactor = REACTOR_JOURNEY_STATES.includes(fromIndex)
      && !REACTOR_JOURNEY_STATES.includes(toIndex);
    const nukePresence = travelMode
      ? nukeWeight
      : enteringReactor
        ? stage(0.22, 0.68, rawMix)
        : leavingReactor
          ? 1 - stage(0.72, 0.98, rawMix)
          : nukeWeight;
    const motionTime = frame.motionEnabled ? frame.time : 0;
    const deerExplode = deerTransition ? stage(0.06, 0.9, rawMix) : 1;
    // The deer shell (deerField) supports the hero's volume, but on narrow
    // phones the glyph specimen carries the whole read and the shell only
    // scatters its low legs into a disconnected dust field below the forming
    // ribbon (SE pass, 2026-07-18). Retire it earlier as the viewport narrows
    // so it is gone before it strands — the hero (rawMix 0) is untouched, and
    // the window collapses to the approved 0.58→0.96 at ≥390px wide.
    const deerVisibility = deerTransition
      ? (1 - stage(
          lerp(0.58, 0.34, narrowMobile),
          lerp(0.96, 0.62, narrowMobile),
          rawMix,
        )) * this.intro
      : 0;
    // The hero hands off as a relay: the ribbon rises early and runs denser
    // (wire/points/glyphs) exactly while the deer's characters are still in
    // the air, relaxing into the settled about profile by the end of the
    // segment. The arrival fill used to be desktop-only (only desktop has the
    // landing stream), but the pinned mobile about stage exposed the
    // handoff's midpoint — the rain finished before the ribbon inked in,
    // leaving a blank beat on a held stage — so it runs on both profiles.
    // Reduced motion still snaps statePosition to integers, where the pulse
    // is zero.
    const threadPresence = deerTransition
      ? frame.mobile ? stage(0.34, 0.8, rawMix) : stage(0.3, 0.62, rawMix)
      : 1;
    const arrival = deerTransition
      ? pulse(0.46, 0.66, 0.94, 1, rawMix)
      : 0;
    const previewDelta = this.lastPreviewTime === 0
      ? 0
      : Math.min(0.05, Math.max(0, frame.time - this.lastPreviewTime));
    this.lastPreviewTime = frame.time;
    const previewEase = 1 - Math.exp(-previewDelta * 11);
    const previewTarget = this.materialPreview === null
      ? this.previewProfile
      : MATERIAL_PREVIEW_PROFILES[this.materialPreview];
    const previewMixTarget = this.materialPreview === null ? 0 : 1;
    this.previewProfile.surface = lerp(this.previewProfile.surface, previewTarget.surface, previewEase);
    this.previewProfile.wire = lerp(this.previewProfile.wire, previewTarget.wire, previewEase);
    this.previewProfile.points = lerp(this.previewProfile.points, previewTarget.points, previewEase);
    this.previewProfile.glyphs = lerp(this.previewProfile.glyphs, previewTarget.glyphs, previewEase);
    this.previewProfile.dissolve = lerp(this.previewProfile.dissolve, previewTarget.dissolve, previewEase);
    this.previewMix = lerp(
      this.previewMix,
      previewMixTarget,
      previewEase,
    );
    const previewAnimating = Math.abs(this.previewMix - previewMixTarget) > 0.001
      || Math.abs(this.previewProfile.surface - previewTarget.surface) > 0.001
      || Math.abs(this.previewProfile.wire - previewTarget.wire) > 0.001
      || Math.abs(this.previewProfile.points - previewTarget.points) > 0.001
      || Math.abs(this.previewProfile.glyphs - previewTarget.glyphs) > 0.001
      || Math.abs(this.previewProfile.dissolve - previewTarget.dissolve) > 0.001;
    const previewInfluence = caseActive ? 0 : instrumentWeight * this.previewMix;
    const resolvedSurface = lerp(surface, this.previewProfile.surface, previewInfluence);
    const resolvedWire = lerp(wire, this.previewProfile.wire, previewInfluence);
    const resolvedPoints = lerp(points, this.previewProfile.points, previewInfluence);
    const resolvedGlyphs = lerp(glyphs, this.previewProfile.glyphs, previewInfluence);
    const resolvedDissolve = lerp(dissolve, this.previewProfile.dissolve, previewInfluence);
    // Quiet resolve (N10, 2026-07-16 night, user-directed): the machine is not
    // a mid-flight spectacle. It fades out as the drain front leaves the
    // clicked row, travels unseen, and resolves quietly in the case background
    // — already at rest in its docked pose — as the drain exit uncovers the
    // settled page. Pure in caseProgress, so the reverse-played close fades it
    // out under the returning drain and resolves it back near its index pose
    // as the wipe retreats. The settled case scroll holds BRIGHT (quiet = 1 at
    // progress 1), and the next-case handoff is untouched (progress stays 1
    // under it) — on mobile too, now that the frame is a full-width band under
    // the hero copy (W2).
    const caseQuiet = caseActive
      ? 1 - stage(0.06, CASE_SETTLE, caseProgress) * (1 - stage(0.78, 0.98, caseProgress))
      : 1;
    const caseMaterialPresence = (caseActive
      ? lerp(1, CASE_MACHINE_BRIGHT, smooth(Math.min(1, caseProgress / CASE_SETTLE)))
      : 1) * caseQuiet;
    // A whisper of recession while a mobile machine holds its band — the copy
    // above never overlaps it (W2), so the old 0.45 texture-dim is gone.
    const machineWeight = Math.max(diffWeight, relayWeight, nukeWeight, constellationWeight);
    const materialPresence = caseMaterialPresence
      * (frame.mobile && !caseActive ? 1 - machineWeight * 0.12 : 1)
      * (1 - this.contactResolve);

    this.uniforms.uFromLayer.value = fromIndex;
    this.uniforms.uToLayer.value = toIndex;
    this.uniforms.uMorph.value = geometryMorph;
    // Machine drift: deterministic in the scroll position, so scrubbing
    // back replays exactly; the time term idles only while motion is on.
    this.uniforms.uFlow.value = motionTime * 0.5 + clampedPosition * 2.4;
    const surfaceValue = resolvedSurface * this.intro * threadPresence;
    const wireValue = clamp(resolvedWire + arrival * 0.4) * this.intro * threadPresence;
    const pointsValue = clamp(resolvedPoints + arrival * 0.8) * this.intro * threadPresence;
    this.uniforms.uPointScatter.value = pointScatter;
    this.uniforms.uSurface.value = surfaceValue;
    this.uniforms.uWire.value = wireValue;
    this.uniforms.uPoints.value = pointsValue;
    this.uniforms.uMaterialOpacity.value = materialPresence;
    this.uniforms.uGlyphs.value = Math.max(resolvedGlyphs, arrival * 0.92);
    this.uniforms.uDissolve.value = resolvedDissolve;
    this.setForegroundTone(inversion);

    this.surface.visible = surfaceValue > 0.002;
    this.wire.visible = wireValue > 0.002;
    this.points.visible = pointsValue > 0.002;

    if (this.deerField !== null) {
      const introScatter = 1 - this.intro;
      this.deerField.root.visible = deerVisibility > 0.002;
      this.deerField.surfaceMaterial.uniforms.uOpacity.value = deerVisibility * 0.42;
      this.deerField.wireMaterial.opacity = deerVisibility
        * lerp(0.34, 0.56, deerExplode);
      this.deerField.pointMaterial.opacity = deerVisibility
        * lerp(0.42, 0.88, deerExplode);
      this.deerField.root.position.set(
        0.25,
        (frame.mobile ? -1.43 : -0.34)
          + (frame.motionEnabled ? Math.sin(motionTime * 0.37) * 0.025 : 0),
        0,
      );
      this.deerField.root.rotation.set(
        frame.motionEnabled ? Math.sin(motionTime * 0.23) * 0.018 : 0,
        Math.PI
          + (frame.motionEnabled ? Math.sin(motionTime * 0.19) * 0.045 : 0),
        frame.motionEnabled ? Math.cos(motionTime * 0.29) * 0.012 : 0,
      );
      for (const fragment of this.deerField.fragments) {
        const drift = frame.motionEnabled
          ? Math.sin(motionTime * 0.72 + fragment.phase) * 0.012 * (1 - deerExplode)
          : 0;
        fragment.root.position.copy(fragment.basePosition)
          .addScaledVector(fragment.scatter, introScatter * 3.8)
          .addScaledVector(fragment.direction, deerExplode * 4.8 + drift);
        const rotationProgress = introScatter + deerExplode * 0.82;
        fragment.root.rotation.set(
          fragment.baseRotation.x + fragment.spin.x * rotationProgress,
          fragment.baseRotation.y + fragment.spin.y * rotationProgress,
          fragment.baseRotation.z + fragment.spin.z * rotationProgress,
        );
      }
    }
    if (fromPosed || toPosed) {
      // Mobile case travel: per-endpoint multipliers (posed ends are final).
      // x/y match the legacy formulas exactly on the unposed end; scale is a
      // lerp of per-endpoint products, which is why the legacy branch below
      // stays verbatim for the pure-journey case.
      this.root.position.set(
        lerp(fromPosed ? fromX : fromX * 0.42, toPosed ? toX : toX * 0.42, mix),
        lerp(
          fromPosed ? fromY : fromY + MOBILE_Y_OFFSETS[fromIndex],
          toPosed ? toY : toY + MOBILE_Y_OFFSETS[toIndex],
          mix,
        ),
        0,
      );
    } else {
      this.root.position.set(
        lerp(fromX, toX, mix) * responsiveX * loomXDamp,
        lerp(fromY, toY, mix)
          + (frame.mobile ? lerp(MOBILE_Y_OFFSETS[fromIndex], MOBILE_Y_OFFSETS[toIndex], mix) : 0),
        0,
      );
    }
    const motionScale = frame.motionEnabled
      ? 1 + Math.sin(motionTime * 0.72) * (0.004 + diffWeight * 0.009 + relayWeight * 0.006)
      : 1;
    const scale = (fromPosed || toPosed
      ? lerp(
          fromPosed ? fromScale : fromScale * MOBILE_SCALES[fromIndex],
          toPosed ? toScale : toScale * MOBILE_SCALES[toIndex],
          mix,
        )
      : lerp(fromScale, toScale, mix) * responsiveScale)
      * (0.72 + this.intro * 0.28)
      * motionScale;
    this.root.scale.setScalar(scale);
    // Beat-hold clamps (2026-07-18, user-directed "nie lubimy skakania", SE
    // pass): each ≤52rem beat ducks the ribbon below ONE static, live-measured
    // line, weighted by the state's presence AND that beat's SCROLL-driven hold
    // (frame.beatHolds). The hold ramps in before the copy inks and out past
    // release, so the pose docks on scroll — never on ink — and holds one line
    // through the whole beat. Ink no longer weights the clamp, so the copy-free
    // morph beat, the about statement→record seam and the ink settle leave the
    // ribbon perfectly still. Translate only, never scale (user-directed
    // 2026-07-17: shrinking the ribbon to fit the band read as a toy).
    if (frame.mobile) {
      const viewportHeight = Math.max(1, window.innerHeight);
      // Mirror the render-time mobile camera modifiers (cameraZ * 1.05, fov + 4).
      const halfHeight = Math.tan(((lerp(from.cameraFov, to.cameraFov, mix) + 4) * Math.PI) / 360)
        * (lerp(from.cameraZ, to.cameraZ, mix) * 1.05);
      // Blend-weighted top, not max(): the geometry lerps sample-wise on
      // geometryMorph, so lerping the state tops on the same scalar stays an
      // upper bound (norm convexity) AND chains across segment boundaries —
      // max() switched members at statePosition 1 (debris state 0 leaving the
      // pair) and popped the clamped ribbon ~45px right at the about heading.
      // Never key the envelope to the debris state (0): its scattered particle
      // extent is far larger than the docked loom, so on the about entry it
      // spiked the dock line and dropped the ribbon ~20px, then let it rise
      // back up exactly as the statement inked — the same ink-time motion this
      // fix removes. State 0 only appears copy-dark (the deer→loom morph), so
      // clamping fromIndex to the loom keeps the dock still across the ink flip.
      const envelopeFromIndex = Math.max(fromIndex, 1);
      const ribbonTop = this.root.position.y
        + lerp(this.stateTop(envelopeFromIndex), this.stateTop(toIndex), geometryMorph) * scale;
      let push = 0;
      // Floored clear line: on short viewports a copy line can sit at or past
      // the screen edge, and an unfloored target would push the whole ribbon
      // out of the frame — keep at least MIN_RECORD_BAND_PX of viewport.
      const duckBelow = (lineBottomPx: number, weight: number): void => {
        const clearPx = Math.min(lineBottomPx + 30, viewportHeight - MIN_RECORD_BAND_PX);
        const clearY = (1 - (clearPx / viewportHeight) * 2) * halfHeight;
        if (ribbonTop > clearY) push = Math.max(push, (ribbonTop - clearY) * weight);
      };
      // The dock weight is the beat hold ALONE — not stateWeight × hold. The
      // hold is the plateau that keeps the dock still through the beat, while
      // stateWeight([1]) is a triangle peaking at statePosition 1 (mid-hold),
      // so multiplying by it would ramp the clamp AFTER the dock completes and
      // drift the ribbon ~14px across the inked hold (measured live). The hold
      // is already 0 outside its beat, so it gates the clamp on its own.
      // State 1 (about): ONE static line — the pinned body's content bottom.
      // Both grid-stacked pages align to the same top, so the body bottom is
      // the deeper (taller) page's laid-out bottom = max(statement, record)
      // bottom. Read off the body, which carries no reveal transform, so the
      // ±24px per-page reveal never drifts the dock line: one line for the
      // whole hold, statement AND record, killing the ink-time step.
      if (frame.beatHolds.about > 0.001) {
        this.profileCopy ??= document.querySelector<HTMLElement>(".chapter-copy--profile");
        const rect = this.profileCopy?.getBoundingClientRect();
        if (rect !== undefined && rect.height > 8) duckBelow(rect.bottom, frame.beatHolds.about);
      }
      // State 2 (instrument): ONE static line — the instrument copy's bottom
      // (below the material-switcher buttons and status line). The copy is
      // sticky and settled through the beat, so its bottom is stationary; the
      // hold docks the disc clear of the pinned controls (SE collision fix).
      if (frame.beatHolds.instrument > 0.001) {
        this.instrumentCopy ??= document.querySelector<HTMLElement>(".chapter-copy--instrument");
        const rect = this.instrumentCopy?.getBoundingClientRect();
        if (rect !== undefined && rect.height > 8) duckBelow(rect.bottom, frame.beatHolds.instrument);
      }
      this.root.position.y -= push;
      // Measured work-index (state 3) band alignment (2026-07-17, fourth pass;
      // reveal choreography 2026-07-18). The static 1.15/-3.32 pose fits the
      // 390x844 band, but the directory bottom is px-fixed while the camera
      // scales with viewport height, so a constant pose rode UP over the "04"
      // row (a project link — geometry may not obscure it) on short viewports
      // and opened dead air on tall ones. Reading the live directory rect and
      // seating the orbit's envelope top a fixed gap under its bottom rule
      // holds that gap on every height. The alignment is now weighted by the
      // beat's SCROLL hold as well as the state presence: with the hold ramping
      // in across the beat ENTRY (while the directory is still dark), the orbit
      // ENTERS at its natural higher pose and settles DOWN into the band as the
      // directory prints, instead of snapping below the fold on approach (SE:
      // the orbit and directory were never co-visible). Falls back to the
      // static pose when the rect is unmeasurable (SSR / mid-boot). The
      // directory pins while the stage is held, so the target is stationary
      // through the whole beat-0 travel.
      const workWeight = stateWeight([3]) * frame.beatHolds.work;
      if (workWeight > 0.001) {
        this.workDirectory ??= document.querySelector<HTMLElement>("#work-directory");
        const directoryRect = this.workDirectory?.getBoundingClientRect();
        if (directoryRect !== undefined && directoryRect.height > 8) {
          const viewportHeight = Math.max(1, window.innerHeight);
          // Mirror the render-time mobile camera modifiers (cameraZ * 1.05, fov + 4).
          const halfHeight = Math.tan(((lerp(from.cameraFov, to.cameraFov, mix) + 4) * Math.PI) / 360)
            * (lerp(from.cameraZ, to.cameraZ, mix) * 1.05);
          const clearY = (1 - ((directoryRect.bottom + WORK_INDEX_BAND_GAP_PX) / viewportHeight) * 2)
            * halfHeight;
          const envelopeTop = lerp(this.stateTop(fromIndex), this.stateTop(toIndex), geometryMorph) * scale;
          const targetY = clearY - envelopeTop;
          this.root.position.y += (targetY - this.root.position.y) * workWeight;
        }
      }
    }
    this.root.rotation.set(
      lerp(from.rotationX, to.rotationX, mix)
        - frame.pointer.y * (frame.mobile ? 0 : 0.004)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.29) * (0.018 + diffWeight * 0.025) : 0)
        + (frame.motionEnabled ? Math.cos(motionTime * 0.23) * relayWeight * 0.015 : 0),
      lerp(from.rotationY, to.rotationY, mix)
        + frame.pointer.x * (frame.mobile ? 0 : 0.007)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.21) * (0.026 + diffWeight * 0.04) : 0)
        + (frame.motionEnabled ? Math.cos(motionTime * 0.31) * relayWeight * 0.02 : 0),
      lerp(from.rotationZ, to.rotationZ, mix)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.18) * 0.012 : 0)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.41) * relayWeight * 0.05 : 0)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.16) * nukeWeight * 0.035 : 0),
    );

    const atomOpacity = nukePresence * this.intro * materialPresence;
    this.atomicField.root.visible = atomOpacity > 0.01;
    for (const [index, orbit] of this.atomicField.orbits.entries()) {
      // The dotted glyph orbit carries the ellipse now; the continuous line
      // rings would double it, so only the moving electrons remain.
      orbit.ringMaterial.opacity = 0;
      orbit.electronMaterial.opacity = atomOpacity * 0.94;
      const electronAngle = orbit.phase + motionTime * orbit.speed;
      orbit.electron.position.set(
        Math.cos(electronAngle) * orbit.radiusX,
        Math.sin(electronAngle) * orbit.radiusY,
        Math.sin(electronAngle * 2 + index) * 0.08,
      );
      orbit.group.rotation.set(
        orbit.rotationX + (frame.motionEnabled ? Math.sin(motionTime * 0.19 + index) * 0.04 : 0),
        orbit.rotationY + (frame.motionEnabled ? Math.cos(motionTime * 0.17 + index) * 0.05 : 0),
        orbit.rotationZ + (frame.motionEnabled ? Math.sin(motionTime * 0.13 + index) * 0.03 : 0),
      );
    }

    this.camera.position.z = lerp(from.cameraZ, to.cameraZ, mix) * (frame.mobile ? 1.05 : 1);
    const cameraFov = lerp(from.cameraFov, to.cameraFov, mix) + (frame.mobile ? 4 : 0);
    if (Math.abs(cameraFov - this.lastCameraFov) > 0.01) {
      this.camera.fov = cameraFov;
      this.camera.updateProjectionMatrix();
      this.lastCameraFov = cameraFov;
    }
    return {
      inversion,
      animate: previewAnimating || (
        frame.motionEnabled && (
          deerVisibility > 0.002
          || instrumentWeight > 0.04
          || diffWeight > 0.04
          || relayWeight > 0.04
          || constellationWeight > 0.04
          || nukePresence > 0.04
        )
      ),
    };
  }

  dispose(): void {
    this.targetTexture.dispose();
    this.glyphTargetTexture.dispose();
    this.atlas.dispose();
    this.surfaceGeometry.dispose();
    this.wireGeometry.dispose();
    this.pointGeometry.dispose();
    this.surfaceMaterial.dispose();
    this.wireMaterial.dispose();
    this.pointMaterial.dispose();
    if (this.deerField !== null) {
      for (const geometry of this.deerField.geometries) geometry.dispose();
      this.deerField.surfaceMaterial.dispose();
      this.deerField.wireMaterial.dispose();
      this.deerField.pointMaterial.dispose();
    }
    for (const orbit of this.atomicField.orbits) {
      orbit.ringGeometry.dispose();
      orbit.ringMaterial.dispose();
      orbit.electronGeometry.dispose();
      orbit.electronMaterial.dispose();
    }
    this.root.clear();
  }
}
