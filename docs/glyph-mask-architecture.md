# Glyph contour mask architecture

Status: implemented in Phase B

Decision date: 2026-07-12

Primary code: `src/experience/glyph-contour-pass.ts`

## Problem

Copy must stay sharp and visually above the WebGL organism. Geometry must remain intact behind it. The previous implementation moved vertices away from one copy rectangle and added a second rectangular displacement field. That produced a visible indentation and could not follow individual letters.

The replacement may alter geometry color only within a 3 to 5 CSS pixel outer contour of rendered glyphs. It may not change alpha, silhouette, coverage, or the visible Troika copy.

## Decision

`GlyphContourPass` subclasses Three.js `ShaderPass`. It owns one lazy RGBA8 mask target and is itself the final geometry pass. `PixelTrailPass` owns the `EffectComposer` and attaches the supplied `GlyphContourPass` after its displacement pass. The contour pass renders the existing synchronized Troika `copyScene` into the mask, without `scene.overrideMaterial`, then samples that mask while compositing geometry.

`WebGLCopy` remains responsible for DOM-to-Troika synchronization. `PixelTrailPass` remains responsible for the composer and pointer simulation. This split keeps pointer failures independent from glyph separation and gives the mask a clear resource lifecycle.

The frame pipeline is:

```text
geometryScene -> RenderPass
              -> CodropsGridDisplacementPass, when pointer energy is active
              -> GlyphContourPass
              -> screen

copyScene     -> same Troika scene rendered last, sharp and untouched
```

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

The render loop updates Troika before producing the mask:

```ts
webglCopy.setPalette(onDark ? 1 : 0);
webglCopy.setJourneyOpacity(statePosition);
webglCopy.setGlobalOpacity(copyOpacity);
webglCopy.update();

glyphContour.setState({
  tone: inversion,
  energy: scrollPrismEnergy,
  direction: scrollPrismDirection,
});
glyphContour.renderMask(copyScene, camera);

pixelTrail.setTone(inversion);
pixelTrail.render(delta);
renderCopyScene();
```

Resize, mode changes, warm-up, and disposal are explicit:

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

## Mask generation

The mask target matches drawing-buffer resolution. Its configuration is:

- `RGBAFormat`
- `UnsignedByteType`
- `NoColorSpace`
- nearest minification and magnification filters
- no mipmaps
- no depth buffer, stencil buffer, or MSAA

The regular Troika materials render into a transparent clear. This preserves SDF fill, outline, antialiasing, opacity, and actual glyph quad clipping. An override material would expose whole glyph quads as rectangles, so it is forbidden.

The WebGL copy selector includes headings, body copy, metadata, links, profile fact terms and definitions, and project fact terms and definitions. `dt` entries use the meta typography role.

## Contour and color treatment

The fragment shader samples 8 evenly spaced directions at half radius and 16 evenly spaced directions at full radius. The fixed radius is 4 CSS pixels. `resize()` multiplies both radius and channel shift by renderer pixel ratio, then samples the drawing-buffer texture with inverse target dimensions. Equal-alpha samples keep the first winning direction.

Coverage is `smoothstep(1 / 255, 0.26, alpha)`. The shader records the strongest sampled glyph alpha and its offset, then computes only the outer band:

```glsl
glyphCoreCoverage = coverage(centerAlpha);
dilatedCoverage = coverage(max(centerAlpha, sampledAlpha));
contour = dilatedCoverage * (1.0 - glyphCoreCoverage);
```

Binary support is `contour >= 1 / 255`. The glyph core used by tests is mask alpha greater than `220 / 255`. Pixels outside finite support return `source` immediately.

Inside support, the shader derives a normal from the winning glyph-mask offset and a tangent whose sign follows scroll direction. It samples the displaced geometry three times on equal-radius vectors separated by 120 degrees:

```glsl
cyanDirection = normal;
magentaDirection = -normal * 0.5 + tangent * 0.8660254;
yellowDirection = -normal * 0.5 - tangent * 0.8660254;
```

The base channel shift is `1.75` CSS pixels. Scroll energy expands it from `0.8` to `2.35` times that value. The shader subtracts the minimum shared alpha from the three displaced samples, so only their spatially separated coverage remains. Each displaced sample keeps its own straight geometry color and mixes toward the same cyan, magenta, or yellow palette used by the pointer prism. A concentrated geometry-fringe and contour-peak mask then mixes that refracted result into the current geometry pixel. The result is channel/sample displacement. No color layer is placed around text.

The current source alpha remains authoritative. The pass does not create displaced silhouette pixels or change coverage:

```glsl
outputAlpha = source.a;
outputRgb = clamp(outputStraight, 0.0, 1.0) * source.a;
```

Tone and energy are clamped to `[0, 1]`. Dark scenes use a baseline strength of `0.18` plus up to `0.28` from scroll energy. Paper multiplies the full profile by exactly `0.5`. Direction is reduced to `-1`, `0`, or `1`; zero behaves as positive. Its sign flips the tangent and therefore swaps the spatial orientation of the magenta and yellow samples.

