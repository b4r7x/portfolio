# Portfolio recovery handoff and next-agent prompt

Status: work stopped by the user on 2026-07-12  
Workspace: `/Users/voitz/Projects/portfolio-web`  
Canonical intent: [`portfolio-creative-direction.md`](./portfolio-creative-direction.md)

## Read this first

The current site is not approved and is not “Phase 5 complete.” Do not trust
that wording in `README.md` or `docs/phase-5-checkpoint.md`. Those files describe
an earlier optimistic checkpoint and now overstate the quality and verification
state.

There is no `.git` directory in `portfolio-web`. Do not run reset/checkout
commands and do not assume any file can be restored from version control. Treat
the current workspace as user-owned state.

## What went wrong in the previous implementation

This is intentionally blunt.

### 1. I implemented before locking the interaction contract

I repeatedly translated “text and geometry should interact” into masks,
rectangles, outlines, and vertex wrapping before confirming what the user meant.
The user eventually clarified the actual rule: the geometry stays intact behind
the copy, the copy is on top, and only pixels near real glyph contours split
optically.

### 2. I substituted generic Three.js forms for a specific visual idea

Early iterations used a human figure, path-like progression, worms, knots, and
generic geometric forms. Some were technically functional, but they looked like
experiments rather than an award-quality authored system. The generated concept
images set a much higher bar than the browser implementation.

### 3. I carved a rectangular void behind text

The shader in `thread-organism.ts` still contains `wrapCopy()`. It uses one copy
rectangle and pushes vertices away in NDC. Earlier versions also masked geometry
out completely. Even after the hard mask was removed, the wrap preserved the
wrong “indented object” behavior.

This directly contradicts the latest requirement.

### 4. I used a rectangular post-process field instead of glyphs

`pixel-trail-pass.ts` still contains `uCopyRect`, `uCopyFieldStrength`, and
`copyField()`. The effect is based on the bounding rectangle of a copy block,
not actual glyph alpha. It is transient and driven by scroll energy. It cannot
solve readability precisely and can leave a visible rectangular treatment.

### 5. I broke the deer hover while fixing its fill

The user wanted the same light facet fill at rest and hover, with visible prism
added on hover.

The prior hover path switched from direct rendering to a lower-resolution
composer and mishandled translucent RGB/alpha, making the deer appear more
filled. A subagent changed the composer to preserve source alpha/luminance and
added a zero-luminance chroma delta. Quantitative fill invariance improved, but
the user immediately reported that the diffraction was no longer visible.

Current result: equal-looking fill may be closer, but the required hover effect
is effectively gone. A passing numeric test did not protect the actual visual
requirement.

### 6. I allowed tests to substitute for visual judgment

The latest deer regression constrains alpha mass, luminance, and coverage and
still asks for colored pixels. It passed while the user could not see the split.
Pixel counts are necessary diagnostics, not proof that an interaction reads
correctly at normal viewing size.

### 7. I changed too many things between checkpoints

While the user was reviewing one effect, I also tuned mobile offsets, project
composition, copy fades, theme behavior, and other sections. This made it harder
to identify which change caused a regression and eroded trust.

### 8. I treated “good engineering” as “finished design”

The implementation gained routing, fallbacks, accessibility, responsive modes,
tests, caching, and warm-up. Those are useful. They do not compensate for an
interaction that looks wrong. The handoff must keep engineering quality without
using it to argue against what the user sees.

### 9. I overclaimed completion

`docs/phase-5-checkpoint.md` calls the experience final. It is not. Performance
numbers there were also measured before the latest composer change, which now
renders at the full renderer pixel ratio during hover. Those numbers must be
considered stale until reprofiled.

## Current implementation state

### Implemented and worth preserving, but reverify

- Semantic, data-driven project content in `src/experience/data.ts`.
- Routed project details with reversible open/close, focus restoration, and
  lazy media.
- One persistent Three.js scene and project-specific visual families.
- Deer fragments loaded from the old portfolio asset.
- Deer surface is now lightly filled at rest.
- Deer surface/wire/points use a theme foreground and can turn dark on paper.
- Staged journey copy opacity removes both old and new copy around the theme
  switch.
- Critical body/root colors now use `--page-bg` / `--page-fg`, fixing one
  source of white-on-white DOM copy.
- Desktop pointer, mobile/direct, reduced-motion, context-loss, and route
  infrastructure.
- Nuke/atomic trefoil direction, which the user explicitly liked.

None of these should be called approved without a fresh visual check.

### Broken or not approved

1. Deer hover no longer has a perceptible diffraction effect.
2. Deer fill must remain equally light between rest and hover while diffraction
   returns.
