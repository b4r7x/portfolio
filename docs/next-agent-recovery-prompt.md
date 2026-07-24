# Portfolio recovery handoff and next-agent prompt

> Historical snapshot — 2026-07-19

Status: focused fix implemented and verified locally

Updated: 2026-07-13

Workspace: `/Users/voitz/Projects/portfolio-web`

Canonical intent: [`portfolio-creative-direction.md`](./portfolio-creative-direction.md)

## Read this first

The user rejected the broad Source Matter redesign and asked to preserve only
the focused interaction and readability fixes. Do not restart a redesign, do
not resurrect the rejected Diffgazer/tiny-spec forms, and do not describe the
site as approved or finished before a fresh browser review.

This workspace now has local Git. The focused repair began from `111fa90`; the
rejected redesign is retained on `backup/rejected-source-matter-20260713`.
There is no configured remote. Local commits are acceptable; do not push to
GitHub while the user is still reviewing the work.

Run the site with:

```bash
pnpm install
pnpm dev
```

Open the URL printed by Vite. The experience is served from `/`.

## Current focused fix set

The active diff is intentionally narrower than a redesign:

- semantic journey copy is the final visible text and uses controlled
  difference compositing;
- Troika is now a glyph-mask source only;
- paper-theme pointer and glyph prisms use stronger, darker CMY inks;
- three fact-divider declarations were removed;
- settled desktop case sculptures continue ambient motion;
- the Patch Current footer adds a seeded source-control ASCII current;
- focused Playwright coverage was added or updated for each behavior.

Treat this as implemented but not yet visually approved by the user.

## Non-negotiable text and geometry contract

1. Semantic DOM copy is the sharp, final visible copy.
2. When WebGL copy preparation succeeds, selected nodes use a white source
   fill. Difference blending belongs to the parent copy group, not every child.
3. `copyScene` contains synchronized Troika text for the glyph-alpha mask only.
   It is not rendered after the composer or presented as visible text.
4. Geometry remains intact behind copy. Only geometry color inside the outer
   glyph contour may split into CMY samples.
5. The treatment may not change geometry alpha, silhouette, or coverage.
6. No rectangular copy field, vertex wrap, panel, blur plate, text shadow, or
   opaque billboard may substitute for compositing.
7. Per-frame `WebGLCopy.update()` and `GlyphContourPass.renderMask()` run only in
   interactive mode.
8. Compact, coarse-pointer, reduced-motion, and open-case modes are direct:
   there is no mask target and no glyph-mask work.
9. On WebGL context loss or disposal, remove
   `data-webgl-copy-ready`; semantic copy then inherits `--page-fg`.

Current pipeline:

```text
copyScene -> transparent glyph-alpha target only

geometryScene -> pointer displacement, when active
              -> glyph-contour geometry pass
              -> WebGL canvas

semantic DOM -> group-level mix-blend-mode: difference -> final sharp copy
```

There must be no helper or render step that draws the mask scene as final copy.

## DOM compositing details

- `html[data-webgl-copy-ready="true"] [data-webgl-copy]` remains visible white
  text with no text shadow.
- Journey groups marked `[data-journey-copy]` use
  `mix-blend-mode: difference`.
- Case `.case-view__heading` and `.case-view__facts` use the same group-level
  blend behavior.
- While a case is open, underlying journey copy inside `main` is hidden so it
  cannot show through the case viewport.
- The CSS declarations that drew a top divider on preview rows, a top divider
  on the case facts group, and bottom dividers on case fact rows are removed.
  The facts and their three data rows remain.

## Glyph and pointer prism

`GlyphContourPass` still owns one lazy drawing-buffer-sized RGBA8 mask target.
It renders normal Troika SDF materials into transparent clear, samples a
4-CSS-pixel outer dilation, and takes three geometry samples on 120-degree
vectors. Pixels outside contour support are byte-identical to the source.

Dark glyph-contour strength remains `0.18 + energy * 0.28`. Paper multiplies
that full profile by `0.88`, not `0.5`. Both the glyph contour and pointer prism
interpolate from the dark CMY palette to darker subtractive paper inks:

- cyan: `(0, 0.498, 0.549)`;
- magenta: `(0.663, 0, 0.345)`;
- yellow: `(0.561, 0.424, 0)`.

The paper pointer profile retains `0.82` of dark chroma while keeping its finer
grid and lower displacement. This is deliberate: the earlier half-strength
treatment was practically invisible on paper.

Do not tune these values from isolated pixel counts alone. Review full-scale
dark and paper screenshots after a real scroll or pointer impulse.

## Case-study behavior

