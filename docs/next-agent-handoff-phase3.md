# Handoff: Phase 3 and beyond

> Historical snapshot — 2026-07-19

Status: Phase 1 (split hero) and Phase 2 (project machines) delivered and
gate-certified on 2026-07-13. This document is the complete brief for the next
orchestrating agent. Copy it verbatim as the opening prompt.

## STATUS ADDENDUM — 2026-07-13 (evening): Phase 3.1–3.5 DELIVERED

Scope items 1–5 below are done and gate-certified (check / unit 31/31 / build
green; FULL e2e 53/53 on the default config; nine visual surfaces + mobile
evidence PASS; no white-on-white anywhere). Working record with verdicts and
evidence paths: `.nuke/2026-07-13-phase3-nuke-think.md`; gate record:
`.nuke/phase3/handoff-gate.md`; perf numbers: `.nuke/phase3/perf-report.md`;
evidence set: `.nuke/phase3/*.png`. Highlights: three authored case
instruments on real content (Diffgazer interactive findings registry — five
true findings against this repo, perf one already fixed at main.ts:548;
tiny-spec execution-trace system map; nuke-skills nine-skill registry +
registry footer with next-case cycling); about rebuilt as the "record / b4r7x"
diff-record (de-cloned, facts clear of the organism); contact falling-glyph
basin resolving into Patch Current (grey-heading root cause fixed in
journey-copy-motion.ts); work index at the menu standard (difference ink bar +
decode readout); mobile authored pass at real-Chrome 500x844 (work-directory
difference-blend stacking fix; diffraction machine lowered on mobile in
visual-state-layout.ts); perf: 120 FPS journey / 82 FPS menu at 4x CPU
throttle, per-frame allocations cut 21–36%, disposal audit clean. One test
contract moved with a dated comment and measurements (glyph-contour-visual
prism sample re-anchored to the material-instrument band; threshold intact).

REMAINING (user-gated, in order): 3.6 content/copy pass WITH the user, then
docs refresh (update portfolio-creative-direction.md, retire stale handoffs);
3.7 commit slicing on explicit order only. Open user decisions additionally:
real tiny-spec/nuke-skills media (instruments stand in honestly); the
"fig. 00 / deer-particles.glb / 3000 glyphs" INDEX-menu line keep/remove;
menu glyph-field robustness on very weak hardware (needs a visual change).
Maintainer note: case-studies.spec.ts:30/:249 are timing-sensitive under heavy
CPU contention — consider longer polls if they recur in CI.

## STATUS ADDENDUM — 2026-07-14: HERO "PRINT RUN" REDESIGN

The hero was rebuilt as an editorial-reference-style density column plus a
staged "print run" intro. Design source of truth:
`.nuke/prototypes/2026-07-14-hero-collision/INTEGRATION-SPEC.md` (shipped frame)
and `WOW-NOTES.md` (the press-run elevation pass) in the same folder.

What changed vs the 2026-07-13 split hero:

- SEAM moved from 50vw to 38vw. `--hero-seam: 38vw` (styles.css) now feeds the
  paper column width, the panel exit math, and the render-loop splitX in one
  place. Full-bleed exit factor is `1 + heroExit * 1.6316` (100/38 − 1 = 1.6316),
  so the 38vw panel scales to exactly 100vw at print 1 / exit 1.
- HERO COPY is a reference-style editorial column on the paper side (`[data-hero-copy]`):
  eyebrow, a display THESIS h1 (`Software, open source and independent work.` —
  the old `b4r7x` h1 is retired; b4r7x now lives in the header mark and the
  `index b4r7x..2026` instrument line), three CMY registration ghosts, factual
  lede, mono qualifier, and a bottom instrument row with a live `status: active`
  cursor. Copy never crosses the seam and stays dark ink on paper (the
  white+difference contract still applies to every OTHER journey copy).