3. `wrapCopy()` physically pushes geometry around a rectangular copy box.
4. `copyField()` is rectangle-based, not glyph-based.
5. Profile facts can become hard to read when the organism crosses behind them.
6. Diffgazer and tiny-spec visual forms are not approved at the same level as
   nuke-skills.
7. Header and footer have improved during iteration but have not received final
   approval.
8. The latest mobile offset changes in `visual-state-layout.ts` were typechecked
   but were not re-captured and approved after the final adjustment.
9. Full test/build/performance verification has not been rerun after the latest
   deer shader change.
10. `README.md` and `docs/phase-5-checkpoint.md` contain stale completion claims.

## Exact technical hotspots

### `src/experience/pixel-trail-pass.ts`

- Global Codrops-inspired grid simulation is here.
- `copyField()` uses `uCopyRect`; this is the wrong primitive for text.
- The recent deer fix sets output alpha from the source and computes a bounded
  zero-luminance chroma contribution. This appears to preserve fill but makes
  hover diffraction too weak/invisible.
- Composer resolution was changed to match the renderer. That improved rest vs
  hover consistency but may have increased GPU cost.
- Do not simply restore the old unpremultiply path; it caused visibly stronger
  fill.

### `src/experience/thread-organism.ts`

- `wrapCopy()` still offsets ribbon/point clip positions based on a rectangle.
- `uCopyRect` and `uWrapStrength` still flow through material uniforms.
- Deer facet material uses a light always-on surface opacity. Preserve the
  intended baseline.
- Deer surface, wire, and points receive the theme-aware foreground.

### `src/experience/main.ts`

- Computes one rectangular copy rect from `[data-journey-copy]`.
- Scroll energy drives `pixelTrail.setCopyField(...)`.
- Geometry post-process renders first; `renderCopyScene()` renders copy last.
  The final ordering is correct and should remain.
- A proper glyph mask would be rendered after `webglCopy.update()` and before
  the geometry post-process.

### `src/experience/webgl-copy.ts`

- Troika text mirrors selected semantic DOM copy and is already positioned to
  match it.
- It is the natural source for an exact glyph-alpha render target.
- Current selectors do not include all `.profile-facts dt/dd` and
  `.project__preview-facts dt/dd` entries that need protection when geometry
  passes behind them.

### `src/experience/styles.css`

- Elements mirrored by WebGL receive `data-webgl-copy` and their DOM fill is
  made transparent while remaining semantic/selectable.
- Root/body theme variables are the current source of truth.
- Avoid adding panels, pseudo-element backgrounds, blur plates, or text-shadow
  hacks as a substitute for correct compositing.

### Tests and artifacts

- `tests/e2e/trail-isolation.spec.ts`: pointer/grid and new deer invariance
  diagnostics.
- `tests/e2e/regressions.spec.ts`: theme transition, copy, contrast, fallback,
  route, and mobile checks.
- `artifacts/current-feedback/`: latest manually captured states.
- `.nuke/2026-07-12-074251-debug-deer-hover-fill/debug.md`: diagnosis of the
  deer fill mismatch; its claim of a successful final visual result is no
  longer accepted by the user.

## Mandatory repair order

Do not fix everything in one wave.

### Phase A — deer only

Goal: restore a clearly visible, restrained CMYK/grid split during pointer
movement without changing the light facet fill.

Rules:

- Change only the deer/pointer post-process scope and its focused tests.
- Rest screenshot is the fill baseline.
- Hover screenshot must preserve the same grayscale fill while showing visible
  colored/refraction edges at normal page scale.
- Do not touch copy masking, layout, project forms, mobile offsets, header, or
  footer in this phase.
- Show a rest/hover pair and, preferably, a short pointer-motion recording.
- Stop and wait for explicit user approval before Phase B.

Acceptance:

- grayscale rest/hover comparison shows no perceptible fill strengthening;
- alpha/luminance/coverage drift remains small;
- a human can clearly see the prism without zooming into a pixel crop;
- the effect decays cleanly;
- mobile/reduced modes remain direct and color-free.

### Phase B — glyph-contour text separation

Begin only after Phase A is accepted.

Goal: keep text sharp and on top while geometry remains intact beneath it and
splits locally around real glyph contours.

Preferred architecture:

```text
visible Troika copy scene -> transparent glyph-alpha FBO
geometry scene -> glyph-contour CMYK post-process -> screen
visible Troika copy scene -> screen last
```

Rules:

