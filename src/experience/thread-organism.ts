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
  Vector4,
  type PerspectiveCamera,
} from "three";
import { PROJECTS, type ProjectVisualKind } from "./data";
import { clamp, smooth } from "./math";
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
  "*", "+", "-", "_", "|", "=", ":", ".", "#", "?", ",", ";",
  "!", "&", "@", "$", "%",
] as const;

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
  readonly wrap: number;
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
    wrap: 0.38,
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
    wrap: 0.28,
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
    wrap: 0.62,
    inverted: false,
    material: { surface: 0.04, wire: 1, points: 0.18, glyphs: 0.12, dissolve: 0 },
  },
  {
    x: 0.68,
    y: 0.05,
    scale: 0.76,
    rotationX: -0.16,
    rotationY: 0.38,
    rotationZ: 0.06,
    cameraZ: 10.7,
    cameraFov: 34,
    wrap: 0.46,
    inverted: true,
    material: { surface: 0.06, wire: 0.2, points: 0.72, glyphs: 0.58, dissolve: 0.03 },
  },
  {
    x: 0.56,
    y: 0,
    scale: 0.84,
    rotationX: 0.05,
    rotationY: -0.24,
    rotationZ: -0.03,
    cameraZ: 10.5,
    cameraFov: 33,
    wrap: 0.72,
    inverted: false,
    material: { surface: 0.08, wire: 0.5, points: 0.72, glyphs: 0.94, dissolve: 0.02 },
  },
  {
    x: -1.3,
    y: 0.02,
    scale: 0.62,
    rotationX: -0.08,
    rotationY: 0.2,
    rotationZ: 0.02,
    cameraZ: 10.5,
    cameraFov: 33,
    wrap: 0.82,
    inverted: true,
    material: { surface: 0.16, wire: 0.56, points: 0.52, glyphs: 0.66, dissolve: 0 },
  },
  {
    x: 0.56,
    y: 0.02,
    scale: 0.92,
    rotationX: 0.32,
    rotationY: -0.42,
    rotationZ: -0.08,
    cameraZ: 10.3,
    cameraFov: 32,
    wrap: 0.62,
    inverted: false,
    material: { surface: 0, wire: 0.42, points: 0.5, glyphs: 1, dissolve: 0.03 },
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
    wrap: 0.92,
    inverted: false,
    material: { surface: 0, wire: 0.12, points: 1, glyphs: 1, dissolve: 0.46 },
  },
  {
    x: 0,
    y: 0,
    scale: 1.22,
    rotationX: 0.08,
    rotationY: -0.12,
    rotationZ: 0.03,
    cameraZ: 9.4,
    cameraFov: 36,
    wrap: 0,
    inverted: false,
    material: { surface: 0.03, wire: 0.58, points: 0.78, glyphs: 1, dissolve: 0.02 },
  },
  {
    x: 0,
    y: 0,
    scale: 1.18,
    rotationX: -0.12,
    rotationY: 0.08,
    rotationZ: 0,
    cameraZ: 9.6,
    cameraFov: 35,
    wrap: 0,
    inverted: false,
    material: { surface: 0.16, wire: 0.62, points: 0.5, glyphs: 0.68, dissolve: 0 },
  },
  {
    x: 0,
    y: 0,
    scale: 1.26,
    rotationX: 0.18,
    rotationY: -0.2,
    rotationZ: -0.04,
    cameraZ: 9.2,
    cameraFov: 37,
    wrap: 0,
    inverted: false,
    material: { surface: 0, wire: 0.36, points: 0.58, glyphs: 1, dissolve: 0.02 },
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
} satisfies Readonly<Record<ProjectVisualKind, readonly number[]>>;

const REACTOR_JOURNEY_STATES = PROJECTS.flatMap((project, projectIndex) => (
  project.visual.kind === "reactor" ? [VISUAL_LAYOUT.journeyState(projectIndex)] : []
));

export type ThreadCaseView =
  | { readonly kind: "index" }
  | {
      readonly kind: "case";
      readonly projectIndex: number;
      readonly progress: number;
    };

