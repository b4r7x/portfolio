# Standalone handoff prompt for the next portfolio agent

Copy everything below into the next agent as one prompt. This file is a fresh
handoff. It supersedes any shorter prompt that only says to increase
`mix-blend-mode` strength.

---

You are taking over the local project at:

`/Users/voitz/Projects/portfolio-web`

Your job is to continue the portfolio work with care. The target is a distinct,
high-craft monochrome open-source developer portfolio with the authored pacing
and thesis of [an editorial reference]([reference removed]) and
the technical quality of Codrops experiments, but it must be Bartek's own
system. Do not copy another site's surface or stack unrelated WebGL demos onto
the page.

## Read and establish the baseline

Read these files first:

- `docs/portfolio-creative-direction.md`
- `docs/next-agent-recovery-prompt.md`
- `docs/glyph-mask-architecture.md`
- `docs/phase-5-checkpoint.md`
- `src/experience/data.ts`
- `src/experience/main.ts`
- `src/experience/styles.css`
- `src/experience/thread-organism.ts`
- `src/experience/webgl-copy.ts`
- `src/experience/glyph-contour-pass.ts`

Then inspect the real browser at 1440 x 900 and 390 x 844. Use a local Vite
server. Do not trust a unit test or a CSS declaration as visual proof.

Repository facts:

- Branch: `main`.
- Current focused-fix commit: `ed2922c feat: sharpen project compositing and add patch current`.
- The rejected broad redesign is retained at
  `backup/rejected-source-matter-20260713`.
- There is no configured Git remote. Do not push to GitHub.
- `.nuke/` is already in `.gitignore`. Store screenshots, measurements, and
  prototypes there. Do not commit `.nuke/` artifacts.
- Existing uncommitted documentation changes are intentional handoff notes.
  Do not erase them.

## What the user wants preserved

Keep the focused fixes already on `main`:

- Semantic DOM text is the sharp, final visible text.
- Troika text is an auxiliary glyph-mask source, never final visible copy.
- Glyph contour and pointer CMY treatments use a stronger paper-theme profile.
- The unwanted preview and case fact divider rules are removed.
- Settled desktop case sculptures keep subtle ambient motion.
- Mobile and `prefers-reduced-motion` remain still and readable.
- Patch Current is an accessible, seeded footer canvas. Its email and GitHub
  links remain real DOM links above the decorative canvas.
- Routing, focus restoration, keyboard behavior, lazy media, and case open/close
  lifecycle are regression contracts.

Do not revive the rejected Source Matter redesign. Do not replace the page with
a new visual language. Keep changes local until the user explicitly asks for a
commit or publication.

## The actual failure

The current problem is not that `mix-blend-mode` is unsupported or misspelled.
Browser inspection showed that `[data-journey-copy]` computes to
`mix-blend-mode: difference`, and normal versus difference screenshots do
change. The effect is almost invisible because the composition gives it almost
no meaningful overlap:

- `src/experience/styles.css:301-317` places `#experience-canvas` behind the
  DOM as a fixed, full-viewport canvas.
- `src/experience/styles.css:634-657` uses a 12-column project grid. Odd copy
  sits in columns 1-5 and even copy in columns 8-12.
- At 1440 x 900, measured object/copy overlap is approximately 130 px for
  Diffgazer, 40 px for tiny-spec, and a thin sliver for nuke-skills.
- `src/experience/styles.css:911-943` applies the same blend to case heading and
  facts, but those blocks sit over a dark, low-contrast form with no authored
  collision or timing.

The visual result is therefore a spatial design failure. Increasing opacity,
changing the blend mode, or adding a white panel will not fix it.

Use these existing captures as evidence:

- `.nuke/current-diffgazer.png`
- `.nuke/current-tiny-spec.png`
- `.nuke/current-nuke-skills.png`
- `.nuke/case-settled-diffgazer.png`
- `.nuke/case-settled-tiny-spec.png`
- `.nuke/case-settled-nuke-skills.png`

## Why the 3D feels generic

`src/experience/data.ts:43-50` has the names `diffraction`, `relay`, and
`reactor`. `src/experience/thread-organism.ts:345-475` has three sampler
functions, but they all render through one 48-strand x 128-sample ribbon and
ASCII material system (`thread-organism.ts:1209-1215`). The current forms read
as one decorative organism with different parameters:

- Diffgazer looks like a shell, not five independent review lenses.
- tiny-spec looks like waves, not a compiler relay with retry.
- nuke-skills looks like a generic reactor ring, not evidence moving through
  skills and challenge checks.

The next version must communicate project identity through silhouette, motion,
and state changes even when the title is hidden.

## Design decision

Use a hybrid of an authored scroll event and an explicit compositor.

### Shared interaction grammar

`idle evidence field -> machine approaches -> one copy-crossing proof beat -> resolved project diagram -> readable hold`

The collision is a deterministic, scrub-safe scroll phase with a visible
plateau. It is not a random hover flash and not a permanent full-page effect.
CMYK/inversion appears only around the real glyph contour during the proof beat,
then decays back to monochrome.

### Project machines

