import { ATLAS_GRID } from "./atlas";

export const vertexShader = /* glsl */ `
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
    // Draw-uniform guard: outside the morph phase m is 0, so seek and transit
    // vanish and pos is untouched — skip the four target texture reads and the
    // loom math entirely rather than pay for a provably zero-weight blend.
    if (uMorphOn > 0.0 && uMorph > 0.0) {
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
    }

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

export { fragmentShader } from "./fragment-shader";
