# Glyph contour mask architecture

Status: implemented in Phase B; compositing contract revised 2026-07-13

Primary code: `src/scene/trail/contour-pass.ts`

## Problem

Semantic copy must stay sharp and readable while the WebGL organism remains
intact behind it. Geometry may split optically only within a 3 to 5 CSS pixel
outer contour of real glyphs. The treatment may not change geometry alpha,
silhouette, or coverage, and it may not replace the semantic text with a
canvas-rendered final copy.

## Decision

The semantic DOM is the visible text layer. Once the mask source is ready,
selected copy remains white and each journey copy group uses
`mix-blend-mode: difference`. The browser therefore resolves the same sharp
text against black, paper, and crossing geometry without a panel, blur, or text
shadow.

Troika remains an auxiliary mask source. `WebGLCopy` synchronizes selected DOM
nodes into `copyScene`, but that scene is not part of the screen render
pipeline. `GlyphContourPass` renders it only into a lazy glyph-alpha target and
uses the result to alter geometry color near glyph edges. There is no final
`copyScene` draw.

The interactive frame pipeline is:

```text
copyScene     -> transparent glyph-alpha target only

geometryScene -> RenderPass
              -> CodropsGridDisplacementPass, while pointer energy is active
              -> GlyphContourPass
              -> WebGL canvas

semantic DOM  -> browser difference compositing, final sharp copy
```

`PixelTrailPass` owns the `EffectComposer`; `GlyphContourPass` remains its final
geometry pass. Keeping mask generation separate from pointer simulation gives
each effect an independent failure and resource lifecycle.

## Caller usage

The owner creates the contour before the composer runner:

```ts
const glyphContour = new GlyphContourPass(renderer);
const pixelTrail = new PixelTrailPass(
  renderer,
  geometryScene,
  camera,
  glyphContour,
);
```

Per-frame Troika synchronization and mask rendering happen only in interactive
mode:

```ts
glyphContour.setState({
  tone: inversion,
  energy: scrollPrismEnergy,
  direction: scrollPrismDirection,
});

if (trailMode.kind === "interactive") {
  webglCopy.setPalette(onDark ? 1 : 0);
  webglCopy.setJourneyOpacity(statePosition);
  webglCopy.setGlobalOpacity(intro.value);
  webglCopy.update();
  glyphContour.renderMask(copyScene, camera);
}

pixelTrail.setTone(inversion);
pixelTrail.render(delta);
```

Resize, mode changes, warm-up, and disposal remain explicit:

```ts
glyphContour.setMode(trailMode);
pixelTrail.setMode(trailMode);

glyphContour.resize(width, height, pixelRatio);
pixelTrail.resize(width, height, pixelRatio);

glyphContour.warmup(copyScene, camera);
pixelTrail.warmup();

pixelTrail.dispose();
glyphContour.dispose();
```

## Visible copy and fallback

When `data-webgl-copy-ready="true"` is present, mirrored semantic nodes use a
white fill and no text shadow. Difference blending is applied once at the copy
group level, not independently to every child glyph. Case headings and facts
use the same group-level treatment. While a case owns the viewport, the
underlying journey copy is hidden so it cannot blend through the case layer.

On context loss or disposal, `Experience` removes
`data-webgl-copy-ready`. The semantic copy then inherits `--page-fg` and remains
readable without WebGL. Its meaning, selection, keyboard behavior, and document
flow never depend on Troika.

## Mask generation

The mask target matches drawing-buffer resolution and uses:

- `RGBAFormat`;
- `UnsignedByteType`;
- `NoColorSpace`;
- nearest minification and magnification filters;
- no mipmaps, depth buffer, stencil buffer, or MSAA.

Regular Troika materials render into a transparent clear. This preserves SDF
fill, outline, antialiasing, opacity, and glyph clipping. An override material
would expose whole glyph quads as rectangles, so it is forbidden.

The mask selector covers journey headings and body copy, metadata, links,
profile facts, project preview facts, and project actions. `dt` entries use the
meta typography role. Troika visibility follows the DOM viewport and staged
journey opacity, but Troika is never the user-visible text layer.

Note (2026-07-14 hero redesign): `WEBGL_COPY_SELECTOR` is unchanged, but the
selectors are direct-child (`[data-journey-copy] > h1`, etc.) and the hero copy
now nests under `.hero-copy` inside `[data-hero-copy][data-journey-copy]`. The
hero column is therefore deliberately NOT mirrored into the mask — it stays
static dark ink on the paper panel (contract 3), so no CMY contour treatment is
applied to it. Do not "fix" the selector to reach the hero heading.

## Contour and color treatment