- **Diffgazer:** five inspection apertures or beams. They cross one review line,
  briefly register in CMYK, then re-lock into five channels.
- **tiny-spec:** three compiler lanes: `PLAN -> BUILD -> VALIDATE`. A token is
  rejected at validation, loops through one retry gate, and returns.
- **nuke-skills:** evidence reactor or ledger. Skill nodes feed a nucleus; a
  challenge pulse traverses an accepted/rejected path before the ring settles.

### Mechanical implementation

During the proof phase only:

1. Render active geometry to a color/depth target or equivalent coverage pass.
2. Render the synchronized Troika mirror to a transparent glyph-alpha mask.
3. Compute local glyph-alpha x geometry-coverage/depth overlap.
4. Draw only the collision fringe or registration fragments in an overlay above
   the DOM, or use the existing DOM `difference` as a fallback where the real
   overlap exists.
5. Keep semantic DOM text as the final source of truth and selectable copy.

Important: a WebGL target underneath the DOM cannot recolor DOM pixels by
itself. Do not add a target and assume it changes the text. The overlay must be
explicit, localized, and aligned to the DOM after resize and font sync.

Reuse the existing `WebGLCopy`, `GlyphContourPass`, renderer lifecycle, and
Three.js targets where possible. Do not rewrite the renderer before proving the
Diffgazer interaction. Allocate expensive collision work only for the active
desktop phase. Mobile and reduced motion should use the resolved machine and a
small static registration mark without a dynamic mask target.

## Prototype gate

Do not implement all three projects immediately. First build an isolated
Diffgazer prototype in `.nuke/prototypes/`. It can be a scratch route, a debug
scene, or a standalone test harness, but it must not destabilize production.

Capture at 1440 x 900 and 390 x 844. The prototype passes only if all of these
are true:

1. With the DOM heading hidden for two seconds, a reviewer can identify the
   five-lens silhouette.
2. At the collision plateau, geometry covers roughly 8-12% of the active
   heading glyphs. It is obvious at normal scale without a color wash.
3. Outside a 3-5 CSS pixel contour around actual glyph alpha, pixel/color delta
   is <=1% against the same frame without the collision compositor.
4. The event reads on both black and paper backgrounds. No opaque panel, hollow
   text void, rectangular mask, blur plate, text shadow, or geometry alpha cutout
   is allowed.
5. Resize, font sync, keyboard focus, text selection, and deep links remain
   aligned and functional.
6. Mobile and `prefers-reduced-motion` show the resolved machine plus a static
   registration mark. They must not wait for a WebGL mask to become ready.
7. A mid-tier desktop profile stays above 55 FPS during the event. Do not create
   arrays, materials, or render targets per frame.

If the silhouette fails, fix geometry or layout before touching shader values.
If the compositor fails, remove it and keep the authored collision with the
simpler fallback. Every failed gate must identify whether the problem is form,
composition, compositing, accessibility, or performance.

## Hard prohibitions

Do not:

- increase `mix-blend-mode` strength and call the problem solved;
- keep the current side-by-side layout and pretend a tiny overlap is a feature;
- draw the Troika mask scene as visible final text;
- hide or replace semantic DOM copy;
- add a white card, rectangular hollow, blur plate, text shadow, or opaque
  billboard behind the heading;
- add permanent rainbow/CMYK noise across the page;
- resurrect the rejected Source Matter redesign;
- freeze the desktop case sculpture after the transition;
- remove keyboard access, selection, reduced-motion handling, or mobile fallback;
- claim "Awwwards winning" or "visually approved" without fresh browser proof.

## Research references

Use these as technical/design references, not copy targets:

- MDN `mix-blend-mode`: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mix-blend-mode
- Codrops Accessible WebGL Text: https://tympanus.net/Tutorials/AccessibleWebGLText/
- Codrops dual-scene fluid X-ray compositor: https://tympanus.net/codrops/2026/03/23/building-a-dual-scene-fluid-x-ray-reveal-effect-in-three-js/
- an editorial reference: [reference removed]
- Fluid Triangle source, physics/ASCII inspiration only: https://github.com/javierbyte/fluid-triangle

## Verification and handback

Before production changes, capture the isolated prototype and record the gate
measurements in `.nuke/`.

After production changes, run:

```bash
pnpm check
pnpm test:unit
pnpm build
pnpm exec playwright test \
  tests/e2e/glyph-contour.spec.ts \
  tests/e2e/glyph-contour-visual.spec.ts \
  tests/e2e/trail-isolation.spec.ts \
  tests/e2e/regressions.spec.ts \
  tests/e2e/case-studies.spec.ts \
  tests/e2e/patch-current.spec.ts
```

Review dark and paper at 1440 x 900, then mobile at 390 x 844, then reduced
motion. Automated tests are regression evidence, not visual approval.

When handing back, report:

- the exact files changed;
- the prototype screenshots and measured overlap;
- which prototype gates passed or failed;
- frame-rate observations and device/profile;
- accessibility and reduced-motion results;
- any remaining uncertainty.

Keep the work local. Do not push or configure a remote.

---