export type ThreadFrame = {
  readonly statePosition: number;
  readonly pointer: Vector2;
  readonly copyRect: Vector4;
  readonly mobile: boolean;
  readonly time: number;
  readonly motionEnabled: boolean;
  readonly caseView: ThreadCaseView;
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

function normalizedIndex(index: number, count: number): number {
  return count <= 1 ? 0.5 : index / (count - 1);
}

function sampleDiffractionReview(
  t: number,
  edge: number,
  strandIndex: number,
  strandCount: number,
  focused: boolean,
): Position {
  const shellCount = Math.max(12, Math.floor(strandCount * 0.7));
  if (strandIndex < shellCount) {
    const latitudeMix = normalizedIndex(strandIndex, shellCount);
    const latitude = (latitudeMix - 0.5) * Math.PI * 0.9;
    const longitude = t * TAU + (latitudeMix - 0.5) * 0.48;
    const fiveFold = Math.cos(longitude * 5 + latitude * 1.7);
    const fracture = Math.exp(-(((t - 0.5) / 0.075) ** 2));
    const radius = (focused ? 2.58 : 2.18)
      + fiveFold * (focused ? 0.28 : 0.22)
      + Math.sin(longitude * 3 - latitude * 4) * 0.09;
    const latitudeRadius = Math.cos(latitude) * radius;
    return [
      Math.cos(longitude) * latitudeRadius * 1.08
        + fracture * Math.sin(latitude * 4) * (focused ? 0.58 : 0.38),
      Math.sin(latitude) * radius * 1.08 + edge * 0.024,
      Math.sin(longitude) * latitudeRadius * 0.9
        + fracture * (latitudeMix - 0.5) * (focused ? 1.1 : 0.72),
    ];
  }

  const lensCount = strandCount - shellCount;
  const lensStrand = strandIndex - shellCount;
  const lensIndex = Math.min(4, Math.floor((lensStrand * 5) / lensCount));
  const lensStart = Math.floor((lensIndex * lensCount) / 5);
  const lensEnd = Math.max(lensStart + 1, Math.floor(((lensIndex + 1) * lensCount) / 5));
  const layer = normalizedIndex(lensStrand - lensStart, lensEnd - lensStart);
  const angle = t * TAU + layer * 0.12;
  const fan = (lensIndex - 2) * (focused ? 0.23 : 0.19);
  const offset = (lensIndex - 2) * (focused ? 0.26 : 0.2);
  const radius = (focused ? 2.92 : 2.5) + layer * 0.12 + edge * 0.018;
  const across = Math.cos(angle) * radius;
  return [
    offset * Math.cos(fan) + across * Math.sin(fan),
    Math.sin(angle) * radius * 0.96,
    offset * Math.sin(fan) + across * Math.cos(fan),
  ];
}

function sampleCompilerRelay(
  t: number,
  edge: number,
  strandIndex: number,
  strandCount: number,
  focused: boolean,
): Position {
  const flowCount = Math.max(12, Math.floor(strandCount * 0.72));
  const gateCount = strandCount - flowCount;

  if (strandIndex < flowCount) {
    const bundleIndex = Math.min(2, Math.floor((strandIndex * 3) / flowCount));
    const bundleStart = Math.floor((bundleIndex * flowCount) / 3);
    const bundleEnd = Math.max(bundleStart + 1, Math.floor(((bundleIndex + 1) * flowCount) / 3));
    const layer = normalizedIndex(strandIndex - bundleStart, bundleEnd - bundleStart);
    const gateOne = Math.exp(-(((t - 0.25) / 0.085) ** 2));
    const gateTwo = Math.exp(-(((t - 0.52) / 0.075) ** 2));
    const gateThree = Math.exp(-(((t - 0.79) / 0.085) ** 2));
    const contraction = 1 - Math.max(gateOne, gateTwo, gateThree) * 0.62;
    const radial = ((focused ? 1.3 : 1.08) + (layer - 0.5) * 0.34) * contraction;
    const angle = t * TAU * (focused ? 1.28 : 1.05)
      + bundleIndex * TAU / 3
      + (layer - 0.5) * 0.34;
    return [
      (t - 0.5) * (focused ? 8.4 : 7.2),
      Math.cos(angle) * radial + Math.sin(t * TAU) * 0.12 + edge * 0.024,
      Math.sin(angle) * radial * 0.88,
    ];
  }

  const gateStrand = strandIndex - flowCount;
  const gateIndex = Math.min(2, Math.floor((gateStrand * 3) / gateCount));
  const gateStart = Math.floor((gateIndex * gateCount) / 3);
  const gateEnd = Math.max(gateStart + 1, Math.floor(((gateIndex + 1) * gateCount) / 3));
  const layer = normalizedIndex(gateStrand - gateStart, gateEnd - gateStart);
  const perimeter = (t + layer * 0.018) * 4;
  const side = Math.min(3, Math.floor(perimeter));
  const along = perimeter - side;
  const radius = (focused ? 0.72 : 0.58) + layer * (focused ? 0.31 : 0.24);
  let gateY: number;
  let gateZ: number;
  if (side === 0) {
    gateY = -radius + along * radius * 2;
    gateZ = -radius;
  } else if (side === 1) {
    gateY = radius;
    gateZ = -radius + along * radius * 2;
  } else if (side === 2) {
    gateY = radius - along * radius * 2;
    gateZ = radius;
  } else {
    gateY = -radius;
    gateZ = radius - along * radius * 2;
  }
  const diamondY = (gateY - gateZ) * 0.707_1;
  const diamondZ = (gateY + gateZ) * 0.707_1;
  return [
    (gateIndex - 1) * (focused ? 2.28 : 1.94),
    diamondY + edge * 0.02,
    diamondZ,
  ];
}

function sampleReactorMark(
  t: number,
  edge: number,
  strandIndex: number,
  strandCount: number,
  focused: boolean,
): Position {
  const ringCount = Math.max(6, Math.floor(strandCount * 0.22));
  if (strandIndex < ringCount) {
    const containmentStart = Math.max(3, Math.floor(ringCount * 0.7));
    const containment = strandIndex >= containmentStart;
    const localIndex = containment ? strandIndex - containmentStart : strandIndex;
    const localCount = containment ? ringCount - containmentStart : containmentStart;
    const local = normalizedIndex(localIndex, localCount);
    const radius = containment
      ? (focused ? 3.05 : 2.56) + local * (focused ? 0.22 : 0.16)
      : 0.2 + local * (focused ? 0.72 : 0.56);
    const angle = t * TAU + local * 0.12;
    return [
      Math.cos(angle) * (radius + edge * 0.02),
      Math.sin(angle) * (radius + edge * 0.02),
      (local - 0.5) * (focused ? 0.9 : 0.42),
    ];
  }

  const bladeStrands = strandCount - ringCount;
  const bladeStrand = strandIndex - ringCount;
  const bladeIndex = Math.min(2, Math.floor((bladeStrand * 3) / bladeStrands));
  const bladeStart = Math.floor((bladeIndex * bladeStrands) / 3);
  const bladeEnd = Math.max(bladeStart + 1, Math.floor(((bladeIndex + 1) * bladeStrands) / 3));
  const bladeLayer = normalizedIndex(bladeStrand - bladeStart, bladeEnd - bladeStart);
  const center = -Math.PI / 2 + bladeIndex * TAU / 3;
  const span = focused ? 0.94 : 0.82;
  const start = center - span / 2;
  const end = center + span / 2;
  const inner = (focused ? 0.88 : 0.72) + bladeLayer * 0.08;
  const outer = (focused ? 2.88 : 2.34) + bladeLayer * 0.11;
  let angle: number;
  let radius: number;
  if (t < 0.18) {
    angle = start;
    radius = lerp(inner, outer, t / 0.18);
  } else if (t < 0.58) {
    angle = lerp(start, end, (t - 0.18) / 0.4);
    radius = outer;
  } else if (t < 0.76) {
    angle = end;
    radius = lerp(outer, inner, (t - 0.58) / 0.18);
  } else {
    angle = lerp(end, start, (t - 0.76) / 0.24);
    radius = inner;
  }
  angle += focused ? Math.sin(t * Math.PI) * (bladeLayer - 0.5) * 0.2 : 0;
  radius += edge * 0.022;
  return [
    Math.cos(angle) * radius,
    Math.sin(angle) * radius,
    (bladeLayer - 0.5) * (focused ? 1.36 : 0.58) + Math.sin(angle * 3) * 0.1,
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
  strandCount: number,
): Position {
  const referenceState = VISUAL_MANIFEST.referenceStateIndices[state];
  if (referenceState === undefined) throw new RangeError(`Unsupported visual state: ${state}`);

  switch (referenceState) {
    case 0: return sampleDebris(t, strand, edge, strandIndex);
    case 1: return sampleLoom(t, strand, edge);
    case 2: return sampleAperture(t, strand, edge);
    case 3: return sampleOrbit(t, strand, edge);
    case 4: return sampleDiffractionReview(t, edge, strandIndex, strandCount, false);
    case 5: return sampleCompilerRelay(t, edge, strandIndex, strandCount, false);
    case 6: return sampleReactorMark(t, edge, strandIndex, strandCount, false);
    case 7: return sampleCursor(t, strand, edge, strandIndex, sampleIndex);
    case 8: return sampleDiffractionReview(t, edge, strandIndex, strandCount, true);
    case 9: return sampleCompilerRelay(t, edge, strandIndex, strandCount, true);
    case 10: return sampleReactorMark(t, edge, strandIndex, strandCount, true);
    default: return [0, 0, 0];
  }
}

function createTargetTexture(strands: number, samples: number): DataArrayTexture {
  const rows = strands * 2;
  const data = new Float32Array(samples * rows * STATE_COUNT * 4);

  for (let state = 0; state < STATE_COUNT; state += 1) {
    for (let strandIndex = 0; strandIndex < strands; strandIndex += 1) {
      const strand = strands === 1 ? 0 : strandIndex / (strands - 1);
      for (let edgeIndex = 0; edgeIndex < 2; edgeIndex += 1) {
        const edge = edgeIndex === 0 ? -1 : 1;
        const row = strandIndex * 2 + edgeIndex;
        for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
          const t = sampleIndex / (samples - 1);
          const position = sampleTarget(
            state,
            t,
            strand,
            edge,
            strandIndex,
            sampleIndex,
            strands,
          );
          const offset = (((state * rows + row) * samples + sampleIndex) * 4);
          data[offset] = position[0];
          data[offset + 1] = position[1];
          data[offset + 2] = position[2];
          data[offset + 3] = 1;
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
    const phrase = STATE_PHRASES[state];
    if (phrase === undefined) throw new RangeError(`Missing glyph phrase for state: ${state}`);
    for (let strand = 0; strand < strands; strand += 1) {
      for (let sample = 0; sample < samples; sample += 1) {
        const glyph = phrase[(sample + strand * 3) % phrase.length];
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
  const wrap = new Float32Array(count);

  let vertex = 0;
  for (let strand = 0; strand < strands; strand += 1) {
    const strandDelay = hashUnit(strand, 19);
    const wrapWeight = 0.76 + hashUnit(strand, 31) * 0.24;
    for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
      for (let edge = 0; edge < 2; edge += 1) {
        sample[vertex] = sampleIndex;
        row[vertex] = strand * 2 + edge;
        delay[vertex] = strandDelay * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
        rank[vertex] = hashUnit(vertex, 47);
        wrap[vertex] = wrapWeight;
        vertex += 1;
      }
    }
  }

  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
  geometry.setAttribute("aRow", new BufferAttribute(row, 1));
  geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
  geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
  geometry.setAttribute("aWrapWeight", new BufferAttribute(wrap, 1));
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

function createWireGeometry(strands: number, samples: number): BufferGeometry {
  const geometry = new BufferGeometry();
  setRibbonAttributes(geometry, strands, samples);
  const indices: number[] = [];
  for (let strand = 0; strand < strands; strand += 1) {
    const start = strand * samples * 2;
    for (let sample = 0; sample < samples - 1; sample += 1) {
      const left = start + sample * 2;
      const right = left + 1;
      indices.push(left, left + 2, right, right + 2);
      if (sample % 8 === 0) indices.push(left, right);
    }
  }
  geometry.setIndex(indices);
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
  const wrap = new Float32Array(count);

  let vertex = 0;
  for (let strandIndex = 0; strandIndex < strands; strandIndex += 1) {
    const strandDelay = hashUnit(strandIndex, 19);
    const wrapWeight = 0.76 + hashUnit(strandIndex, 31) * 0.24;
    for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
      sample[vertex] = sampleIndex;
      strand[vertex] = strandIndex;
      delay[vertex] = strandDelay * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
      rank[vertex] = hashUnit(vertex, 47);
      scale[vertex] = 0.76 + hashUnit(vertex, 71) * 0.48;
      wrap[vertex] = wrapWeight;
      vertex += 1;
    }
  }

  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
  geometry.setAttribute("aStrand", new BufferAttribute(strand, 1));
  geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
  geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
  geometry.setAttribute("aScale", new BufferAttribute(scale, 1));
  geometry.setAttribute("aWrapWeight", new BufferAttribute(wrap, 1));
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
  context.font = '400 54px "Fragment Mono", ui-monospace, monospace';
  context.textAlign = "center";
  context.textBaseline = "middle";
  GLYPHS.forEach((glyph, index) => {
    const column = index % ATLAS_COLUMNS;
    const row = Math.floor(index / ATLAS_COLUMNS);
    context.fillText(glyph, column * cell + cell / 2, row * cell + cell / 2 + 1);
  });
  const atlas = new CanvasTexture(canvas);
  atlas.colorSpace = NoColorSpace;
  atlas.minFilter = LinearFilter;
  atlas.magFilter = LinearFilter;
  atlas.generateMipmaps = false;
  atlas.needsUpdate = true;
  return atlas;
}

const shaderHelpers = /* glsl */ `
  uniform highp sampler2DArray uTargets;
  uniform int uFromLayer;
  uniform int uToLayer;
  uniform float uMorph;
  uniform vec4 uCopyRect;
  uniform float uWrapStrength;

  vec3 readTarget(int layer, int sampleIndex, int rowIndex) {
    return texelFetch(uTargets, ivec3(sampleIndex, rowIndex, layer), 0).xyz;
  }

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

  vec3 morphPosition(int sampleIndex, int rowIndex, float delay) {
    vec3 fromPosition = readTarget(uFromLayer, sampleIndex, rowIndex);
    vec3 toPosition = readTarget(uToLayer, sampleIndex, rowIndex);
    float mixValue = delayedMorph(delay);
    vec3 position = mix(fromPosition, toPosition, mixValue);
    float travel = min(distance(fromPosition, toPosition), 2.4);
    float strandIndex = floor(float(rowIndex) * 0.5);
    position += hashDirection(vec2(strandIndex, 17.0))
      * sin(mixValue * 3.14159265)
      * travel
      * 0.045;
    return position;
  }

  vec4 wrapCopy(vec4 clipPosition, float wrapWeight) {
    vec2 ndc = clipPosition.xy / max(clipPosition.w, 0.0001);
    vec2 center = (uCopyRect.xy + uCopyRect.zw) * 0.5;
    vec2 halfSize = max((uCopyRect.zw - uCopyRect.xy) * 0.5, vec2(0.04)) + vec2(0.055, 0.07);
    vec2 delta = ndc - center;
    float edgeDistance = max(abs(delta.x) / halfSize.x, abs(delta.y) / halfSize.y);
    float influence = (1.0 - smoothstep(0.2, 1.75, edgeDistance))
      * wrapWeight
      * uWrapStrength;
    vec2 direction = normalize(delta + vec2(0.0001, 0.0002));
    ndc += direction * influence * 0.085;
    clipPosition.xy = ndc * clipPosition.w;
    return clipPosition;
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
  in float aWrapWeight;
  out vec3 vViewPosition;
  out float vRank;
  out vec2 vThreadUv;
  ${shaderHelpers}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int rowIndex = int(aRow + 0.5);
    vec3 objectPosition = morphPosition(sampleIndex, rowIndex, aDelay);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = wrapCopy(clipPosition, aWrapWeight);
    vViewPosition = viewPosition.xyz;
    vRank = aRank;
    vThreadUv = vec2(aSample * 0.03125, aRow * 0.071);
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
  out vec4 outputColor;
  ${fragmentMaterialHelpers}

  void main() {
    if (vRank > uWire || vRank < uDissolve) discard;
    outputColor = vec4(vec3(uForeground), 0.78 * uMaterialOpacity);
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
  in float aWrapWeight;
  out float vRank;
  out float vGlyphFrom;
  out float vGlyphTo;
  out float vGlyphMix;
  ${shaderHelpers}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int strandIndex = int(aStrand + 0.5);
    vec3 left = morphPosition(sampleIndex, strandIndex * 2, aDelay);
    vec3 right = morphPosition(sampleIndex, strandIndex * 2 + 1, aDelay);
    vec3 objectPosition = (left + right) * 0.5;
    objectPosition += hashDirection(vec2(float(strandIndex), 29.0))
      * uPointScatter
      * (0.72 + sin(float(sampleIndex) * 0.19) * 0.28);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = wrapCopy(clipPosition, aWrapWeight);
    gl_PointSize = uPointSize * aScale * clamp(8.2 / max(-viewPosition.z, 0.1), 0.6, 1.7);
    vRank = aRank;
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
    vGlyphMix = delayedMorph(aDelay);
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
    vec2 pointUv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
    float circle = 1.0 - smoothstep(0.28, 0.5, length(pointUv - 0.5));
    float glyph = mix(
      glyphAlpha(vGlyphFrom, pointUv),
      glyphAlpha(vGlyphTo, pointUv),
      vGlyphMix
    );
    float alpha = mix(circle, glyph, uGlyphs);
    if (alpha < 0.08) discard;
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
  const definitions = [
    { radiusX: 3.5, radiusY: 1.12, speed: 0.62, phase: 0.2, x: 0.18, y: 0.34, z: 0.08 },
    { radiusX: 3.28, radiusY: 1.3, speed: -0.48, phase: 2.4, x: 1.02, y: -0.46, z: 0.92 },
    { radiusX: 3.64, radiusY: 1.02, speed: 0.39, phase: 4.1, x: -0.88, y: 0.7, z: -0.72 },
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
  private readonly deerField: DeerField;
  private readonly strands: number;
  private intro = 0;
  private lastCameraFov = -1;
  private materialPreview: MaterialPreviewMode | null = null;
  private previewMix = 0;
  private previewProfile: MaterialProfile = { ...MATERIAL_PREVIEW_PROFILES.wire };
  private lastPreviewTime = 0;

  constructor(
    private readonly camera: PerspectiveCamera,
    deerSource: Group,
  ) {
    this.strands = 48;
    const samples = 128;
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
      uPointScatter: { value: 0 },
      uCopyRect: { value: new Vector4(-0.2, -0.2, 0.2, 0.2) },
      uMaterialOpacity: { value: 1 },
      uWrapStrength: { value: 0 },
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
      vertexShader: ribbonVertexShader,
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
    this.deerField = createDeerField(deerSource);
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
      this.deerField.root,
    );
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
      this.deerField.root,
    ] as const;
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
    this.uniforms.uPointSize.value = (mobile ? 9 : 11) * pixelRatio;
    this.deerField.pointMaterial.size = mobile ? 0.026 : 0.032;
    this.deerField.root.scale.setScalar(
      (mobile ? 4.1 : 5.2) * this.deerField.scaleNormalizer,
    );
    for (const orbit of this.atomicField.orbits) {
      orbit.electronMaterial.size = mobile ? 0.095 : 0.12;
    }
  }

  update(frame: ThreadFrame): ThreadUpdate {
    const caseActive = frame.caseView.kind === "case";
    const clampedPosition = clamp(frame.statePosition, 0, JOURNEY_STATE_COUNT - 1);
    const journeyFrom = Math.min(JOURNEY_STATE_COUNT - 1, Math.floor(clampedPosition));
    const journeyTo = Math.min(JOURNEY_STATE_COUNT - 1, journeyFrom + 1);
    const fromIndex = caseActive
      ? VISUAL_LAYOUT.journeyState(frame.caseView.projectIndex)
      : journeyFrom;
    const toIndex = caseActive
      ? VISUAL_LAYOUT.caseState(frame.caseView.projectIndex)
      : journeyTo;
    const rawMix = caseActive
      ? clamp(frame.caseView.progress)
      : clampedPosition - journeyFrom;
    const mix = smooth(rawMix);
    const from = STATES[fromIndex];
    const to = STATES[toIndex];
    const transitionStrength = caseActive
      ? 1
      : fromIndex === toIndex ? 0 : (TRANSITION_STRENGTHS[fromIndex] ?? 0);
    const baseSurface = lerp(from.material.surface, to.material.surface, mix);
    const baseWire = lerp(from.material.wire, to.material.wire, mix);
    const basePoints = lerp(from.material.points, to.material.points, mix);
    const baseGlyphs = lerp(from.material.glyphs, to.material.glyphs, mix);
    const baseDissolve = lerp(from.material.dissolve, to.material.dissolve, mix);
    const betweenProjects = !caseActive
      && VISUAL_LAYOUT.isProjectJourneyState(fromIndex)
      && VISUAL_LAYOUT.isProjectJourneyState(toIndex);
    const surfaceBridge = Math.max(
      from.material.surface * (1 - stage(0.06, 0.26, rawMix)),
      to.material.surface * stage(betweenProjects ? 0.62 : 0.78, betweenProjects ? 0.84 : 0.96, rawMix),
    );
    const wireBridge = Math.max(
      from.material.wire * (1 - stage(0.24, 0.46, rawMix)),
      to.material.wire * stage(betweenProjects ? 0.48 : 0.6, betweenProjects ? 0.72 : 0.86, rawMix),
      pulse(0.1, 0.22, 0.36, 0.5, rawMix) * 0.96,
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
    const geometryMorph = caseActive
      ? smooth(rawMix)
      : lerp(rawMix, stage(0.42, 0.72, rawMix), transitionStrength);
    const pointScatter = pulse(0.34, 0.43, 0.56, 0.67, rawMix)
      * (caseActive ? 0.2 : 0.12)
      * transitionStrength;
    const inversionMix = stage(0.44, 0.56, rawMix);
    const inversion = lerp(from.inverted ? 1 : 0, to.inverted ? 1 : 0, inversionMix);
    const responsiveScale = frame.mobile
      ? lerp(MOBILE_SCALES[fromIndex], MOBILE_SCALES[toIndex], mix)
      : 1;
    const responsiveX = frame.mobile ? 0.42 : 1;
    const stateWeight = (states: readonly number[]): number => (
      (states.includes(fromIndex) ? 1 - mix : 0)
      + (states.includes(toIndex) ? mix : 0)
    );
    const diffWeight = stateWeight(VISUAL_KIND_STATES.diffraction);
    const relayWeight = stateWeight(VISUAL_KIND_STATES.relay);
    const nukeWeight = stateWeight(VISUAL_KIND_STATES.reactor);
    const instrumentWeight = stateWeight([2]);
    const enteringReactor = !REACTOR_JOURNEY_STATES.includes(fromIndex)
      && REACTOR_JOURNEY_STATES.includes(toIndex);
    const leavingReactor = REACTOR_JOURNEY_STATES.includes(fromIndex)
      && !REACTOR_JOURNEY_STATES.includes(toIndex);
    const nukePresence = caseActive
      ? nukeWeight
      : enteringReactor
        ? stage(0.22, 0.68, rawMix)
        : leavingReactor
          ? 1 - stage(0.72, 0.98, rawMix)
          : nukeWeight;
    const motionTime = frame.motionEnabled ? frame.time : 0;
    const deerTransition = !caseActive && journeyFrom === 0;
    const deerExplode = deerTransition ? stage(0.06, 0.9, rawMix) : 1;
    const deerVisibility = deerTransition
      ? (1 - stage(0.58, 0.96, rawMix)) * this.intro
      : 0;
    const threadPresence = deerTransition ? stage(0.34, 0.8, rawMix) : 1;
    const previewDelta = this.lastPreviewTime === 0
      ? 0
      : Math.min(0.05, Math.max(0, frame.time - this.lastPreviewTime));
    this.lastPreviewTime = frame.time;
    const previewEase = 1 - Math.exp(-previewDelta * 11);
    const previewTarget = this.materialPreview === null
      ? this.previewProfile
      : MATERIAL_PREVIEW_PROFILES[this.materialPreview];
    const previewMixTarget = this.materialPreview === null ? 0 : 1;
    this.previewProfile = {
      surface: lerp(this.previewProfile.surface, previewTarget.surface, previewEase),
      wire: lerp(this.previewProfile.wire, previewTarget.wire, previewEase),
      points: lerp(this.previewProfile.points, previewTarget.points, previewEase),
      glyphs: lerp(this.previewProfile.glyphs, previewTarget.glyphs, previewEase),
      dissolve: lerp(this.previewProfile.dissolve, previewTarget.dissolve, previewEase),
    };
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
    const caseMaterialPresence = caseActive
      ? lerp(1, 0.3, smooth(rawMix))
      : 1;

    this.uniforms.uFromLayer.value = fromIndex;
    this.uniforms.uToLayer.value = toIndex;
    this.uniforms.uMorph.value = geometryMorph;
    this.uniforms.uPointScatter.value = pointScatter;
    this.uniforms.uCopyRect.value.copy(frame.copyRect);
    this.uniforms.uWrapStrength.value = lerp(from.wrap, to.wrap, mix)
      * (caseActive ? 1 - mix : 1);
    this.uniforms.uSurface.value = resolvedSurface * this.intro * threadPresence;
    this.uniforms.uWire.value = resolvedWire * this.intro * threadPresence;
    this.uniforms.uPoints.value = resolvedPoints * this.intro * threadPresence;
    this.uniforms.uMaterialOpacity.value = caseMaterialPresence;
    this.uniforms.uGlyphs.value = resolvedGlyphs;
    this.uniforms.uDissolve.value = resolvedDissolve;
    const foreground = lerp(1, 35 / 255, inversion);
    this.uniforms.uForeground.value = foreground;

    this.surface.visible = resolvedSurface * this.intro * threadPresence > 0.002;
    this.wire.visible = resolvedWire * this.intro * threadPresence > 0.002;
    this.points.visible = resolvedPoints * this.intro * threadPresence > 0.002;

    const introScatter = 1 - this.intro;
    this.deerField.root.visible = deerVisibility > 0.002;
    this.deerField.surfaceMaterial.uniforms.uOpacity.value = deerVisibility * 0.42;
    this.deerField.surfaceMaterial.uniforms.uForeground.value = foreground;
    this.deerField.wireMaterial.color.setScalar(foreground);
    this.deerField.pointMaterial.color.setScalar(foreground);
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
    this.root.position.set(
      lerp(from.x, to.x, mix) * responsiveX,
      lerp(from.y, to.y, mix)
        + (frame.mobile ? lerp(MOBILE_Y_OFFSETS[fromIndex], MOBILE_Y_OFFSETS[toIndex], mix) : 0),
      0,
    );
    const motionScale = frame.motionEnabled
      ? 1 + Math.sin(motionTime * 0.72) * (0.004 + diffWeight * 0.009 + relayWeight * 0.006)
      : 1;
    const scale = lerp(from.scale, to.scale, mix)
      * responsiveScale
      * (0.72 + this.intro * 0.28)
      * motionScale;
    this.root.scale.setScalar(scale);
    this.root.rotation.set(
      lerp(from.rotationX, to.rotationX, mix)
        - frame.pointer.y * (frame.mobile ? 0 : 0.004)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.29) * (0.018 + diffWeight * 0.09) : 0)
        + (frame.motionEnabled ? Math.cos(motionTime * 0.23) * relayWeight * 0.06 : 0),
      lerp(from.rotationY, to.rotationY, mix)
        + frame.pointer.x * (frame.mobile ? 0 : 0.007)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.21) * (0.026 + diffWeight * 0.15) : 0)
        + (frame.motionEnabled ? Math.cos(motionTime * 0.31) * relayWeight * 0.08 : 0),
      lerp(from.rotationZ, to.rotationZ, mix)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.18) * 0.012 : 0)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.41) * relayWeight * 0.05 : 0)
        + (frame.motionEnabled ? Math.sin(motionTime * 0.16) * nukeWeight * 0.035 : 0),
    );

    const atomOpacity = nukePresence * this.intro * caseMaterialPresence;
    this.atomicField.root.visible = atomOpacity > 0.01;
    for (const [index, orbit] of this.atomicField.orbits.entries()) {
      orbit.ringMaterial.opacity = atomOpacity * (0.3 + index * 0.05);
      orbit.electronMaterial.opacity = atomOpacity * 0.94;
      const electronAngle = orbit.phase + motionTime * orbit.speed;
      orbit.electron.position.set(
        Math.cos(electronAngle) * orbit.radiusX,
        Math.sin(electronAngle) * orbit.radiusY,
        Math.sin(electronAngle * 2 + index) * 0.08,
      );
      orbit.group.rotation.set(
        orbit.rotationX + (frame.motionEnabled ? Math.sin(motionTime * 0.19 + index) * 0.08 : 0),
        orbit.rotationY + (frame.motionEnabled ? Math.cos(motionTime * 0.17 + index) * 0.09 : 0),
        orbit.rotationZ + (frame.motionEnabled ? Math.sin(motionTime * 0.13 + index) * 0.06 : 0),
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
    for (const geometry of this.deerField.geometries) geometry.dispose();
    this.deerField.surfaceMaterial.dispose();
    this.deerField.wireMaterial.dispose();
    this.deerField.pointMaterial.dispose();
    for (const orbit of this.atomicField.orbits) {
      orbit.ringGeometry.dispose();
      orbit.ringMaterial.dispose();
      orbit.electronGeometry.dispose();
      orbit.electronMaterial.dispose();
    }
    this.root.clear();
  }
}