The raw scroll energy still decays in `Experience`. The shader maps its visible envelope with `smoothstep(0.012, 0.1, energy)` and compensates the falling strength before the final fade. A real 180 CSS pixel impulse therefore holds a readable CMY split for the first few hundred milliseconds and reaches zero vivid pixels by the 700 ms capture. At zero energy, a `0.36` multiplier leaves only the established quiet contour baseline. This mapping exists because an immediate framebuffer readback can otherwise pass while the full-page screenshot, and the human eye, sees no color.

## Invariants

The implementation and regression tests enforce these rules:

1. RGBA is byte-identical outside binary contour support.
2. At least one geometry pixel changes when contour support overlaps nonzero source alpha.
3. Geometry alpha and coverage are unchanged everywhere.
4. Output channels obey `RGB <= alpha`.
5. Glyph core pixels are unchanged by the geometry pass.
6. The visible Troika copy renders after the composer.
7. A `GPUComputationRenderer.init()` failure disables only pointer displacement. Interactive mode and the composer still run the contour pass.
8. No rectangle, copy-field, or vertex-wrap readability state remains.
9. No full-size mask target exists in direct modes.
10. After warm-up, 240 calls through the fixed-size render loop keep target identity, target allocation count, target resize count, and `renderer.info.memory.textures` unchanged.

## Renderer state

`renderMask()` saves and restores the current render target, `autoClear`, clear color and alpha, viewport, scissor rectangle, and scissor-test flag. It does not change Troika visibility, material, opacity, palette, render order, camera state, or `scene.overrideMaterial`.

The method uses preallocated `Color` and `Vector4` instances for saved state. The steady render path creates no arrays, vectors, materials, textures, or render targets.

## Lifecycle and bypasses

The constructor creates only the pass material and uniforms. The mask target remains `null`. Before allocation, `resize()` records rounded device dimensions with `Math.round(cssSize * pixelRatio)`. If a caller renders before its first resize, the guarded fallback is `1 × 1`; the production owner always resizes first.

| Event | Result |
|---|---|
| Construct | Pass and uniforms exist; `maskTarget === null`. |
| Resize while direct | Latest rounded device size is recorded; no allocation. |
| `renderMask()` or `warmup()` while direct | No-op; target remains `null`. |
| Enter interactive | Pass becomes enabled; target remains `null`. |
| First interactive mask render or warm-up | One target is allocated at the recorded device size. |
| Same-size resize while interactive | No-op. |
| Changed-size resize while interactive | Existing target receives one `setSize()` call. |
| Enter direct | Target is disposed and set to `null` immediately. |
| Return to interactive | A later mask render allocates a new target using the last recorded size. |
| Call after disposal | No-op; target cannot be recreated. |

Mode changes, repeated resize values, and disposal are idempotent. `Experience` owns disposal order: it disposes `PixelTrailPass` and its composer first, then disposes the externally supplied `GlyphContourPass` once.

Direct mode covers compact viewports, coarse input, reduced motion, and an open case study. Its allocation invariant is exact: `maskTarget === null`. The composer can still run the glyph pass if `GPUComputationRenderer.init()` fails, because pointer activity and glyph activity have separate gates.

## Diagnostics

Production builds expose no mutable diagnostics by default. The exact query `?diagnostics=glyph-contour` installs `window.__portfolioDiagnostics` for Playwright and manual inspection. It can freeze motion, switch among composite, bypass, mask, and contour views, request a frame, and read immutable resource counters.

The debug shader modes execute the same mask and contour calculation:

- `composite` applies the treatment.
- `bypass` returns source geometry.
- `mask` shows Troika alpha.
- `contour` shows binary affected support.

Mask and contour debug views omit the final visible copy draw so the captured support remains measurable. Composite and bypass keep the normal render order.

## Alternatives considered

### Mask owned by `WebGLCopy`

Rejected. DOM synchronization would also own renderer targets, post-processing state, and bypass behavior. That mixes unrelated lifecycle concerns and makes resource testing indirect.

### Mask folded into `PixelTrailPass`

Rejected. Pointer simulation, copy masking, both shaders, and mode resources would share one failure domain. A failed computation renderer could remove text separation.

### DOM or canvas text mask

Rejected. A second text layout would drift from the rendered Troika SDF, outline, wrapping, opacity, and viewport placement.

### Troika override material

Rejected. It renders glyph quads instead of glyph coverage and recreates the rectangle problem at character scale.

## Verification

`tests/e2e/glyph-contour.spec.ts` covers selector mirroring, exact locality, glyph-core integrity, alpha and premultiplication, the paper factor, 240-frame resource stability, one resize, and all direct modes. `tests/e2e/glyph-contour-visual.spec.ts` drives real 180 CSS pixel scroll impulses in both directions, decodes the saved 1440 × 900 PNG, checks cyan, magenta, and yellow balance at native scale, verifies the paper factor and project selector path, and records fresh-impulse decay frames through 700 ms. `tests/e2e/trail-isolation.spec.ts` keeps the Phase A pointer contract and excludes only binary glyph-contour support from quiet-rest chroma checks.

Visual captures and raw metrics live under ignored `artifacts/phase-b/`. The accepted tuning set uses the `after-refraction-balanced` prefix under `artifacts/phase-b/visual-tuning/`.
