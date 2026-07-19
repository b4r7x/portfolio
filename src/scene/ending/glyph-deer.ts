import {
  Box3,
  CanvasTexture,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  NoColorSpace,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  BufferGeometry,
} from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clamp, smooth } from "../scalar-math";

const ATLAS_GRID = 8;
const ATLAS_CELL = 96;
const ATLAS_CHARS = "+-=/|\\:;#<>[]{}~^*·×01";
const ATLAS_FONT_LOAD = '700 72px "Fragment Mono"';

// The deer is typeset: a few thousand flat character quads sampled over the
// GLB surface, normalized to height 1.0. Three size classes give the texture
// typographic rhythm — sparse large anchors over a body of small glyphs.
const GLYPH_COUNT = 3000;

// THE DIFF ending. At the end of the scroll the settled deer is rewritten into
// a wolf head, framed as a git patch. The deer instances are partitioned once
// (from a seeded stream, so it is identical every load and reversible with the
// morph) into three diff roles: travelers flow deer -> wolf, deletions are
// struck out and sink away, additions ignite fresh at the wolf. Travel stays
// the majority so the metamorphosis dominates; deletions and additions are the
// diff's accents.
const END_DELETION_FRACTION = 0.22;
const END_ADDITION_FRACTION = 0.16;
const END_CLASS_TRAVEL = 0;
const END_CLASS_DELETION = 1;
const END_CLASS_ADDITION = 2;
// 240 deg yaw. At 225 the head sat too close to frontal and the muzzle
// foreshortened into a blob; 240 is the near-profile where the muzzle, jaw
// notch and both ears all separate, the flat neck cut stays edge-on and the
// snout aims left, back toward where the deer stood. (Yaw sweep evidence:
// .nuke/shots/wolf-yaw-fine.png.)
const WOLF_YAW = 4.19;
const WOLF_MODEL_URL = "3d/wolf_head.glb";

export type GlyphBlockDeerState = {
  time: number;
  intro: number;
  storm: number;
  stormOn: number;
  pulse: number;
  edgeRadius: Vector2;
  scatter: number;
  morph: number;
  morphOn: number;
  morphMatrix: Matrix4;
  morphFade: number;
  reassemble: number;
  paper: number;
  prism: number;
  splitX: number;
};

// The organism's strand centerlines for the state the metamorphosis lands
// on, in organism-local space (ThreadOrganism.strandCenters). RGBA float,
// laid out samples × strands.
export type StrandTargets = {
  readonly data: Float32Array;
  readonly strands: number;
  readonly samples: number;
};

export type GlyphBlockDeer = {
  readonly root: Group;
  readonly wolfAssetState: WolfAssetState;
  update(state: GlyphBlockDeerState): void;
  // Scrubs the ending deer -> wolf diff. A pure function of progress (0..1),
  // reversible both ways. A safe no-op until the wolf GLB has loaded (or if it
  // failed to load), so the deer simply holds.
  setWolfMorph(progress: number): void;
  dispose(): void;
};

export type WolfAssetState = "pending" | "ready" | "failed";

export type GlyphDeerAssetOptions = {
  readonly onWolfAssetStateChange: (state: "ready" | "failed") => void;
};

// Assembly order for the storm intro: the crown settles first and the deer
// completes downward, hooves last — mirroring the exit, where the legs erode
// first and the antler contour is the last thing holding shape. Position is
// in the normalized deer frame (height 1.0 centered at the origin); the seed
// softens the front so the wave reads organic, not sliced.
const ANATOMY_ALTITUDE_WEIGHT = 0.7;
const ANATOMY_SEED_WEIGHT = 0.3;

export function anatomyOrder(position: Vector3, seed: number): number {
  const altitude = Math.min(1, Math.max(0, position.y + 0.5));
  const order = ANATOMY_ALTITUDE_WEIGHT * (1 - altitude) + ANATOMY_SEED_WEIGHT * seed;
  return Math.min(1, Math.max(0, order));
}

// THE DIFF reassembly timeline, shared by main's render wiring. The footer
// approach is one overlapped sequence — machine erodes, glyphs stream, deer
// condenses — with no dead beat and no teleport:
//  - the end-pose blend settles early (mobile lifts the animal into its band
//    before any glyph mass exists; on desktop end pose == hero pose, no-op);
//  - desktop condenses across the whole segment, overlapping the erosion;
//  - mobile's rain rewind waits for the settled pose, so a half-built deer
//    never slides across the contact copy, and still lands exactly at 1 with
//    the document bottom so the wolf morph always starts from a finished deer.
export function endingPoseSettle(approach: number): number {
  return smooth(clamp(approach / 0.38));
}

export function endingReassemble(approach: number, mobile: boolean): number {
  return mobile
    ? smooth(clamp((approach - 0.32) / 0.68))
    : smooth(clamp(approach));
}