- PRINT-RUN INTRO replaces the single intro tween. `Experience.runIntro`
  (main.ts) drives a reused channels object {storm, assemble, pulse, print,
  reveal, impact} through a GSAP timeline (~5.4s). `data-intro-state` on <html>
  steps armed → storm → printing → settled; render() is the single writer of
  `--hero-print` / `--hero-reveal` / `--hero-pulse` / `--hero-register`. The page
  is SCROLL-LOCKED for the run (`lockIntroScroll` sets html overflow:hidden); an
  impatient wheel/touchstart fast-forwards at timeScale(4) (`handleIntroSkip`,
  latched), and a programmatic scroll (anchor click) mid-run is caught in
  `handleScroll` and settles immediately. `settleIntro` is the single unlock
  point; EVERY abort converges there (reduced motion, deep-linked case, already
  scrolled, bootstrap watchdog late-arrival, context loss, dispose,
  freezeMotion). bootstrap.ts arms the state synchronously and keeps its ~3.5s
  watchdog; reduced motion arms straight to settled.
- DEER LAYOUT constants (layoutGlyphDeer) are now desktop scale **5.45** /
  x **1.15 * aspect** / y **−0.12** — a cropped bust filling the black panel.
  These SUPERSEDE the old protected 3.85 / 1.54·aspect / 0.05 right-panel
  framing (see item 7 below). Mobile 2.7 / 0 / −1.12 is unchanged.
- MOBILE breakpoint aligned: `this.mobile = width < 832` (was 700) to match the
  CSS 52rem stacking breakpoint. Mobile keeps the stacked hero, no storm/pulse/
  panel print; entrance is CSS-staged on `data-intro-state`.
- HEADER divider: the INDEX/GLYPHS "/" separator is centered on 50vw (viewport
  center), NOT the 38vw seam — a deliberate user call so it sits on the black
  stage and difference-resolves white (styles.css:211 comment).

Deer shader work (aAnatomy/anatomyOrder, aPrintX, storm/pulse/edgeRadius
uniforms, vLock ridge) is done; `testing/unit/glyph-block-deer.test.ts` still
reflects `anatomyOrder` (crown-first assembly, seed softening, clamping). New
coverage: `testing/e2e/hero-intro.spec.ts` pins the settled frame, scroll
lock/restore, wheel fast-forward, programmatic-scroll settle, reduced motion,
and the deep-link abort. `regressions.spec.ts` moved its hero-heading assertion
to the thesis h1 (dated comment at :157).

## STATUS ADDENDUM — 2026-07-15: CASE FILE + FOUR-MACHINE JOURNEY (pointer)

User-approved direction now recorded as design law in
`docs/portfolio-creative-direction.md` (2026-07-15 addendum + in-place superseded
notes on §5/§6). In brief: case pages shipped as the dense "CASE FILE" (Phase A,
evidence `.nuke/awwwards-pass/phase-a/VERDICT.md`); landing→case is an object event
(name FLIP + machine travel + radial glyph-cell drain, curtain retired —
`.nuke/prototypes/2026-07-15-case-continuity/`); one media develop treatment
(ASCII→dither→pixels, `.nuke/prototypes/2026-07-15-media-develop/`); next-case =
machine-erodes-into-machine over-scroll handoff
(`.nuke/prototypes/2026-07-15-machine-handoff/`); agent-skills added as the 03/04
pair partner via a constellation machine that condenses into the trefoil
(`.nuke/prototypes/2026-07-15-constellation/INTEGRATION-SPEC.md`). Repo note for the
user: local agent-skills has 33 skills, GitHub shows 23 (10 unpushed) — don't claim
33 publicly until pushed.