Open cases still switch the pointer and glyph contour to direct mode. This does
not mean the sculpture must freeze. On desktop with normal motion preferences,
the existing organism ambient motion continues after the case transition
settles. Mobile and reduced-motion case views remain still.

The route, case content, focus restoration, lazy media lifecycle, and reversible
open/close transition remain unchanged. The fix removes only the previous
`caseIsSettled` motion gate.

## Patch Current footer

The footer signature is a semantic footer over a decorative 2D canvas. The
canvas is `aria-hidden`, ignores pointer events, and never blocks the email or
GitHub links.

`src/experience/patch-current.ts` draws a seeded ASCII field from source-control
glyphs and quiet `diff`, `commit`, `patch`, `fix`, and `feat` labels. Seven
implicit currents merge and drift across the footer. A fine pointer bends the
field and reveals a restrained CMYK edge.

Lifecycle and motion rules:

- fine-pointer desktop draws at a throttled 24 fps;
- touch, compact, non-hover, and reduced-motion profiles draw one deterministic
  static frame;
- work pauses while the footer is unrevealed, the document is hidden, or a case
  study owns the viewport;
- resize updates the capped pixel ratio and redraws safely;
- missing 2D context returns a no-op controller, leaving WebGL and routing
  usable;
- `bootstrap.ts` starts the controller with site chrome and disposes it on a
  non-persisted `pagehide`.

Do not move footer links into the canvas or turn the field into a continuous
full-page animation.

## Files in the focused scope

| Path | Current responsibility |
|---|---|
| `src/experience/main.ts` | No final copy-scene render; interactive-only mask work; desktop case ambient scheduling. |
| `src/experience/styles.css` | Visible difference copy groups, hidden underlying case copy, removed fact dividers, Patch Current layout. |
| `src/experience/glyph-contour-pass.ts` | `0.88` paper factor and tone-aware CMY inks. |
| `src/experience/pixel-trail-pass.ts` | `0.82` paper chroma and the same tone-aware inks. |
| `src/experience/webgl-copy.ts` | DOM-to-Troika synchronization for mask generation only. |
| `src/experience/patch-current.ts` | Footer field, interaction, motion profiles, pause rules, resize, and disposal. |
| `src/bootstrap.ts` | Starts and disposes Patch Current independently of the WebGL chunk. |
| `index.html` | Decorative footer canvas and concise Patch Current status copy. |

## Focused verification

Run the baseline gates:

```bash
pnpm check
pnpm test:unit
pnpm build
```

Then run the affected browser files:

```bash
pnpm exec playwright test \
  testing/e2e/glyph-contour.spec.ts \
  testing/e2e/glyph-contour-visual.spec.ts \
  testing/e2e/trail-isolation.spec.ts \
  testing/e2e/regressions.spec.ts \
  testing/e2e/case-studies.spec.ts \
  testing/e2e/patch-current.spec.ts
```

Required visual checks at 1440 × 900 and 390 × 844:

- text stays sharp and visibly flips across dark, paper, and geometry;
- paper CMY splitting is readable without becoming a permanent rainbow glow;
- no preview or case fact rules cross the sculpture;
- a settled desktop case moves subtly, while mobile and reduced motion stay
  still;
- Patch Current reads as a final open-source-developer scene, with accessible
  links above it and a deterministic static mobile state.

Automated tests are regression evidence, not visual approval.

## Next-agent prompt

Continue from the current local state. Preserve the focused scope and the
contracts above. Inspect the real browser result before changing strength,
stacking, or motion. Fix root causes only; do not reintroduce the rejected
redesign, a display draw of the mask scene, hidden semantic copy, the weakened
paper profile, fact dividers, or a frozen desktop case. Keep all work local
until the user explicitly asks to publish it.

## Copy/paste handoff prompt