// Deterministic PRNG so the glyph cloud (fly-in directions, seeds, cells,
// shades, sizes, release order) is identical on every load.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const vertexShader = /* glsl */ `
  attribute vec2 aCell;
  attribute float aShade;
  attribute vec3 aDir;
  attribute float aSeed;
  attribute float aFall;
  attribute float aAnatomy;
  attribute float aPrintX;
  attribute vec3 aWolfTarget;
  attribute vec2 aEnd; // x: diff role (0 travel, 1 delete, 2 add), y: stagger hash

  uniform float uTime;
  uniform float uIntro;
  uniform float uStorm;
  uniform float uStormOn;
  uniform vec2 uEdgeRadius;
  uniform float uScatter;
  uniform float uMorph;
  uniform float uMorphOn;
  uniform sampler2D uMorphTargets;
  uniform sampler2D uReassembleTargets;
  uniform vec2 uMorphGrid;
  uniform mat4 uMorphMatrix;
  uniform float uMorphFade;
  uniform float uReassemble;
  uniform float uWolfMorph;
  uniform vec3 uWolfCenter;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFringe;
  varying float vFade;
  varying float vLock;
  varying float vEndBright;
  varying float vEndBurst;

  void main() {
    vUv = uv;
    vShade = aShade;

    // Staggered assembly: each glyph flies in from a scattered cloud. The storm
    // run prints the specimen behind a traveling wavefront — a horizontal
    // press-head (aPrintX, left->right, the direction the sheet later rolls)
    // crossed with the crown-down anatomy stagger so the front leans as it
    // sweeps. uStormOn = 0 keeps the original seed order bit-exact for mobile
    // and reduced motion.
    float printOrder = mix(aAnatomy, aPrintX, 0.55);
    float order = mix(aSeed, printOrder, uStormOn);
    // Per-glyph transit window. The storm run widens it (0.42 -> 0.62) so each
    // character visibly flies and locks over a longer stretch and its lock ridge
    // lingers. The k-driver is scaled by (0.55 + window), so the last glyph
    // (order = 1) still reaches k = 1 exactly at uIntro = 1 — the settled frame
    // is unchanged and the 0.55 spread (the print-head front) is preserved
    // rather than compressed. uStormOn = 0 keeps the window and driver bit-exact.
    float window = mix(0.42, 0.62, uStormOn);
    float k = smoothstep(
      order * 0.55,
      order * 0.55 + window,
      uIntro * mix(1.0, 0.55 + window, uStormOn)
    );

    // Lock ridge: a glyph flares to a bright press impression as it locks
    // (k crossing 0.5) and settles to its final ink. Across the staggered set
    // this is the print-head sweeping over the specimen. Sharpened so it stays
    // a ridge rather than a bloom; storm-gated so mobile/reduced never see it.
    vLock = uStormOn * pow(clamp(k * (1.0 - k) * 4.0, 0.0, 1.0), 2.5);

    // THE DIFF reassembly (footer approach): each glyph rewinds its OWN exit
    // channels inside a staggered window — crown first, hooves last — so the
    // deer re-forms as a positional event spread across the whole segment
    // instead of the old global gate, which pushed every glyph through the
    // narrow scatter-top appearance windows at once (a blink). A pure
    // function of uReassemble, so scrolling back up erodes along the same
    // per-glyph path.
    float build = smoothstep(
      (1.0 - aFall) * 0.55,
      (1.0 - aFall) * 0.55 + 0.45,
      uReassemble
    );
    // Footer regather gate: engages with the first sliver of uReassemble and
    // rides the whole reassembly, so the loom source swap, the on-loom tatter
    // and the transit condensation below never leak into the mid-page morph.
    float regather = smoothstep(0.0, 0.02, uReassemble);
    float scatter = uScatter * (1.0 - build);
    float morphFade = uMorphFade * (1.0 - build);

    // Scroll release: low glyphs let go first, so the deer erodes from the
    // legs upward and the antler contour is the last thing holding shape.
    // Everything below is a pure function of the uniforms, so scrubbing back
    // reassembles exactly.
    float r = smoothstep(aFall * 0.55, aFall * 0.55 + 0.3, scatter);

    // Metamorphosis progress: the thread organism materializes slightly
    // ahead of uMorph, so a released glyph leaves the fall and streams
    // toward strands that are already visibly rising. The release gate
    // keeps a fresh detachment tumbling before the current catches it;
    // uMorphOn = 0 keeps the plain fall on mobile and reduced motion.
    float m = uMorph * smoothstep(0.1, 0.85, r) * uMorphOn;
    // A glyph joining the organism settles: flicker, spin and swirl die down
    // and it re-solidifies as one thread of the ribbon before dissolving.
    float settle = smoothstep(0.45, 0.8, m);
    // Survivors: a small fraction of the deer stays woven into the ribbon
    // past the handoff, riding its strands, and only fades once the scroll
    // moves on (uMorphFade) — the two systems share the same characters.
    float survivor = step(fract(aSeed * 7.77), 0.08);

    // Decode flicker: a glyph that has not landed, or has detached, cycles
    // through atlas cells; a settled one shows its final character. The storm
    // run cycles slower so the streaming ASCII reads as characters, not static,
    // in flight; the legacy path (uStormOn = 0) keeps its original rate, and
    // either way a settled glyph has unsettled = 0 so the rate is invisible at
    // rest.
    float unsettled = max(1.0 - step(0.97, k), step(0.02, r) * (1.0 - settle));
    float flickerRate = mix(7.0 + aSeed * 9.0, 3.4 + aSeed * 4.4, uStormOn);
    float idx = floor(uTime * flickerRate + aSeed * 64.0);
    vec2 noiseCell = vec2(
      mod(idx, ${ATLAS_GRID}.0),
      mod(floor(idx / ${ATLAS_GRID}.0), ${ATLAS_GRID}.0)
    );
    vCell = mix(aCell, noiseCell, unsettled);

    // Spin on the way in and while falling. The footer regather damps it:
    // returning characters lay down into the deer instead of whirling home.
    float angle = (1.0 - k) * (aSeed - 0.5) * 6.0
      + r * (aSeed - 0.5) * 14.0 * (1.0 - 0.85 * settle) * (1.0 - 0.6 * regather);
    float ca = cos(angle);
    float sa = sin(angle);
    vec3 p = position;
    p.xy = mat2(ca, -sa, sa, ca) * p.xy;

    // Without the morph a glyph shrinks out late in its fall; with it the
    // glyph survives the whole transit, condenses toward thread-dash scale
    // as it settles, and shrinks out only at the very end of the segment
    // (keyed on uScatter, not m, so landed characters rest on the ribbon
    // instead of vanishing the moment they arrive). Survivors skip that and
    // shrink with their own late fade.
    float shrink = mix(
      1.0 - smoothstep(0.55, 1.0, r),
      (1.0 - 0.4 * settle)
        // Regathering glyphs ride the loom at near thread-dash scale so they
        // read as the machine's own material, growing back to deer scale only
        // as they detach and fly home (settle dies with r).
        * (1.0 - 0.38 * settle * regather)
        * (1.0 - smoothstep(0.86, 0.99, scatter) * (1.0 - survivor))
        * (1.0 - morphFade * survivor),
      uMorphOn
    );
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    // Storm transit reads as ASCII, not specks: a glyph flies in at ~0.68 of
    // its final size (up from 0.32) so the streaming characters are legible,
    // growing to exactly 1.0 as it locks (k = 1). It only exists once uStorm
    // has released it. Legacy fly-in (uStormOn = 0) keeps the original k scale.
    float grow = mix(k, min(1.0, 0.68 + 0.32 * k) * max(uStorm, k), uStormOn);
    // A glyph pops a hair oversized as the press-head stamps it, then settles.
    grow += vLock * 0.05;
    vec3 corner = (instanceMatrix * vec4(p * grow * shrink, 1.0)).xyz - center;

    // Fly-in paths. Legacy: a short straight drift from a scattered cloud.
    // Storm: spawn on an ellipse padded past the viewport (uEdgeRadius is in
    // deer-local units), then spiral inward. The storm alone pre-pulls every
    // sort a seed-varied fraction of the way in, so the frame fills with a
    // swirling current before the assembly wave (k) carries anything home —
    // without the pre-pull the whole cloud waits offscreen. The offset
    // rotates as the transit advances, with a perpendicular wobble peaking
    // mid-flight, so the sweep reads as currents, not straight rails.
    vec3 legacyDrift = aDir * (1.0 - k) * (0.5 + aSeed * 0.9);
    vec2 edgeDir = normalize(aDir.xy + vec2(1e-5));
    float kt = max(k, uStorm * (0.18 + 0.5 * fract(aSeed * 5.13)));
    float swirl = (1.0 - kt) * (aSeed - 0.5) * 2.2 * uStorm;
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec2 arc = mat2(cs, -sn, sn, cs) * (edgeDir * uEdgeRadius);
    vec3 stormDrift = vec3(arc, aDir.z * 1.4) * (1.0 - kt);
    vec2 perp = vec2(-edgeDir.y, edgeDir.x);
    stormDrift.xy += perp * sin(kt * 9.4 + aSeed * 31.0) * 0.35 * kt * (1.0 - kt) * uStorm;
    vec3 pos = center + mix(legacyDrift, stormDrift, uStormOn);

    // Fall: gravity pull plus one shared wind direction with a light sway, so
    // the collapse reads as rain, not an explosion. The morph path saturates
    // the drop above the viewport floor and leans the wind toward the
    // organism, so shed characters drift in-frame until the current takes
    // them instead of raining out of the page.
    float drop = r * r;
    float budget = max(center.y + 0.88, 0.0);
    // The regather squashes the plain fall (the mobile rewind path): the deer
    // condenses from a tight halo inside its stage band instead of trailing a
    // full-viewport rain column over the contact copy below.
    pos.y -= mix(
      drop * (0.9 + aSeed * 0.9) * (1.0 - 0.55 * regather),
      budget * (0.78 + 0.2 * aSeed) * (1.0 - exp(-2.6 * drop)),
      uMorphOn
    );
    pos.x += mix(drop * (0.2 + 0.28 * aSeed), -drop * (0.1 + 0.2 * aSeed), uMorphOn)
      + sin(r * 5.5 + aSeed * 37.0) * 0.05 * r;
    pos.z += sin(aSeed * 51.0 + r * 3.0) * 0.1 * r;

    // True targets: every glyph owns a slot on one of the organism's REAL
    // strands. uMorphTargets holds the about-state centerlines in organism
    // space and uMorphMatrix re-expresses them in deer space every frame,
    // so arrivals lie exactly on the ribbon's path as it materializes.
    // Survivors keep sliding gently along their strand after landing.
    float strandRow = floor(fract(aSeed * 17.3) * uMorphGrid.y);
    float slide = survivor * settle * sin(uTime * 0.4 + aSeed * 47.0) * 0.03;
    float tSlot = clamp(fract(aSeed * 61.7) + slide, 0.0, 1.0);
    float tScaled = tSlot * (uMorphGrid.x - 1.0);
    float tBase = floor(tScaled);
    float rowV = (strandRow + 0.5) / uMorphGrid.y;
    vec2 uvA = vec2((tBase + 0.5) / uMorphGrid.x, rowV);
    vec2 uvB = vec2((min(tBase + 1.0, uMorphGrid.x - 1.0) + 0.5) / uMorphGrid.x, rowV);
    vec3 aboutSlot = mix(texture2D(uMorphTargets, uvA).xyz, texture2D(uMorphTargets, uvB).xyz, tScaled - tBase);
    vec3 sourceSlot = mix(texture2D(uReassembleTargets, uvA).xyz, texture2D(uReassembleTargets, uvB).xyz, tScaled - tBase);
    // Mid-page the loom is the about-state strands the organism rises into;
    // over the footer the target swaps to the REASSEMBLY source — the nuke
    // machine's strand lines, the trefoil the viewer is watching erode — so
    // returning glyphs peel off the machine and fly home from it. The swap
    // completes below uReassemble 0.02, before any glyph has re-materialized,
    // so it is never seen as a jump. The seek below carries uMorphOn (via m),
    // so this loom source is the interactive-desktop path; mobile and reduced
    // motion re-form by rewinding the plain rain fall instead.
    vec3 loomSlot = mix(aboutSlot, sourceSlot, regather);
    vec3 loom = (uMorphMatrix * vec4(loomSlot, 1.0)).xyz;
    // Ease into the attractor with a swirling arc that peaks mid-transit and
    // dies as the glyph settles, so the stream reads as a current that lays
    // the characters down on their strands instead of smearing them.
    float seek = m * m * (3.0 - 2.0 * m);
    float transit = m * (1.0 - m) * 4.0 * (1.0 - settle);
    pos = mix(pos, loom, seek);
    pos.x += sin(m * 6.28 + aSeed * 40.0) * 0.08 * transit;
    pos.y += cos(m * 5.19 + aSeed * 29.0) * 0.06 * transit + 0.12 * transit;

    // Idle float.
    pos.x += sin(uTime * 0.8 + aSeed * 41.0) * 0.004;
    pos.y += cos(uTime * 0.66 + aSeed * 33.0) * 0.004;

    // Fall mode erodes a glyph away mid-air; morph mode tatters it in
    // transit, restores it as it settles on the ribbon, and lets it REST
    // there: the dissolve is keyed on uScatter (not m), staggered through
    // the last fifth of the segment, so landed characters stay lying on the
    // strands while the organism densifies around them — a handover of
    // density, not an empty fade. Survivors ignore it and fade only with
    // uMorphFade once the scroll moves past the handoff.
    vFade = mix(
      smoothstep(0.5, 0.95, r),
      max(
        mix(
          smoothstep(0.8 + 0.16 * fract(aSeed * 29.3), 0.985, scatter),
          morphFade,
          survivor
        ),
        max(
          0.35 * smoothstep(0.25, 0.7, r) * (1.0 - settle),
          // Regather: a glyph waiting on the loom stays more than half eroded,
          // matching the dimming machine texture it is part of, and only
          // solidifies to full deer ink on the flight home.
          0.55 * settle * regather
        )
      ),
      uMorphOn
    );
    // The prism is a detachment pulse: chroma flares as a glyph lets go and
    // dies mid-fall, so the long transit stays monochrome. At rest the deer
    // is pure monochrome too. The footer regather suppresses it — returning
    // glyphs sweep r backwards through the same band, and the ending's only
    // sanctioned chroma is the wolf apply snap (uEndPulse).
    vFringe = smoothstep(0.04, 0.25, r) * (1.0 - smoothstep(0.45, 0.8, r))
      * (1.0 - regather);

    // --------------------------------------------------------------------
    //  THE DIFF ending. The settled deer is rewritten into a wolf head,
    //  formatted as a git patch. Everything here is a pure function of
    //  uWolfMorph, so scrolling runs it forward (deer -> wolf) and back
    //  (wolf -> deer) with no stored state. Guarded so uWolfMorph == 0 leaves
    //  the frame above bit-identical: this is the final stage, and once it
    //  engages it wins over storm / fall / metamorphosis.
    // --------------------------------------------------------------------
    vEndBright = 1.0;
    vEndBurst = 0.0;
    if (uWolfMorph > 0.0) {
      // Hash-staggered local progress so the field streams instead of snapping
      // across as one sheet.
      float lp = smoothstep(aEnd.y * 0.45, aEnd.y * 0.45 + 0.55, uWolfMorph);
      vec3 endPos = center;
      float endFade = 0.0;
      float endBright = 1.0;
      float endScale = 1.0;
      float flightStretch = 1.0;

      if (aEnd.x < 0.5) {
        // TRAVELER — deer point flows to its wolf target on a gently arced,
        // staggered path. The vertical bow stays shallow so the field reads as
        // a horizontal current; a depth pop separates the strands.
        float et = lp * lp * lp * (lp * (lp * 6.0 - 15.0) + 10.0);
        vec3 base = mix(center, aWolfTarget, et);
        float lift = sin(et * 3.14159265);
        float bow = fract(aEnd.y * 7.0) < 0.5 ? 1.0 : -1.0;
        base.y += lift * (0.03 + fract(aEnd.y * 13.0) * 0.07) * bow;
        base.x += lift * 0.015 * bow;
        base.z += lift * (0.11 + fract(aEnd.y * 3.7) * 0.16);
        endPos = base;
        flightStretch = 1.0 + lift * 0.55;
        // The CMY snap rides the arriving / streaming travelers only.
        vEndBurst = smoothstep(0.45, 0.95, lp);
      } else if (aEnd.x < 1.5) {
        // DELETION — a deer-only line, struck out. It never travels: it dims
        // and sinks on an accelerating drop, gone before the travelers land.
        float df = smoothstep(0.05, 0.6, lp);
        endPos = center;
        endPos.y -= df * df * (0.16 + fract(aEnd.y * 13.0) * 0.23);
        endPos.x -= df * 0.04;
        endPos.z -= df * 0.09;
        endFade = df;
        endBright = 1.0 - 0.45 * df;
        endScale = 1.0 - 0.3 * df;
      } else {
        // ADDITION — a wolf-only line. The old deer glyph erodes in place
        // first, the point relocates to the wolf while invisible, then it
        // ignites fresh with a brief brightness / size overshoot.
        float fadeOut = smoothstep(0.02, 0.18, lp);
        float fadeIn = smoothstep(0.5, 0.72, lp);
        endPos = mix(center, aWolfTarget, smoothstep(0.15, 0.5, lp));
        endFade = fadeOut * (1.0 - fadeIn);
        float ignite = smoothstep(0.5, 0.68, lp) * (1.0 - smoothstep(0.68, 0.9, lp));
        endBright = 1.0 + ignite * 0.3;
        endScale = 1.0 + ignite * 0.4;
      }

      // Subtle breath once the wolf holds — a tiny oscillation about the wolf
      // centroid plus a slow bob, small enough never to break the stillness.
      // Only lines that live on the wolf (travelers + additions) breathe.
      float alive = step(aEnd.x, 0.5) + step(1.5, aEnd.x);
      float settled = smoothstep(0.9, 1.0, uWolfMorph) * alive;
      float breath = sin(uTime * 1.05) * 0.011 + sin(uTime * 0.52 + 1.3) * 0.006;
      endPos += (endPos - uWolfCenter) * breath * settled;
      endPos.y += sin(uTime * 0.9) * 0.006 * settled;

      // Hand over from the settled deer to the wolf channel. endPos already
      // equals the deer at uWolfMorph -> 0, so this short ramp is seamless;
      // past it the wolf channel fully governs position, size, ink and glyph.
      float wm = smoothstep(0.0, 0.06, uWolfMorph);
      pos = mix(pos, endPos, wm);
      corner *= mix(1.0, endScale, wm);
      corner.x *= mix(1.0, flightStretch, wm);
      vFade = mix(vFade, endFade, wm);
      vCell = mix(vCell, aCell, wm);
      vEndBright = mix(1.0, endBright, wm);
      vEndBurst *= wm;
    }
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos + corner, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uCell;
  uniform float uPaper;
  uniform float uPrism;
  uniform float uPulse;
  uniform float uStormOn;
  uniform float uSplitX;
  uniform float uEndPulse;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFringe;
  varying float vFade;
  varying float vLock;
  varying float vEndBright;
  varying float vEndBurst;

  void main() {
    // The press impression: a glyph flares bright as the print-head locks it
    // (vLock, a ridge travelling across the specimen) and the whole specimen
    // flares once at the registration pulse. Both storm-gated (vLock carries
    // uStormOn; uPulse gets it here), so mobile/reduced motion never see it.
    float impression = max(vLock, uPulse * uStormOn);
    // Registration split while a glyph is airborne during the disintegration,
    // across the whole deer at the registration pulse, or as wet CMY misregister
    // riding the lock wavefront and snapping to mono. uPrism gates the whole
    // effect off outside interactive mode: no CMY/RGB interaction on mobile,
    // coarse pointer, or reduced motion.
    // The ending's CMY snap rides the arriving travelers only (vEndBurst), a
    // restrained bell in time (uEndPulse). Folded in before the uPrism gate so
    // mobile / coarse pointer / reduced motion never see the chroma.
    float fringe = max(max(vFringe, uPulse), max(vLock * 0.7, uEndPulse * vEndBurst)) * uPrism;

    vec2 guv = (vCell + vUv) * uCell;
    vec2 off = vec2(uCell * 0.05 * fringe, 0.0);
    float gc = texture2D(uAtlas, guv - off).r;
    float gm = texture2D(uAtlas, guv).r;
    float gy = texture2D(uAtlas, guv + off).r;
    float glyph = max(gm, max(gc, gy) * fringe);

    // Only pixels inside the character survive — the quad body never shows.
    // A falling glyph erodes by raising the threshold before it shrinks out.
    if (glyph < mix(0.32, 0.9, vFade)) discard;

    // The hero split line: every fragment left of uSplitX (framebuffer px)
    // sits over the paper panel and must set in dark ink, whatever the global
    // section tone says. uSplitX = 0 disables the split outside the hero.
    float paper = max(uPaper, 1.0 - step(uSplitX, gl_FragCoord.x));

    // Dark scene: light type. Paper scene: dark ink. The per-glyph lambert
    // baked into aShade keeps the flat cloud reading as a volume.
    vec3 ink = mix(vec3(0.55 + 0.45 * vShade), vec3(0.26 - 0.15 * vShade), paper);

    // Three colour-separated plates: neutral where the taps agree, tinted
    // with the production CMY inks where they disagree at glyph edges. The
    // dark theme lifts plate luminance so the inks still read on black.
    float lift = mix(1.4, 1.0, paper);
    vec3 cyanInk = vec3(0.0, 0.498, 0.549) * lift;
    vec3 magentaInk = vec3(0.663, 0.0, 0.345) * lift;
    vec3 yellowInk = vec3(0.561, 0.424, 0.0) * lift;
    float low = min(gc, min(gm, gy));
    float high = max(gc, max(gm, gy));
    vec3 exclusive = max(vec3(gc, gm, gy) - low, 0.0);
    float total = max(exclusive.r + exclusive.g + exclusive.b, 1e-4);
    vec3 plate =
      (cyanInk * exclusive.r + magentaInk * exclusive.g + yellowInk * exclusive.b)
      / total;
    float split = clamp(fringe * 0.65, 0.0, 1.0) * (high - low);
    ink = mix(ink, plate, split);

    // Press impression: the locking wavefront pushes ink to its saturated
    // extreme (hot white on the dark stage, dense black on paper) then releases,
    // so the specimen reads as struck by the plate, not merely faded in.
    ink = mix(ink, mix(vec3(1.0), vec3(0.04), paper), clamp(impression, 0.0, 1.0) * 0.5);

    // Ending diff: additions ignite brighter, deletions dim as they are struck
    // out. vEndBright is exactly 1.0 until the wolf morph engages, so the
    // resting deer is untouched.
    ink *= vEndBright;

    gl_FragColor = vec4(ink, 1.0);
  }
`;

type GlyphUniforms = {
  uAtlas: { value: CanvasTexture };
  uCell: { value: number };
  uTime: { value: number };
  uIntro: { value: number };
  uStorm: { value: number };
  uStormOn: { value: number };
  uEdgeRadius: { value: Vector2 };
  uPulse: { value: number };
  uScatter: { value: number };
  uMorph: { value: number };
  uMorphOn: { value: number };
  uMorphTargets: { value: DataTexture };
  uReassembleTargets: { value: DataTexture };
  uMorphGrid: { value: Vector2 };
  uMorphMatrix: { value: Matrix4 };
  uMorphFade: { value: number };
  uReassemble: { value: number };
  uPaper: { value: number };
  uPrism: { value: number };
  uSplitX: { value: number };
  uWolfMorph: { value: number };
  uWolfCenter: { value: Vector3 };
  uEndPulse: { value: number };
};

function createTargetTexture(targets: StrandTargets): DataTexture {
  const texture = new DataTexture(
    targets.data,
    targets.samples,
    targets.strands,
    RGBAFormat,
    FloatType,
  );
  texture.colorSpace = NoColorSpace;
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

type GlyphAtlas = {
  readonly texture: CanvasTexture;
  redraw(): void;
};

function drawAtlas(context: CanvasRenderingContext2D): void {
  const size = ATLAS_CELL * ATLAS_GRID;
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#fff";
  context.font = `700 ${Math.round(ATLAS_CELL * 0.74)}px "Fragment Mono", monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (let i = 0; i < ATLAS_GRID * ATLAS_GRID; i += 1) {
    const glyph = ATLAS_CHARS[i % ATLAS_CHARS.length] ?? "+";
    const x = ((i % ATLAS_GRID) + 0.5) * ATLAS_CELL;
    const y = (Math.floor(i / ATLAS_GRID) + 0.52) * ATLAS_CELL;
    context.fillText(glyph, x, y);
  }
}

