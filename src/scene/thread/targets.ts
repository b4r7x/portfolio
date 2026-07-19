import {
  CanvasTexture,
  DataArrayTexture,
  FloatType,
  LinearFilter,
  NearestFilter,
  NoColorSpace,
  RedFormat,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { dockCondense } from "../constellation/geometry";
import { PROJECTS } from "../../shared/projects";
import { sampleMachine } from "../machines/sample";
import { packMachineAux, type MachineKind } from "../machines/contract";
import { clamp, smooth } from "../scalar-math";
import { createVisualStateManifest } from "./layout";

const VISUAL_MANIFEST = createVisualStateManifest(PROJECTS);
const STATE_COUNT = VISUAL_MANIFEST.layout.stateCount;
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

const STATE_PHRASES = VISUAL_MANIFEST.phrases;

const GLYPH_INDEX = new Map(GLYPHS.map((glyph, index) => [glyph, index]));

type Position = readonly [number, number, number];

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

function buildTargetTexture(strands: number, samples: number): DataArrayTexture {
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

function buildGlyphTargetTexture(strands: number, samples: number): DataArrayTexture {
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

function buildGlyphAtlas(): CanvasTexture {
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


export type ThreadTargetResources = {
  readonly targetTexture: DataArrayTexture;
  readonly glyphTargetTexture: DataArrayTexture;
  readonly atlas: CanvasTexture;
};

export function createThreadTargets(strands: number, samples: number): ThreadTargetResources {
  return {
    targetTexture: buildTargetTexture(strands, samples),
    glyphTargetTexture: buildGlyphTargetTexture(strands, samples),
    atlas: buildGlyphAtlas(),
  };
}