- Remove `wrapCopy()` and rectangular vertex displacement.
- Remove/replace rectangular `copyField()` for copy readability.
- Sample the alpha/SDF of actual visible glyphs.
- Compute a small contour/gradient dilation, roughly 3–5 screen pixels.
- Preserve the base geometry pixel and alpha; add/mix restrained CMYK fringe.
- Pixel differences outside the glyph dilation must be zero.
- Include headings, body copy, metadata, profile facts, and project facts.
- Paper strength is about half the dark strength.
- Disable mask FBO and glyph prism cost in mobile/coarse/reduced/case modes.
- Keep `renderCopyScene()` last and untouched by post-processing.
- Do not use a DOM rectangle, background plate, blur, or text shadow as the
  core solution.
- Show the About screenshot with the facts table crossing the organism.
- Stop for explicit approval again.

### Phase C — only after both interactions are approved

- Re-evaluate Diffgazer and tiny-spec project forms.
- Review header and footer against the creative-direction document.
- Re-capture the last mobile composition changes.
- Run full functional, accessibility, and performance verification.
- Correct stale README/checkpoint claims only after the visual direction is
  genuinely approved.

## Verification commands

Do not run all of these before the first visual checkpoint. Use the smallest
relevant command during each phase.

```bash
pnpm dev --host 127.0.0.1
pnpm check
pnpm test:unit
pnpm exec playwright test tests/e2e/trail-isolation.spec.ts
pnpm exec playwright test tests/e2e/regressions.spec.ts
pnpm test
pnpm build
```

A Vite server may already occupy port 5174. Discover the active URL before
starting another server.

## Copy-paste prompt for the next agent

```text
You are taking over an unfinished, visually sensitive WebGL portfolio in:

/Users/voitz/Projects/portfolio-web

Do not trust prior “complete” claims. First read, in full:

1. docs/portfolio-creative-direction.md
2. docs/next-agent-recovery-prompt.md
3. .nuke/2026-07-12-074251-debug-deer-hover-fill/debug.md

There is no git repository in this directory. Preserve all user-owned files and
do not run reset/checkout commands.

Your working style must be visual-first and phase-gated. Do not make broad
improvements. Do not continue to the next phase without explicit user approval.

PHASE A ONLY:

Fix the hero deer hover interaction.

The approved baseline is a lightly filled polygonal deer at rest. During real
desktop pointer movement, the same deer must gain a clearly visible but
restrained Codrops-like grid/prism diffraction. The underlying light facet fill
must remain perceptually identical. Hover must not increase surface opacity,
luminance, silhouette coverage, wire/point brightness, scale, or base material
strength. However, preserving fill by making the CMYK split invisible is also a
failure; that is the current regression.

Inspect these files first:

- src/experience/pixel-trail-pass.ts
- src/experience/thread-organism.ts
- src/experience/main.ts
- tests/e2e/trail-isolation.spec.ts

Known history:

- The old composer path made translucent deer fill visibly stronger because
  direct and postprocessed paths disagreed on RGBA handling and resolution.
- The latest patch preserved source alpha/luminance and added a gamut-bounded
  zero-luminance chroma delta. Numeric tests pass, but the user can no longer
  see the diffraction.
- Do not blindly restore the old straightColor/unpremultiply behavior.
- Diagnose the correct straight/premultiplied color contract and preserve
  actual spatial/channel separation at normal viewing size.

Before editing:

1. Run the site in a real Chromium viewport at 1440x900.
2. Capture rest and pointer-active screenshots.
3. Measure alpha/luminance/coverage, but also inspect the full-size pair.
4. State the root cause and the smallest intended change.

After editing:

1. Capture the same rest/active pair and a short pointer-motion sequence.
2. Prove fill invariance in grayscale.
3. Prove the prism is visible to a human at full-page scale, not merely by a
   colored-pixel counter.
4. Verify mobile/reduced modes have no CMYK interaction.
5. Run pnpm check and the focused trail Playwright test.
6. Present the artifacts and STOP. Ask for approval before doing anything else.

Do not touch text masking, copy layout, mobile offsets, project forms, header,
footer, wording, or routing in Phase A.

PHASE B EXISTS BUT IS NOT AUTHORIZED UNTIL THE USER ACCEPTS PHASE A:

Replace rectangular copy wrapping with an exact Troika glyph-alpha FBO. Keep
the object intact behind text, render text last/on top, and apply only a small
glyph-contour CMYK split to geometry. No indentation, void, panel, blur, or
rectangle. See the handoff document for the complete contract.

The user has low trust after repeated visual regressions. Do not argue from
tests when a screenshot contradicts them. Show one controlled improvement at a
time.
```