function createGlyphAtlas(): GlyphAtlas {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_CELL * ATLAS_GRID;
  canvas.height = ATLAS_CELL * ATLAS_GRID;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Could not create the glyph-block atlas.");
  drawAtlas(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return {
    texture,
    redraw() {
      drawAtlas(context);
      texture.needsUpdate = true;
    },
  };
}

function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  if (index !== null) return index.count / 3;
  const position = geometry.getAttribute("position");
  return position === undefined ? 0 : position.count / 3;
}

// Clone every mesh cell into the source's own frame with its world matrix
// baked in, so the fractured deer is reassembled as one point set.
function collectDeerGeometries(source: Group): BufferGeometry[] {
  source.updateMatrixWorld(true);
  const geometries: BufferGeometry[] = [];
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    geometries.push(geometry);
  });
  return geometries;
}

type SurfaceSamples = {
  readonly positions: readonly Vector3[];
  readonly normals: readonly Vector3[];
};

function sampleSurface(source: Group): SurfaceSamples {
  const faced = collectDeerGeometries(source).filter((geometry) => triangleCount(geometry) > 0);
  const totalTriangles = faced.reduce((sum, geometry) => sum + triangleCount(geometry), 0);
  if (totalTriangles === 0) throw new Error("Deer source has no sampleable faces.");

  // Union bounding box across the cells, then normalize to height 1.0 centered
  // at the origin. Uniform scale + translation keeps the sampled normals valid.
  const bounds = new Box3();
  for (const geometry of faced) {
    geometry.computeBoundingBox();
    if (geometry.boundingBox !== null) bounds.union(geometry.boundingBox);
  }
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const scale = size.y > 0 ? 1 / size.y : 1;

  const positions: Vector3[] = [];
  const normals: Vector3[] = [];
  const point = new Vector3();
  const normal = new Vector3();
  for (const geometry of faced) {
    const count = Math.max(4, Math.round((GLYPH_COUNT * triangleCount(geometry)) / totalTriangles));
    const sampler = new MeshSurfaceSampler(new Mesh(geometry)).build();
    for (let i = 0; i < count; i += 1) {
      sampler.sample(point, normal);
      positions.push(point.clone().sub(center).multiplyScalar(scale));
      normals.push(normal.clone().normalize());
    }
    geometry.dispose();
  }
  return { positions, normals };
}