```text
You are taking over `/Users/voitz/Projects/portfolio-web`.

Read these files before changing anything:

- `docs/next-agent-recovery-prompt.md` (this handoff)
- `docs/portfolio-creative-direction.md`
- `docs/glyph-mask-architecture.md`
- `docs/phase-5-checkpoint.md`
- `src/experience/data.ts`
- `src/experience/main.ts`
- `src/experience/styles.css`
- `src/experience/thread-organism.ts`

The user wants a monochrome open-source developer portfolio with the authored
discipline of an editorial reference and the technical depth of Codrops, but it
must remain their own system. They rejected the broad Source Matter redesign.
Keep the focused fixes already on `main`; do not revive that redesign.

Repository state:

- Current commit: `ed2922c feat: sharpen project compositing and add patch current`.
- The rejected redesign is retained locally on
  `backup/rejected-source-matter-20260713`.
- There is no configured remote. Do not push to GitHub.
- `.nuke/` is already in `.gitignore`. Use it for screenshots, notes, and
  isolated prototypes. Do not commit `.nuke/` artifacts.
- Start locally with `pnpm install` and `pnpm dev`.

What is already fixed and must remain intact:

- Semantic DOM text is the final visible copy.
- Troika/WebGL copy is a mask source only, never final text.
- Glyph contour and pointer CMY treatments are tone-aware and stronger on the
  paper theme.
- Fact dividers that crossed the sculpture were removed.
- Settled desktop cases continue ambient motion; mobile and reduced motion stay
  still.
- Patch Current is a seeded, accessible footer canvas. Its links remain real
  DOM links above the decorative canvas.
- Existing routing, focus restoration, lazy media lifecycle, keyboard access,
  and reduced-motion behavior are regression contracts.

The problem to solve is not that `mix-blend-mode` is missing. Browser evidence
showed that `[data-journey-copy]` computes to `difference` and that normal and
difference screenshots differ. The effect is visually weak because the layout
almost never puts text over the 3D object:

- `styles.css:301-317`: fixed canvas behind the DOM.
- `styles.css:634-657`: odd project copy in columns 1-5, even project copy in
  columns 8-12.
- At 1440 x 900, measured overlap is roughly 130 px for Diffgazer, 40 px for
  tiny-spec, and a thin partial sliver for nuke-skills.
- Case heading/facts use `difference` at `styles.css:911-943`, but sit over a
  dark, low-contrast form without a designed collision event.

The 3D also reads as one generic ribbon organism. `data.ts` names
`diffraction`, `relay`, and `reactor`, while `thread-organism.ts` uses one
48-strand x 128-sample system with parameterized samplers. Make the silhouettes
and motion semantics unmistakable:

- Diffgazer: five inspection apertures/beams crossing one review phrase.
- tiny-spec: `PLAN -> BUILD -> VALIDATE` lanes with one visible retry branch.
- nuke-skills: evidence reactor/ledger with skill nodes and an accepted/rejected
  path.

The agreed design direction is a hybrid:

1. Use a choreographed, scroll-scrubbable project machine. The shared grammar is
   `idle evidence field -> machine approaches -> one copy-crossing proof beat ->
   resolved project diagram -> readable hold`.
2. Use an explicit WebGL compositor only during that proof beat. Render active
   geometry and the Troika mirror into separate masks or targets. Compute local
   glyph-alpha x geometry coverage/depth overlap. Apply inversion and CMYK
   registration only in the overlap and real glyph contour.
3. Keep DOM text as the final accessible source. If the overlay is above the DOM,
   draw only the collision fringe or registration fragments. A render target
   underneath the DOM cannot recolor DOM pixels by itself.
4. Do not make the compositor permanent, do not add a white panel, do not use a
   rectangular text mask, and do not hide semantic copy.
5. On mobile and `prefers-reduced-motion`, show the resolved machine and one
   static registration mark. No dynamic collision pass is required.

Do not implement all three projects immediately. First build an isolated
Diffgazer prototype in `.nuke/prototypes/` and capture it at 1440 x 900 and
390 x 844. It must pass these falsifiers before production code changes:

- With DOM hidden for two seconds, a reviewer can identify the five-lens form.
- The collision covers about 8-12% of the active heading glyphs at its plateau.
- Outside a 3-5 CSS pixel contour around actual glyph alpha, pixel/color delta
  is <=1%.
- The result is readable on black and paper, with no global color wash.
- Resize, font sync, keyboard focus, selection, and deep links stay aligned.
- Desktop event performance remains above 55 FPS on a mid-tier laptop, with no
  per-frame allocations of arrays, materials, or targets.
- Mobile and reduced motion remain static, legible, and accessible.

If the silhouette fails, redesign geometry/layout before touching shaders. If
the compositor fails, keep the authored collision and remove the expensive
pass. Every failure must identify which layer is wrong.

Use these references when making the decision:

- MDN `mix-blend-mode`: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mix-blend-mode
- Codrops Accessible WebGL Text: https://tympanus.net/Tutorials/AccessibleWebGLText/
- Codrops dual-scene fluid X-ray: https://tympanus.net/codrops/2026/03/23/building-a-dual-scene-fluid-x-ray-reveal-effect-in-three-js/
- Fluid Triangle source, inspiration only: https://github.com/javierbyte/fluid-triangle

Before handing back:

- Run `pnpm check`, `pnpm test:unit`, and `pnpm build` after production edits.
- Run the affected Playwright suites from the handoff document.
- Capture before/after screenshots and save only ignored artifacts in `.nuke/`.
- Report exactly what changed, what was measured, and which falsifier gates
  passed or failed.
- Do not claim the site is award-winning or visually approved without a fresh
  browser review.
```