The fragment shader samples 8 directions at half radius and 16 directions at
full radius. The base radius is 4 CSS pixels; paper scenes widen it to 5 (the
contract's ceiling) through the same tone threshold as the ink interpolation,
because paper sections run copy over the densest wire fields. `resize()`
multiplies the radius and channel shift by renderer pixel ratio and samples
with inverse target dimensions. Equal-alpha samples keep the first winning direction.

Coverage is `smoothstep(1 / 255, 0.26, alpha)`. Only the outer band is retained:

```glsl
glyphCoreCoverage = coverage(centerAlpha);
dilatedCoverage = coverage(max(centerAlpha, sampledAlpha));
contour = dilatedCoverage * (1.0 - glyphCoreCoverage);
```

Binary support is `contour >= 1 / 255`; tests treat mask alpha above `220 / 255`
as glyph core. Pixels outside finite support return the source unchanged.

Inside support, the winning mask offset defines a normal. Scroll direction
flips the tangent, then the shader samples geometry on three equal-radius
vectors separated by 120 degrees:

```glsl
cyanDirection = normal;
magentaDirection = -normal * 0.5 + tangent * 0.8660254;
yellowDirection = -normal * 0.5 - tangent * 0.8660254;
```

The base channel shift is `1.75` CSS pixels. Scroll energy expands it from
`0.8` to `2.35` times that value. Shared sample alpha is subtracted so only
spatially separated coverage remains. The result is mixed into the current
geometry pixel; no colored text layer or rectangular field is added.

Dark scenes use cyan `(0, 0.78, 0.86)`, magenta `(0.94, 0, 0.58)`, and yellow
`(1, 0.78, 0)`. Paper scenes interpolate to darker subtractive inks:
`(0, 0.498, 0.549)`, `(0.663, 0, 0.345)`, and `(0.561, 0.424, 0)`. This keeps
the separation visible on the warm paper field instead of relying on bright
yellow or low-contrast cyan.

The source alpha remains authoritative:

```glsl
outputAlpha = source.a;
outputRgb = clamp(outputStraight, 0.0, 1.0) * source.a;
```

Tone and energy are clamped to `[0, 1]`. Dark scenes use a baseline strength of
`0.18` plus up to `0.28` from scroll energy. Paper multiplies the full profile
by `0.88`. Direction is reduced to `-1`, `0`, or `1`; zero behaves as positive.

Raw scroll energy decays in `Experience`. The shader maps its visible envelope
with `smoothstep(0.012, 0.1, energy)` and compensates falling strength before
the final fade. At zero energy, a `0.36` multiplier leaves only the quiet
contour baseline.

## Invariants

The implementation and regression tests enforce these rules:

1. Semantic DOM is the final visible copy; it is never made transparent while
   WebGL is healthy.
2. `copyScene` is mask-only and is not rendered after the composer.
3. RGBA is byte-identical outside binary contour support.
4. At least one geometry pixel changes when contour support overlaps nonzero
   source alpha.
5. Geometry alpha, coverage, and glyph-core pixels remain unchanged.
6. Output channels obey `RGB <= alpha`.
7. A `GPUComputationRenderer.init()` failure disables pointer displacement but
   does not remove the glyph contour in interactive mode.
8. No rectangle, copy field, vertex wrap, panel, blur, or text shadow provides
   readability.
9. Direct modes perform no per-frame WebGL-copy synchronization or mask render
   and keep `maskTarget === null`.
10. After warm-up, 240 fixed-size interactive frames keep target identity,
    allocation count, resize count, and renderer texture count unchanged.

## Renderer state

`renderMask()` saves and restores the current target, `autoClear`, clear color
and alpha, viewport, scissor rectangle, and scissor-test flag. It does not
change Troika material, opacity, palette, render order, camera state, or
`scene.overrideMaterial`.

Saved state uses preallocated `Color` and `Vector4` instances. The steady mask
path creates no arrays, vectors, materials, textures, or render targets.

## Lifecycle and bypasses

The constructor creates only pass material and uniforms. The mask target stays
`null` until the first interactive mask render or warm-up.

| Event | Result |
|---|---|
| Construct | Pass and uniforms exist; `maskTarget === null`. |
| Resize while direct | Rounded device size is recorded; no allocation. |
| `renderMask()` or `warmup()` while direct | No-op; target remains `null`. |
| Enter interactive | Pass is enabled; target remains lazy. |
| First interactive mask render | One target is allocated at the recorded size. |
| Same-size resize | No-op. |
| Changed-size interactive resize | Existing target receives one `setSize()`. |
| Enter direct | Target is disposed and reset to `null` immediately. |
| Return to interactive | The next mask render allocates at the latest size. |
| Call after disposal | No-op; resources cannot be recreated. |

Direct mode covers compact viewports, coarse input, reduced motion, and open
case studies. Mode changes, repeated sizes, and disposal are idempotent.
`Experience` disposes the composer before the externally supplied contour pass.

## Diagnostics and verification

The exact query `?diagnostics=glyph-contour` installs
`window.__portfolioDiagnostics`. It can freeze motion, preview tone, switch
between composite, bypass, mask, and contour output, request a frame, inspect
resource counters, and probe renderer-state restoration. No debug mode adds a
final Troika screen draw.

`testing/e2e/glyph-contour.spec.ts` covers selector mirroring, semantic difference
copy, divider removal, exact locality, glyph-core integrity, alpha and
premultiplication, the `0.88` paper factor, resource stability, resize, and
direct modes. `testing/e2e/glyph-contour-visual.spec.ts` checks native-scale CMY
visibility on dark and paper scenes plus impulse decay. Pointer isolation and
DOM fallback remain covered by `testing/e2e/trail-isolation.spec.ts` and
`testing/e2e/regressions.spec.ts`.

Visual captures and metrics live under ignored `artifacts/phase-b/`.