type GlyphBuild = {
  readonly mesh: InstancedMesh;
  readonly endClasses: Float32Array;
  readonly wolfTargets: Float32Array;
  readonly wolfTargetAttr: InstancedBufferAttribute;
};

function buildGlyphs(
  material: ShaderMaterial,
  { positions, normals }: SurfaceSamples,
): GlyphBuild {
  const count = positions.length;
  const geometry = new PlaneGeometry(1, 1);
  const mesh = new InstancedMesh(geometry, material, count);
  // Glyphs fly beyond the source bounds during intro and fall.
  mesh.frustumCulled = false;

  const cells = new Float32Array(count * 2);
  const shades = new Float32Array(count);
  const falls = new Float32Array(count);
  const random = mulberry32(23);
  const matrix = new Matrix4();
  const orientation = new Quaternion();
  const tilt = new Quaternion();
  const roll = new Quaternion();
  const scale = new Vector3();
  const axisZ = new Vector3(0, 0, 1);
  const light = new Vector3(0.35, 0.55, 1).normalize();
  for (let i = 0; i < count; i += 1) {
    // Camera-facing type with a subtle tilt toward the surface normal, plus a
    // small roll so the field does not read as a rigid grid.
    tilt.setFromUnitVectors(axisZ, normals[i]);
    orientation.identity().slerp(tilt, 0.22);
    const sizeRoll = random();
    const anchor = sizeRoll < 0.05;
    const base = anchor ? 0.062 : sizeRoll < 0.3 ? 0.038 : 0.023;
    roll.setFromAxisAngle(axisZ, (random() * 2 - 1) * (anchor ? 0.12 : 0.3));
    orientation.multiply(roll);
    const edge = base * (0.85 + random() * 0.3);
    scale.set(edge, edge, 1);
    matrix.compose(positions[i], orientation, scale);
    mesh.setMatrixAt(i, matrix);
    cells[i * 2] = Math.floor(random() * ATLAS_GRID);
    cells[i * 2 + 1] = Math.floor(random() * ATLAS_GRID);
    const lambert = Math.max(0, normals[i].dot(light));
    shades[i] = Math.min(1, (0.45 + 0.55 * lambert) * (0.85 + random() * 0.3));
    // Release order for the fall: mostly height, softened by chance.
    const altitude = Math.min(1, Math.max(0, positions[i].y + 0.5));
    falls[i] = Math.min(1, 0.62 * altitude + 0.38 * random());
  }

  const directions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const dirRandom = mulberry32(137);
  const direction = new Vector3();
  for (let i = 0; i < count; i += 1) {
    direction.set(dirRandom() * 2 - 1, dirRandom() * 2 - 1, dirRandom() * 2 - 1).normalize();
    directions[i * 3] = direction.x;
    directions[i * 3 + 1] = direction.y;
    directions[i * 3 + 2] = direction.z;
    seeds[i] = dirRandom();
  }

  const anatomies = new Float32Array(count);
  const printOrders = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    anatomies[i] = anatomyOrder(positions[i], seeds[i]);
    // Print-head order: normalized horizontal position in the deer frame, so
    // the storm's assembly wavefront sweeps left -> right across the specimen.
    printOrders[i] = Math.min(1, Math.max(0, positions[i].x * 0.8 + 0.5));
  }

  // Ending diff roles, drawn once from seeded streams so the partition and the
  // per-glyph stagger are identical on every load and reverse exactly with the
  // morph. aWolfTarget starts at the deer position — a no-op until the wolf GLB
  // resolves and fills the travelers and additions.
  // aEnd packs (class, stagger) into one attribute slot. The vertex-attribute
  // budget is tight — instanceMatrix alone costs four — so the ending adds only
  // two slots (aWolfTarget + aEnd), staying under the 16-attribute floor.
  const endClasses = new Float32Array(count);
  const ends = new Float32Array(count * 2);
  const wolfTargets = new Float32Array(count * 3);
  const classRandom = mulberry32(917);
  const staggerRandom = mulberry32(2311);
  for (let i = 0; i < count; i += 1) {
    const roll = classRandom();
    const endClass =
      roll < END_DELETION_FRACTION
        ? END_CLASS_DELETION
        : roll < END_DELETION_FRACTION + END_ADDITION_FRACTION
          ? END_CLASS_ADDITION
          : END_CLASS_TRAVEL;
    endClasses[i] = endClass;
    ends[i * 2] = endClass;
    ends[i * 2 + 1] = staggerRandom();
    wolfTargets[i * 3] = positions[i].x;
    wolfTargets[i * 3 + 1] = positions[i].y;
    wolfTargets[i * 3 + 2] = positions[i].z;
  }
  const wolfTargetAttr = new InstancedBufferAttribute(wolfTargets, 3);

  geometry.setAttribute("aCell", new InstancedBufferAttribute(cells, 2));
  geometry.setAttribute("aShade", new InstancedBufferAttribute(shades, 1));
  geometry.setAttribute("aFall", new InstancedBufferAttribute(falls, 1));
  geometry.setAttribute("aDir", new InstancedBufferAttribute(directions, 3));
  geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 1));
  geometry.setAttribute("aAnatomy", new InstancedBufferAttribute(anatomies, 1));
  geometry.setAttribute("aPrintX", new InstancedBufferAttribute(printOrders, 1));
  geometry.setAttribute("aWolfTarget", wolfTargetAttr);
  geometry.setAttribute("aEnd", new InstancedBufferAttribute(ends, 2));
  return { mesh, endClasses, wolfTargets, wolfTargetAttr };
}