Production sequencing (decided 2026-07-15): integration passes go SERIAL, each with
its own gate — do NOT fold scopes together. Order: (i) integrator-C's
transition + fig.01 + machine-dim batch (task #5) lands and is verified; (ii)
media-develop integration (small, contained); (iii) the agent-skills constellation
(Phase D part 2 — data.ts + sampleConstellation + routing + the STRETCH scroll-remap
+ journey/case page); (iv) the machine-handoff interaction LAST, because the
next-case chain must know all four projects (diffgazer → tiny-spec → agent-skills →
nuke-skills) before the handoff morph wires in. Phase D drop-in drafts (tested,
tsc-clean) wait in `.nuke/prototypes/2026-07-15-constellation/integration-draft/`.

---

You are taking over `/Users/voitz/Projects/portfolio-web`, branch
`feat/glyph-block-hero`. The working tree is a large body of UNCOMMITTED
multi-agent work on top of commit `ed2922c` — do not run any git write command
until the user explicitly orders a commit (he may ask you to slice it into
logical commits; propose a split first). `main` is untouched. There is no
remote; never push.

Run locally: `pnpm install && pnpm dev --port 5199`. The user watches
`http://localhost:5199/` live while you work — expect him to catch HMR mid-edit
states; when he reports something "broken" that you believe is fine, FIRST have
him hard-reload (Cmd+Shift+R) and verify yourself on a fresh isolated page
before rewriting anything.

## Read first

- `docs/portfolio-creative-direction.md` — canonical design law (updated today:
  location is Łódź, not Warsaw).
- `.nuke/gate-phase1/HANDOFF-final-gate-2.md` — the closing gate's working notes.
- `.nuke/2026-07-13-fable-nuke-think.md` — the reasoning record behind today's
  direction decisions.
- Source map: `src/experience/main.ts` (Experience orchestrator),
  `glyph-block-deer.ts` (ASCII deer + morph), `thread-organism.ts` +
  `glyph-machines.ts` (organism + three project machines),
  `hero-ambient-field.ts` (type-case dust), `pixel-trail-pass.ts` (pointer
  prism — READ THE CONTRACT BELOW), `glyph-contour-pass.ts`, `site-chrome.ts`
  (header, INDEX menu), `menu-field.ts`, `ending-state.ts` (footer ending),
  `case-controller.ts` / `case-routing.ts` (project details), `index.html`,
  `styles.css`.

## What the site is now (delivered, user-approved)

- HERO: hard 50/50 paper/black split (editorial-reference-inspired but
  de-cloned). Left: dark editorial copy — eyebrow registry line
  "B4R7X / BARTEK WOJTCZAK / PERSONAL SITE / 2026" (the h1 `b4r7x` is folded
  into it and is semantically load-bearing), Geist Sans 340 statement, bottom
  diff-registry spec row (`index b4r7x..2026`, `+ 10dz, pl`, struck-through
  `- closed source`). Right: 3000-glyph ASCII deer, centroid-centered at 75vw,
  with a sparse WebGL "type-case dust" field across BOTH halves (the paper
  panel difference-inverts canvas content beneath it, so dust reads as dark
  ink on paper; after statePosition 0.44 the shaders' uSplitX ink takes over).
  The split boundary is a glyph-dithered seam; the panel physically INVERTS
  what crosses it. Header is difference-blended; the "/" of INDEX / GLYPHS
  sits exactly on 50vw and is half-cut by design.
- SCROLL EXIT / METAMORPHOSIS: the paper boundary travels right, inverting the
  deer as it crosses; the deer erodes legs-first and its characters stream
  onto the thread organism's REAL strand centerlines (texture handoff), the
  organism densifies exactly as characters land, ~8% survivor glyphs ride the
  ribbon into about before fading (statePosition 1.02-1.32).
- MACHINES (per project, in the organism): Diffgazer = concentric glyph
  aperture spelling its five lens names (paper theme); tiny-spec = three
  labeled lanes with framed tokens and a retry return rail (dark);
  nuke-skills = filled glyph trefoil + dotted atomic orbit (paper). Atlas
  flipY bug was fixed today — glyphs now render their true characters.
- INDEX MENU: clip-path curtain unfurls from the toggle corner, a scan
  hairline rides the curtain's leading edge (14px inside, same
  duration/easing — never desync it again), full-density glyph wash drains to
  edge currents, rows ASCII-decode in, one white highlight bar slides between
  rows, left spec column (diff-registry voice, live section + hover preview),
  animated close 320/340ms funneling ALL close paths. Keyboard/focus/reduced
  contracts verified.
- POINTER PRISM: the Codrops grid displacement. THE DARK PATH IS SACRED — see
  contracts.

## Non-negotiable contracts

1. PRISM (hardest lesson of the day): `pixel-trail-pass.ts` dark-theme path is
   byte-identical to commit `ed2922c` — raw unbounded warp
   (`vUv - combinedDisplacement * uDisplacementScale * 1.65`), prismCenter cap
   0.9, NEAREST grid sampling on dark (that blockiness IS the user's
   "rozszczepienie pixelowe"). The only allowed diff vs HEAD is the
   LIGHT_PROFILE paper-visibility boost. Never clamp, snap, smooth, or
   "conserve mass" in that shader. If a test contract conflicts with this
   look, the CONTRACT moves (with a dated comment), not the shader — today's
   precedents: trail-isolation transient drift bounds alpha/coverage <0.2,
   luminance <0.25; settled/decay assertions stay strict.
2. No chroma on mobile / coarse pointer / reduced motion (direct trail mode;
   deer/machines gate via uPrism). Reduced motion: instant states everywhere.
3. Semantic DOM copy is final and readable; hero copy is dark-on-paper static
   (the e2e contract pins `[data-hero-copy] h1` at rgb(35,35,35)); other
   journey copy keeps white + difference.
4. Paper theme = dark foreground for every element. White-on-white is a
   release blocker.
5. Scroll choreography is scrub-safe: every visual is a pure function of
   uniforms/scroll (no simulation state, no Date.now in scene code).
6. No per-frame allocations in render paths; dispose everything; warmup paths
   intact; freeze-motion diagnostics must yield bit-identical frames (all
   time-driven shader inputs run off the gated motionTime clock in main.ts —
   mirror that pattern for anything new).
7. Protected values (do not casually retune): layoutGlyphDeer desktop
   scale 3.85 / x 1.54*aspect / y 0.05 — SUPERSEDED 2026-07-14 by the cropped-bust
   framing scale 5.45 / x 1.15*aspect / y -0.12 (see the 2026-07-14 addendum
   above); mobile 2.7 / 0 / -1.12 unchanged; scroll-teleport clamp guard
   `scrollImpulse < window.innerHeight * 0.5` in render(); bootstrap font imports
   = archivo + geist + fragment-mono only.

## Verified state (gate matrix, 2026-07-13 end of day)

`pnpm check` / `pnpm test:unit` (31/31) / `pnpm build` green; ALL six e2e
suites green (glyph-contour, glyph-contour-visual, trail-isolation,
regressions, case-studies, ending). Evidence set:
`.nuke/gate-phase1/final/` (hero, exit films, morph films, machines, menu
films, case deeplink, real-Chrome mobile, prism mid-sweep). Open user
decisions carried over: (a) the `fig. 00 / deer-particles.glb / 3000 glyphs`
line in the INDEX menu spec column — keep or remove; (b) commit slicing.

## Phase 3 scope (in order; gate each phase with the user before the next)

1. CASE-STUDY DEPTH: the project detail views are the weakest surface left.
   Per the direction doc §6: meaningful facts, decisions, limits, process,
   real media (Diffgazer has a demo GIF path in data.ts; tiny-spec and
   nuke-skills media are still missing — ASK THE USER what media exists),
   interactive findings for Diffgazer rather than a paragraph overlay. Case
   open/close, routing, focus restore and lazy media are existing contracts —
   extend, don't rebuild. The case view should speak the new language
   (diff-registry tables, glyph material) without becoming a demo reel.
2. ABOUT + CONTACT IN THE NEW LANGUAGE: hero and machines moved to the split /
   registry idiom; about and the contact/footer still carry the older look.
   Align them (quiet editorial, registry details, Patch Current stays the
   footer signature). Do not repeat the reference-clone mistake — de-clone review
   against `ref-editorial-reference-hero.png` is part of the gate.
3. WORK INDEX SECTION: the in-page "Current work" directory — bring it up to
   the menu's standard (typography, hover, one strong move). It must keep
   contrast on both themes.
4. MOBILE AUTHORED PASS: the mobile hero band is correct; walk the FULL
   journey at real-Chrome 390/500 (headless mobile emulation lies about the
   fixed WebGL canvas — proven today) and author each section's mobile
   composition. No desktop-only effects may leak (contracts above).
5. PERFORMANCE: profile the full journey on a mid-tier profile — 55+ FPS
   through hero exit, morph, machines, menu open; verify no allocation creep
   (the machines + morph + ambient all landed today; their combined cost has
   only been spot-checked at 120fps on a strong GPU). Fix hot paths, don't
   degrade approved visuals.
6. CONTENT/COPY PASS with the user, then DOCS REFRESH: update
   `portfolio-creative-direction.md` to describe the shipped system, retire
   stale handoffs (`next-agent-recovery-prompt.md`, `next-agent-handoff-2026-07-13.md`
   are superseded), keep this file as the live handoff.
7. COMMIT: propose a logical commit split to the user; execute only on his
   explicit order. Local only.

## Working rules (user-mandated, non-optional)

- Split implementation across FRESH Fable subagents with clean context, one
  per coherent work batch, with DISJOINT file ownership declared in each
  brief; put shared-file protected regions in the briefs explicitly.
- Every subagent brief includes the CONTEXT BUDGET RULE: near ~200k tokens →
  stop, write a complete handoff to `.nuke/` and report a pointer.
- Subagents must invoke the `frontend-design` skill before creative work and
  judge their own screenshots (READ every capture; no blind claims).
- Browser verification: isolated contexts only (chrome-devtools MCP
  `isolatedContext` pages or private Playwright drivers — reusable ones exist
  in `.nuke/gate-phase1/*.mjs`). The shared selected-tab races between
  concurrent agents are real. Mobile evidence: real Chrome only.
- Playwright: never share the default port 4173/dist between concurrent
  agents — use isolated configs (pattern: scratchpad
  `playwright.identity.config.ts` port 4183, `playwright.ambient.config.ts`
  port 4187).
- Every phase ends with a fresh-context gate agent: full command matrix + all
  six e2e suites + visual evidence set + a state-of-the-branch paragraph.
  Test contracts move only with measurements and dated comments, preserving
  their protective intent.
- The user is blunt and reacts to the LIVE site. Wow-quality bar: transitions
  and interactions on par with the case-open curtain; anything that "just
  appears" will be rejected. When he rejects something twice, stop iterating
  remotely and take it over directly with root-cause diagnosis (git diff
  against HEAD saved the prism today).

## Known landmines

- Vite HMR shows half-edited shader states on the user's live tab → false
  "it's broken" alarms; also a dead HMR websocket keeps stale frames. Hard
  reload first, then diagnose with telemetry
  (`?diagnostics=glyph-contour` exposes `window.__portfolioDiagnostics`).
- Chrome-devtools MCP pages may silently clamp width to ~500 → mobile direct
  mode → prism telemetry reads disabled. Always verify `innerWidth` ≥ 700
  before judging interactive-mode behavior.
- The loader had a pointer-swallowing race (fixed via `pointer-events: none`) —
  don't reintroduce full-viewport hit-testable overlays.
- `deer-particles.glb` normalization, morph target texture and machine state
  routing are interlocked — read `strandCenters()` and the w-channel packing
  before touching the organism.
