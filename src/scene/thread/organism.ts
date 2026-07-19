import {
  BufferGeometry,
  CanvasTexture,
  DataArrayTexture,
  DoubleSide,
  GLSL3,
  Group,
  LineSegments,
  Mesh,
  Points,
  ShaderMaterial,
  Vector2,
  type PerspectiveCamera,
} from "three";
import type { CaseMotion } from "../../shared/case-motion";
import { dockCondense } from "../constellation/geometry";
import { PROJECTS, type ProjectVisualKind } from "../../shared/projects";
import {
  LANE_MIN,
  LANE_SPAN,
  RETURN_MAX,
  RETURN_SPAN,
  sampleMachine,
} from "../machines/sample";
import type { MachineKind } from "../machines/contract";
import { clamp, smooth } from "../scalar-math";
import { measureWorkStage } from "../../shared/work-stage";
import type { MaterialPreviewMode } from "../material-preview";
import {
  createVisualStateManifest,
  expandVisualStateValues,
} from "./layout";
import { createThreadTargets } from "./targets";
import { createThreadGeometry } from "./geometry";
import { createAtomicField, type AtomicField } from "./atomic-field";
import { createDeerField, type DeerField } from "./deer-field";
import { THREAD_SHADER_SOURCES } from "./shaders";

const VISUAL_MANIFEST = createVisualStateManifest(PROJECTS);
const VISUAL_LAYOUT = VISUAL_MANIFEST.layout;
const { journeyStateCount: JOURNEY_STATE_COUNT, stateCount: STATE_COUNT } = VISUAL_LAYOUT;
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

type MaterialProfile = {
  readonly surface: number;
  readonly wire: number;
  readonly points: number;
  readonly glyphs: number;
  readonly dissolve: number;
};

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

export type ThreadFrame = {
  readonly statePosition: number;
  readonly pointer: Vector2;
  readonly mobile: boolean;
  readonly time: number;
  readonly motionEnabled: boolean;
  readonly caseView: CaseMotion;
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

export class ThreadOrganism {
  readonly root = new Group();

  private readonly targetTexture: DataArrayTexture;
  private readonly glyphTargetTexture: DataArrayTexture;
  private readonly atlas: CanvasTexture;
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
  private disposed = false;

  constructor(
    private readonly camera: PerspectiveCamera,
    deerSource: Group,
    options?: { deerShell?: boolean },
  ) {
    this.strands = 48;
    this.samples = 128;
    const samples = this.samples;
    const targets = createThreadTargets(this.strands, samples);
    this.targetTexture = targets.targetTexture;
    this.glyphTargetTexture = targets.glyphTargetTexture;
    this.atlas = targets.atlas;
    const geometry = createThreadGeometry(this.strands, samples);
    this.surfaceGeometry = geometry.surfaceGeometry;
    this.wireGeometry = geometry.wireGeometry;
    this.pointGeometry = geometry.pointGeometry;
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
      vertexShader: THREAD_SHADER_SOURCES.ribbonVertex,
      fragmentShader: THREAD_SHADER_SOURCES.surfaceFragment,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      side: DoubleSide,
      toneMapped: false,
    });
    this.wireMaterial = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: THREAD_SHADER_SOURCES.wireVertex,
      fragmentShader: THREAD_SHADER_SOURCES.wireFragment,
      glslVersion: GLSL3,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.pointMaterial = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: THREAD_SHADER_SOURCES.pointVertex,
      fragmentShader: THREAD_SHADER_SOURCES.pointFragment,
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
    const caseHandoff = caseActive ? frame.caseView.handoff : null;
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
    if (this.disposed) return;
    this.disposed = true;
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