// Sample the wolf head into the deer's normalized frame: merge its primitives,
// area-weight `count` surface points, bake the 225 deg three-quarter yaw, then
// recenter and scale by the larger footprint dimension so its visual mass reads
// like the deer's (whose own frame is height 1.0). Targets share the deer's
// local space, so the deer's on-stage transform carries the wolf into the exact
// region the deer held.
function sampleWolfTargets(source: Group, count: number): Vector3[] {
  source.updateMatrixWorld(true);
  const geometries: BufferGeometry[] = [];
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const cloned = object.geometry.clone();
    cloned.applyMatrix4(object.matrixWorld);
    const nonIndexed = cloned.getIndex() !== null ? cloned.toNonIndexed() : cloned;
    const position = nonIndexed.getAttribute("position");
    if (position !== undefined) {
      const positionOnly = new BufferGeometry();
      positionOnly.setAttribute("position", position.clone());
      geometries.push(positionOnly);
    }
    if (nonIndexed !== cloned) nonIndexed.dispose();
    cloned.dispose();
  });
  const merged = geometries.length > 0 ? mergeGeometries(geometries, false) : null;
  for (const geometry of geometries) geometry.dispose();
  if (merged === null) throw new Error("Wolf source has no sampleable faces.");

  const sampler = new MeshSurfaceSampler(new Mesh(merged)).build();
  const raw = new Float32Array(count * 3);
  const point = new Vector3();
  const bounds = new Box3();
  for (let i = 0; i < count; i += 1) {
    sampler.sample(point);
    raw[i * 3] = point.x;
    raw[i * 3 + 1] = point.y;
    raw[i * 3 + 2] = point.z;
    bounds.expandByPoint(point);
  }
  merged.dispose();

  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const span = Math.max(size.x, size.y);
  // 0.88 of the deer frame, nudged down: at 1.0 the ear tips clipped the top
  // of the 1440x900 viewport, and the ears carry the silhouette read.
  const scale = (span > 0 ? 1 / span : 1) * 0.88;
  const cos = Math.cos(WOLF_YAW);
  const sin = Math.sin(WOLF_YAW);
  const targets: Vector3[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = (raw[i * 3] - center.x) * scale;
    const y = (raw[i * 3 + 1] - center.y) * scale - 0.03;
    const z = (raw[i * 3 + 2] - center.z) * scale;
    targets.push(new Vector3(x * cos + z * sin, y, -x * sin + z * cos));
  }
  return targets;
}

// Pair every traveler's deer point with a wolf target and hand the additions
// the remaining wolf points. Travelers are matched by a shared (y desc, x) sort
// so nearby deer maps to nearby wolf — a directed sheet, not crossing soup.
// Returns the centroid of every point that lands on the wolf, for the breath.
function assignWolfTargets(
  wolfTargets: Float32Array,
  wolfTargetAttr: InstancedBufferAttribute,
  deerPositions: readonly Vector3[],
  endClasses: Float32Array,
  wolfPoints: readonly Vector3[],
): Vector3 {
  const travelers: number[] = [];
  const additions: number[] = [];
  for (let i = 0; i < endClasses.length; i += 1) {
    if (endClasses[i] === END_CLASS_TRAVEL) travelers.push(i);
    else if (endClasses[i] === END_CLASS_ADDITION) additions.push(i);
  }
  const deerKey = (i: number): number => deerPositions[i].y * 1000 - deerPositions[i].x;
  const wolfKey = (p: Vector3): number => p.y * 1000 - p.x;
  travelers.sort((a, b) => deerKey(b) - deerKey(a));
  const nTravel = Math.min(travelers.length, wolfPoints.length);
  const travelWolf = wolfPoints.slice(0, nTravel).sort((a, b) => wolfKey(b) - wolfKey(a));
  const addWolf = wolfPoints.slice(nTravel);

  const write = (i: number, p: Vector3): void => {
    wolfTargets[i * 3] = p.x;
    wolfTargets[i * 3 + 1] = p.y;
    wolfTargets[i * 3 + 2] = p.z;
  };
  for (let k = 0; k < nTravel; k += 1) write(travelers[k], travelWolf[k]);
  for (let k = 0; k < additions.length; k += 1) {
    const fallback = nTravel > 0 ? travelWolf[k % nTravel] : undefined;
    const p = addWolf[k] ?? fallback;
    if (p !== undefined) write(additions[k], p);
  }
  wolfTargetAttr.needsUpdate = true;

  const centroid = new Vector3();
  const landed = travelers.length + additions.length;
  for (const i of travelers.concat(additions)) {
    centroid.x += wolfTargets[i * 3];
    centroid.y += wolfTargets[i * 3 + 1];
    centroid.z += wolfTargets[i * 3 + 2];
  }
  if (landed > 0) centroid.multiplyScalar(1 / landed);
  return centroid;
}

// `reassemblyTargets` is the footer stream's launch grid: the LAST project
// machine's strand lines (the nuke trefoil), so the deer re-forms out of the
// machine the viewer just watched — not an unrelated cloud (2026-07-16 night,
// user-directed N7). The loom path is gated by uMorphOn, so this mechanism is
// desktop-only; mobile / reduced motion rewind the rain fall under the same
// eroding trefoil.
export function createGlyphBlockDeer(
  source: Group,
  targets: StrandTargets,
  reassemblyTargets: StrandTargets,
  options: GlyphDeerAssetOptions,
): GlyphBlockDeer {
  const atlas = createGlyphAtlas();
  const targetTexture = createTargetTexture(targets);
  const reassemblyTexture = createTargetTexture(reassemblyTargets);
  const uniforms: GlyphUniforms = {
    uAtlas: { value: atlas.texture },
    uCell: { value: 1 / ATLAS_GRID },
    uTime: { value: 0 },
    uIntro: { value: 0 },
    uStorm: { value: 0 },
    uStormOn: { value: 0 },
    uEdgeRadius: { value: new Vector2(1.6, 1.2) },
    uPulse: { value: 0 },
    uScatter: { value: 0 },
    uMorph: { value: 0 },
    uMorphOn: { value: 0 },
    uMorphTargets: { value: targetTexture },
    uReassembleTargets: { value: reassemblyTexture },
    uMorphGrid: { value: new Vector2(targets.samples, targets.strands) },
    uMorphMatrix: { value: new Matrix4() },
    uMorphFade: { value: 0 },
    uReassemble: { value: 0 },
    uPaper: { value: 0 },
    uPrism: { value: 0 },
    uSplitX: { value: 0 },
    uWolfMorph: { value: 0 },
    uWolfCenter: { value: new Vector3() },
    uEndPulse: { value: 0 },
  };
  const material = new ShaderMaterial({
    name: "GlyphBlockDeer",
    uniforms,
    vertexShader,
    fragmentShader,
    side: DoubleSide,
  });

  const samples = sampleSurface(source);
  const { mesh: glyphs, endClasses, wolfTargets, wolfTargetAttr } = buildGlyphs(material, samples);
  const root = new Group();
  root.name = "glyph-block-deer";
  root.add(glyphs);

  let disposed = false;
  let wolfAssetState: WolfAssetState = "pending";
  // The bootstrap normally loads Fragment Mono before the GLB arrives, but the
  // atlas is drawn synchronously so the deer never waits on the font. Re-draw
  // once the face is guaranteed present to avoid a fallback-metrics first frame.
  document.fonts
    .load(ATLAS_FONT_LOAD)
    .then(() => {
      if (!disposed) atlas.redraw();
    })
    .catch(() => {});

  // The ending's wolf target loads asynchronously, the same way main loads the
  // deer. Until it resolves (or if it fails) setWolfMorph is a safe no-op and
  // the deer simply holds — no crash, no console spam.
  new GLTFLoader()
    .loadAsync(`${import.meta.env.BASE_URL}${WOLF_MODEL_URL}`)
    .then((gltf) => {
      if (disposed) return;
      let wolfNeeded = 0;
      for (let i = 0; i < endClasses.length; i += 1) {
        if (endClasses[i] !== END_CLASS_DELETION) wolfNeeded += 1;
      }
      const wolfPoints = sampleWolfTargets(gltf.scene, wolfNeeded);
      const centroid = assignWolfTargets(
        wolfTargets,
        wolfTargetAttr,
        samples.positions,
        endClasses,
        wolfPoints,
      );
      uniforms.uWolfCenter.value.copy(centroid);
      if (disposed || wolfAssetState !== "pending") return;
      wolfAssetState = "ready";
      options.onWolfAssetStateChange("ready");
    })
    .catch(() => {
      if (disposed || wolfAssetState !== "pending") return;
      wolfAssetState = "failed";
      options.onWolfAssetStateChange("failed");
    });

  return {
    root,
    get wolfAssetState() {
      return wolfAssetState;
    },
    update(state) {
      uniforms.uTime.value = state.time;
      uniforms.uIntro.value = state.intro;
      uniforms.uStorm.value = state.storm;
      uniforms.uStormOn.value = state.stormOn;
      uniforms.uEdgeRadius.value.copy(state.edgeRadius);
      uniforms.uPulse.value = state.pulse;
      uniforms.uScatter.value = state.scatter;
      uniforms.uMorph.value = state.morph;
      uniforms.uMorphOn.value = state.morphOn;
      uniforms.uMorphMatrix.value.copy(state.morphMatrix);
      uniforms.uMorphFade.value = state.morphFade;
      uniforms.uReassemble.value = state.reassemble;
      uniforms.uPaper.value = state.paper;
      uniforms.uPrism.value = state.prism;
      uniforms.uSplitX.value = state.splitX;
    },
    setWolfMorph(progress) {
      if (wolfAssetState !== "ready") return;
      const p = Math.min(1, Math.max(0, progress));
      uniforms.uWolfMorph.value = p;
      // The CMY snap is a restrained bell in time, peaking at the apply instant
      // (~0.82). A pure function of progress, so scrubbing reproduces it exactly.
      const t = (p - 0.82) / 0.045;
      uniforms.uEndPulse.value = Math.exp(-(t * t)) * 0.85;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.remove(glyphs);
      glyphs.geometry.dispose();
      material.dispose();
      atlas.texture.dispose();
      targetTexture.dispose();
      reassemblyTexture.dispose();
    },
  };
}
