# b4r7x portfolio — creative direction and product brief

Status: canonical intent document  
Owner: Bartosz “Bartek” Wojtczak / `b4r7x`  
Last updated: 2026-07-15

This document records what the portfolio is supposed to become. It takes
priority over optimistic claims in `README.md` and `docs/phase-5-checkpoint.md`.
The current implementation is an unfinished experiment, not an approved final
design.

## STATUS ADDENDUM — 2026-07-15: CASE FILE + FOUR-MACHINE JOURNEY

User-approved direction, recorded so future agents do not drift. Facts + evidence
pointers; supersedes the specific points flagged in-place below.

1. **The project case pages are the dense, readable "CASE FILE".** The detail
   views were rebuilt from copy floating in black voids into an editorial case
   file: diff-hunk section dividers (`@@ NN / MM label @@` + hairline, numbered
   across the sections actually present), a bracketed instrument `<dl>` (`[Lenses]`
   … in a fixed label column, tabular-nums), a media instrument frame
   (full-contrast demo, box-drawing corner marks, a mono caption bar, restyled
   toggle), a reserved `fig. 01` machine slot in the hero, and raised readability
   floors (inactive registry rows / step titles ≥ ~66% white; NO difference-blend
   on case body copy). Shipped Phase A.
   Evidence: `.nuke/awwwards-pass/phase-a/VERDICT.md`.

   > Addendum 2026-07-16, user-approved (W1b, delimiter unification): the case
   > sanctions THREE delimiter systems only. Hunk dividers use the OPEN grammar
   > `@@ NN / MM label` — the hairline is the closing delimiter, no trailing
   > `@@` (the footer rail's `@@ end of file` follows the same voice). Corner
   > marks are hairline L-marks drawn INSET overlapping the border (the hero
   > `.registration` pattern) and appear ONLY on true instrument frames (the
   > fig.01 dock and the media frame) — removed from the registry/step bay
   > panels. Every case hairline sits on one ladder: `--case-hair` (16%) /
   > `--case-rule` (24%) / a 58% bright edge; the CURRENT LIMITS dashed rules
   > became one solid `--case-rule` (provisionality lives in the copy). Mobile
   > chip strips carry ONE track hairline plus the 2px active segment (white
   > since the N2 accent removal);
   > the footer's source/next/meter rules share `--case-seam`, and on the
   > stacked footer the VIEW SOURCE underline hugs its label + arrow.

   > Addendum 2026-07-16 night, user-directed (N3/N4): the VIEW SOURCE
   > underline hugs its label + arrow at EVERY width — the NEXT CASE link
   > grammar, no `--case-seam` min-width. The case footer speaks three seam
   > voices only: the rail rule, the next-case rule and the handoff meter
   > (the latter two on one left edge and one span; full-width on the stacked
   > footer). The findings bay tabpanel scrolls internally only on fine
   > pointers (thin visible rail under the sticky height budget); on coarse
   > pointers the card sizes to its content and the page owns scrolling.

   > Addendum 2026-07-16, user-approved (W5b, window chrome): true instrument
   > frames speak a WINDOW grammar — a mono file-path title bar on top and a
   > live status line beneath, on the same hairline ladder with the inset
   > corner marks. The case media frame's title is the real asset path
   > (`~/media/diffgazer-demo.webm`; the tiny-spec live map signs
   > `~/tiny-spec/system.map / live`) and its existing caption bar IS the
   > status line (source / ●REC / duration) — no duplicated chrome. The demo
   > stays watchable at rest; nothing overlays the media.

2. **Landing → case is an OBJECT event, not a curtain.** Opening a project reads
   as authored continuity: the project name FLIPs from the index row to the case
   headline, the machine travels from its preview position to the case anchor, and
   a radial glyph-cell theme drain spreads from the clicked row (paper → black).
   The full-screen glyph curtain is retired. Deep-link / reduced-motion fall back
   to the immediate resolved state.
   Spec: `.nuke/prototypes/2026-07-15-case-continuity/INTEGRATION-SPEC.md`
   (production integration in progress).

3. **Media has ONE develop treatment.** Demo media develops ASCII → dither →
   pixels once on first reveal (~900ms), CMY only at the resolve snap; a
   desktop-only prism lens on hover; reduced motion = instant real pixels; the demo
   must stay watchable at rest (no permanent ASCII overlay).
   Spec: `.nuke/prototypes/2026-07-15-media-develop/`.

4. **Next-case handoff = the machine erodes into the next machine.** Under the
   deer → wolf patch grammar, an over-scroll past a case arms → commits → springs
   back and flows the current machine into the next project's machine; reduced
   motion falls back to a plain link.
   Spec: `.nuke/prototypes/2026-07-15-machine-handoff/` (interaction layer in
   progress).

5. **agent-skills joins as the 03/04 pair partner.** A new CONSTELLATION machine —
   31 real skills in 6 clusters, `react-senior-guide` as the router hub over its 7
   satellites, the 3 audit-pipeline skills (convergence-loop at the core) leading
   the flow — condenses into the nuke-skills trefoil on scroll. Journey order
   becomes **03 agent-skills → 04 nuke-skills** ("toolbox → doctrine"). Draft data
   entry + the open scroll-mapping constants (a 4th project shifts the work-scroll
   budget) are in `.nuke/prototypes/2026-07-15-constellation/INTEGRATION-SPEC.md`.
   Repo discrepancy resolved 2026-07-15: GitHub main = local = `69dbc27`, 31 skills
   (nuke-audit/nuke-fix were never committed there — they live in nuke-skills).

The organism now carries FOUR project machines: diffraction (diffgazer) / relay
(tiny-spec) / constellation (agent-skills) / reactor (nuke-skills).

Scroll budget for the 4th project (decided 2026-07-15): **STRETCH, do not
compress** — each section must earn its duration (see "Scroll and motion
contract"). The ~124svh-per-project unit stays; the work section grows by roughly
one project's worth of scroll and the total page lengthens (expected for a scroll
journey). The production pass must flag whether the intro/contact anchors or the
ending-trigger math need matching constant shifts, and gate mobile pacing
separately — a slightly tighter mobile unit is allowed, judged on 390/500 device
evidence.

## One-sentence concept

A monochrome, scroll-directed personal site in which one continuous WebGL
organism moves through polygonal, solid, wire, point, and ASCII/glyph states,
while sharp editorial copy stays above it and a restrained CMYK prism appears
where text and geometry optically meet.

The immediate reaction should be “this developer understands both engineering
and visual systems,” not “this developer found a Three.js tutorial.”

## Purpose and audience

The site is a personal calling card for:

- employers and collaborators;
- open-source developers who may want to inspect or contribute to the work;
- people who want a quick, factual picture of Bartek and then a deeper,
  memorable interactive experience.

The visual impact gets attention. Straight facts earn trust. The site must not
claim awards, seniority, impact, or expertise that cannot be supported.

## Identity and voice

### Identity

- Primary handle: `b4r7x`.
- Human names: Bartek and Bartosz Wojtczak.
- The handle may morph typographically into “Bartek” or “Bartosz,” but this is
  an optional interaction, not a mandatory billboard.
- Location: Łódź, Poland.
- Role: Software Engineer, frontend first.
- Core work: interfaces, React/TypeScript systems, Node.js/backend systems,
  internal engines, and open-source tools.
- Do not anchor the whole identity to the video-streaming industry or the
  current employer. Work context may appear as a fact later, but it is not the
  visual concept.

### Voice

- Technical, direct, slightly sarcastic, capable of a bad joke.
- Self-aware rather than self-important.
- Short factual copy instead of marketing claims.
- No AI voice, vague superlatives, “passionate developer” filler, fake metrics,
  or billboard slogans.
- Humor can appear in details such as “Tools, experiments, bad jokes,” but it
  must not turn the portfolio into a gimmick.

### Personal details available for later content

- Frontend-first software engineer.
- React, TypeScript, Node.js, and related systems are the strongest public
  stack signals; Supabase can appear where relevant but does not need equal
  billing.
- Builds open-source tools and side projects after hours.
- Previously made beats / music. This can become a small personal detail or an
  optional future soundtrack, but there must be no autoplay audio.
- Older factual source: `../portfolio-old`.
- Older visual asset source: `../portfolio-old/public/3d/deer_particles_full.glb`
  and `deer_particles.glb`.

## Visual DNA

### Palette

- Almost entirely black, paper-white, and neutral gray.
- True dark scenes and warm paper scenes may alternate.
- CMYK is an optical accent used only during diffraction/prism effects.
- CMYK must never become a general UI palette.
- On a paper background, every surface, wire, point, glyph, and deer fragment
  must switch to a dark foreground. White-on-white is a release blocker.

> **ADDENDUM — 2026-07-16 night, user-directed (N2): amber rejected, diff
> semantics only.** The amber live-signal accent (`--accent: #ff9100`,
> approved earlier the same day) was rejected by the user that night and is
> removed. If color appears at all it is the git-diff pair — `--diff-add`
> (green) and `--diff-del` (red) — applied ONLY where the content semantically
> IS a diff line: the `+++` / `---` lines of the case handoff trailer and the
> footer deer→wolf diff (green/red, igniting only while the change is live).
> **Tightened 2026-07-17, user-directed: no live-signal dots or cursors —
> the hero readout's blinking status cursor is back to mono (glyph kept,
> color dropped). Green/red are reserved for diff lines and nothing else.**
> Every scroll rail (vertical and horizontal strip variants) is pure white
> under `mix-blend-mode: difference` — no color on rails; the chip strips'
> active segment seam is back to white. The CMY optical rule above is
> unchanged. Diff colors must never become a general UI palette — no headings,
> links, borders, or hover washes.

### Typography

- Large neutral sans-serif for the main voice.
- Monospace for metadata, indices, controls, statuses, and technical traces.
- Copy remains semantic in the DOM for accessibility and indexing.
- Where WebGL text mirrors DOM copy, it must match the DOM precisely and stay
  sharp.
- Text must read as editorial content, not advertising copy.

### Composition

- Uneven editorial pacing: quiet space, dense computational fields, then quiet
  space again.
- Strong changes in scale, density, and camera distance.
- Avoid a repeated “text left / object right” template in every section.
- Avoid separator lines that visibly cross or slice through the 3D scene.
- Use whitespace, theme, motion, density, and object state to mark transitions.
- Empty space is deliberate; a rectangular hole carved behind text is not.

### ASCII and glyphs

- ASCII is part of the material language, not a decorative terminal overlay.
- Geometry may become glyph particles or use characters to describe surface,
  density, or state.
- ASCII-to-photograph reveals are optional. The important lesson from reference
  sites is composition and interaction quality, not that every image must be
  ASCII.

## Core 3D idea

There is one continuous visual organism across the main scroll journey. It
should not feel like unrelated decorative objects loaded for each section.

It may transform through:

- lightly filled polygon facets;
- solid surface;
- wireframe;
- points;
- ASCII/glyph particles;
- denser or more skeletal readings;
- project-specific computational forms;
- controlled fragmentation and reassembly.

Transitions should include more than changing material in place. Camera
approach, retreat, rotation, form change, fragmentation, recombination, scale,
and spatial movement should all participate. The experience must remain
legible and intentional rather than continuously noisy.

## Scroll and motion contract

- The page scrolls normally downward. It is not a horizontal path, guided rail,
  or game-like “journey.”
- Scroll drives the scene, camera, material, copy transitions, and section
  changes.
- Each section must earn its scroll duration through meaningful visual change.
- Initial loading/intro animation establishes the deer and the visual system.
- Copy transitions must be staged:
  1. outgoing copy becomes fully invisible;
  2. the palette/background crosses through a brief copy-free beat;
  3. incoming copy appears in the correct foreground color.
- Old copy must never linger through a theme change.
- GSAP is appropriate for scroll choreography, route transitions, staged copy,
  and reversible project navigation. Three.js owns the scene and materials.

> Addendum 2026-08-18 (reveal grammar — ink-only reveals). Everything that
> ENTERS arrives by ink, never by travel: paragraphs and headings fade in
> place; mono/chrome text (readouts, labels, ordinals, the contact glyph
> title) resolves through the house decode (`shared/text-motion.ts`); rules
> and plates fade whole. No slide-in text, no rising blocks, no drawn or
> travelling lines, no entrance wipes — the earlier per-line rises, the
> section rail's drawing-down line and the index plate's scaleX wipe are all
> deleted, their delays and windows kept as the timing of the fade. The hover
> grammar (index bar slide, plate glide between rows) may still move: it is a
> response, not an arrival. Exits are not entrances: the desktop copy exit
> nudge (`scene/journey/controller.ts` motion.offsetY) stays. Code comments
> dated 2026-08-18 "ink-only reveals" refer to this rule.

## Text and geometry: non-negotiable compositing contract

This is the most important unresolved visual rule.

- Text is visually on top of the 3D scene.
- The object remains intact behind the text.
- The object must not be pushed away, indented, hollowed, wrapped around a
  rectangular text box, or cut out to create a void.
- No black panel, paper panel, blur panel, or opaque billboard behind copy.
- Final copy is the sharp semantic DOM layer. While WebGL is ready, selected
  copy is white and its parent copy groups use `mix-blend-mode: difference`, so
  the browser inverts it against both paper and geometry without a backing
  panel.
- Geometry immediately beneath or within a few pixels of the actual glyph
  contours may receive a subtle CMYK/refraction split. This creates optical
  separation without removing the object.
- The effect must follow real glyph alpha/SDF, not the bounding rectangle of an
  entire copy block.
- Body copy, metadata, project facts, and profile facts need the same protection
  when geometry passes behind them.
- A baseline contour treatment may remain very quiet at rest; scroll can raise
  its energy briefly. It must not become a permanent colored glow around every
  sentence.

Required compositing split:

```text
semantic DOM copy -> browser difference compositing, final visible layer
Troika copy scene -> exact transparent glyph-alpha render target only
3D geometry -> grid / glyph-contour CMYK post-process -> screen
```

The glyph mask affects pixels only near letters. Outside a small dilation of
the glyph mask, its pixel difference must be zero. Troika is never rendered as
final visible copy. In direct modes its per-frame synchronization and mask work
are bypassed; if WebGL fails, the readiness attribute is removed and semantic
copy inherits the page foreground normally.

## Hero deer contract

The deer comes from the old portfolio and acts as an opening identity object,
not a permanent mascot or a claim that the whole site is “about a deer.”

Approved direction:

- polygonal fragments;
- light facet fill always present;
- wire and points layered over the facets;
- subtle idle motion;
- fragmentation into the shared organism during scroll;
- theme-aware light-on-black and dark-on-paper color;
- visible, restrained CMYK/grid diffraction during real pointer movement on
  desktop.

Strict hover rule:

- the facet fill must look equally light before and during hover;
- hover may add visible chromatic separation and spatial distortion;
- hover must not strengthen opacity, luminance, silhouette coverage, scale, or
  base material brightness;
- “same fill but no visible diffraction” is also a failure.

## Pointer and scroll prism

The interaction reference is the Codrops Grid Distortion Effect, adapted rather
than copied visually one-to-one.

- Desktop / fine pointer only.
- A moving pointer creates a glass/grid disturbance with restrained CMYK
  channel separation.
- The effect should feel like light splitting through a prism or fractured
  glass, not colored square sprites drawn over the canvas.
- Dark scenes may tolerate slightly more energy.
- Paper scenes require smaller/finer cells and lower displacement, but enough
  chroma to remain legible: the current pointer profile retains `0.82` of dark
  chroma, while the glyph contour retains `0.88` and uses darker subtractive
  CMY inks.
- It must decay cleanly after input stops.
- Scroll can create a brief related impulse near active copy.
- Mobile, coarse pointer, reduced-motion, and open case-study states bypass the
  effect completely.
- The effect may not blur or recolor the copy itself.

## Site structure

### 1. Intro / hero

- `b4r7x` / Bartek identity.
- Minimal factual line, not a sales slogan.
- Fragmented, lightly filled deer.
- Strong initial reveal and a clear invitation to scroll.

> Superseded 2026-07-14 by the "print run" hero: a 38vw editorial paper column
> (eyebrow, a display thesis h1, factual lede, instrument row — b4r7x now lives
> in the header + instrument line) beside the cropped-bust deer, with a staged
> scroll-locked intro. Shipped design of record:
> `.nuke/prototypes/2026-07-14-hero-collision/INTEGRATION-SPEC.md` and the
> 2026-07-14 addendum in `docs/next-agent-handoff-phase3.md`.

> Addendum 2026-07-17, user-directed (mobile one-ground; "tak jest okropnie
> podzielone"): on ≤52rem the stacked paper/black hero split is retired. The
> whole first viewport is ONE black ground — the deer's native light-glyph
> material below, the hero copy above as white source ink under
> `mix-blend-mode: difference` (the journey grammar; the desktop hero's
> literal ink-on-paper column is unchanged). The black→paper change is the
> existing scroll-driven inversion, and the staged copy contract does the
> work the static split used to fake: the hero copy releases at
> statePosition 0.44 (+150ms settle), the page flips across ~0.485–0.515,
> and the about copy engages at 0.62 — a real copy-free beat, no
> same-tone collision at any frame. The 2026-07-17 mobile seam brief
> (`.nuke/hero-seam-brief.md`, uSplitY crown-across-seam + `--hero-seam-y`
> under-canvas strip) is superseded unimplemented — no seam machinery ships;
> `uSplitX` stays desktop-only. The rejected alternative (ALL-PAPER hero,
> deer as dark ink) is on file for one-word reversal:
> `.nuke/shots-hero-ground/alt-paper-390x844.png`.

> Addendum 2026-07-17 evening, user-directed (mobile intro order + pinned
> exit). Two amendments to the ≤52rem hero. (1) The intro speaks the DESKTOP
> order now: glyph storm → deer assembly → THEN the copy prints. The hero
> copy is gated on the intro reveal channel on BOTH profiles (main.ts
> updateCopy), the staged-entrance CSS keeps the children hidden through
> `storm` (not just `armed`), and the storm swirl runs on mobile
> (`stormOn` gates only on reduced motion; perf-validated at 4x CPU
> throttle — worst recurring frame 13.8ms, vertex-only work). Mobile has no
> printed sheet, so print/reveal fire at 4.75/4.95s instead of 5.06/5.65.
> (2) The hero copy is a PINNED BEAT: the section is 150svh, the copy is
> sticky at top:0 with its measured window open from scroll 0 (lowInset 0),
> and it releases IN PLACE (24px exit nudge only) well before the paper
> flip — the last mobile journey node that rode out mid-scroll now reveals
> and releases like every other beat. The hero deer band measure reads the
> copy's offsetHeight (scroll-independent under sticky). Gated by
> hero-intro.spec.ts "the glyphs assemble before the copy prints" and
> mobile-machine.spec.ts "the hero copy pins and releases in place before
> the paper flip".

### 2. About

- Bartosz Wojtczak / Software Engineer.
- Frontend first, interfaces, Node.js systems, open source.
- Compact facts: Łódź; TypeScript/React; Node.js/backend; independent tools,
  experiments, and bad jokes.

> Amended 2026-07-16 night, user-directed (N9): the record grows to seven rows
> with real stack facts — web: TanStack Start / Node.js; backend: Hono /
> Supabase; terminal: Ink text-mode UIs; graphics: Three.js / GSAP / WebGL.
> Same record grammar (+ label + value, mono voice), still a record, not a CV.
- Geometry may cross behind the fact table only if the glyph-contour treatment
  keeps every line readable.

> Amended 2026-07-16 night, user-directed (N9 fix pass): at ≤52rem the
> seven-row record outgrew the clear zone, so the about/x-ray ribbon now rides
> below the record's bottom rule while `.profile-facts` is on screen (measured
> live in thread-organism, like the W2 band poses) instead of crossing behind
> it. Gated by the mobile record-band density test in glyph-contour.spec.ts;
> desktop staging (record left, geometry right) is unchanged.

> Addendum 2026-07-17, user-directed ("niech to przejście z jelenia w ten
> element będzie widoczny cały czas na landingu"; "na mobilce ... żeby się
> pokazało jak reszta"): on ≤52rem the about section is a PINNED BEAT — a
> 300svh unit whose copy composition (`.chapter-copy--profile`, sticky,
> clearing the opaque 4.75rem header) pins for the whole travel. The first
> ~38% of the measured pin travel is a copy-free MORPH STAGE: the
> deer→organism handoff plays out entirely on the held viewport (the arrival
> ink fill runs on both profiles now — the mobile rain used to finish before
> the ribbon inked in, leaving a blank beat), and the N9 record clearance is
> weighted by the copy group's live ink, so the invisible record never pushes
> the morph off its stage. The copy then resolves IN PLACE through the shared
> journey fade (engage window measured from the pin, `ABOUT_MORPH_HOLD` in
> main.ts) and holds ≈1.2 viewport-heights before releasing; the one
> sanctioned pose move is the clamp riding the copy's 150ms print. Desktop
> staging is unchanged (sticky/pin ≤52rem only; the desktop morph was already
> fully in frame). Two continuity repairs underneath: the clamp's ribbon-top
> reference lerps the state tops on the geometry-blend scalar (the old max()
> switched members at statePosition 1 and popped the ribbon ~45px at the
> about heading), and the journey copy latch reports `settling` so render
> keeps a frame scheduled mid-fade (a single-jump scroll used to freeze copy
> at its pre-flip ink). Gated by the pinned-about tests in
> glyph-contour.spec.ts; evidence: `.nuke/shots-about-jump/`.

> Addendum 2026-07-17 second mobile pass, user-directed ("jeleń ... wyladuje
> poza viewport"; "Make the systems legible ... jest ze scrollem"): three
> repairs. (1) The N9 record clearance is FLOORED and CONTAIN-FIT — the clear
> line never drops below `viewport - 80px`, and when the band under the
> record is shallower than the ribbon, the ribbon shrinks toward the fit on
> the same copy-ink weight the push rides (thread-organism.ts), so the
> machine always keeps a visible band instead of being pushed below the fold
> (at 390x844 the record's mobile air was also tightened ~54px to buy the
> band ~133px). (2) The glyph-stream morph now RUNS ON MOBILE — the deer's
> characters visibly stream onto the on-screen ribbon strands (morphOn in
> main.ts; still 0 under reduced motion, and 0 across the ending so the
> tuned mobile rewind-rain reassembly is untouched — the flip is invisible,
> morphFade saturates long before the last segment). (3) The instrument copy
> joined the measured pin windows ON MOBILE ONLY (PINNED_BEAT_COPY_SELECTOR
> + a !mobile gate): its fallback anchor window used to fire ~300px before
> the dock because the about section balloons to 300svh, so the block inked
> mid-ride and released mid-ride; desktop keeps its anchor windows untouched
> as recorded above. Gated by the "pinned about and instrument beats" tests
> in mobile-machine.spec.ts.

> Addendum 2026-07-17 third pass, user-directed. (1) The record grows to
> EIGHT rows and takes the wider stack (web: Next.js / TanStack Start;
> backend: Node.js / Fastify / Hono; services: Supabase / REST / WebSockets)
> — Next.js and Fastify are user-stated; REST/WebSockets come from
> portfolio-old's practiced list (portfolio-old carries NO Next.js/Fastify —
> checked, it is a React 18 + Vite SPA). (2) The mobile deer→organism
> metamorphosis is STRETCHED: the about anchor sits at 0.66 of the 300svh
> section (measureJourney, mobile only), so statePosition 0→1 spans ~2.7
> viewports and every morph window stretches in lockstep; ABOUT_MORPH_HOLD
> 0.38→0.46. (3) The record clearance is translate-ONLY again — the
> contain-fit scale-down (same day, earlier pass) read as shrinking the
> element to a toy and is retired; the full-size ribbon ducks below the
> record, its top strip in the floored band, the rest bleeding off the fold.
> (4) The instrument copy's measured pin window is now BOTH profiles — the
> desktop anchor window mid-rode on the way UP (the "keeps its anchor
> windows untouched" note above is superseded). (5) The scroll cue anchors
> inside the FIRST viewport on ≤52rem (top: 100svh − 3.4rem), present from
> the start instead of below the fold. (6) The work-index orbit takes
> 1.15/−3.32 (was 0.72/−2.72; user-directed 2026-07-17, still too small with
> dead air over it) — a full-width fill (~95% viewport, left edge on the page
> inset, bleeding off the right and bottom) sitting ~37px under row 04's rule.
> The scale is unconditional; the −3.32 offset is now only the no-DOM fallback,
> because a constant world-pose can only fit one viewport height (the directory
> bottom is px-fixed while the camera scales with height, so a fixed offset
> rode the orbit UP over the "04" project link on short viewports and opened
> dead air on tall ones). thread-organism seats the orbit a measured gap under
> the LIVE directory rect for state 3, holding ~31–41px clear of the rule with
> zero overlap across 390×664 / 390×844 / 430×932, blended by the state's
> presence so entering/leaving is a morph, not a pop. (7) "Still here?" holds
> off: the
> contact runway grew (row 1: 100svh + 52rem) and the copy window opens at
> CONTACT_COPY_HOLD = 0.45 of the runway travel, so the reactor is mostly
> eroded before the copy prints. (8) The case title FLIP flight is retired
> in BOTH directions (open: reveal-in-place rise as the drain front passes;
> close: the title sinks out in place and the row name returns mid-retreat)
> — the flying ghost read as the headline falling from the sky, and the
> reverse flight streaked or popped. (9) The horizontal strip scroll-rails
> under the case chip strips are removed ("podwójne linie") — edge fades and
> cut-off chips carry the affordance; ONE hairline per strip again.

> Addendum 2026-07-17 fourth pass, user-directed ("one stage, two pages";
> chosen from three live-simulated candidates, evidence
> `.nuke/plan-mockups/`). The ≤52rem about hold no longer stacks the whole
> copy into one 715px block that pushes the ribbon to a ~129px strip — the
> translate-only clearance framing of the third pass is superseded (the
> translate-only rule itself stands). The copy is TWO ALTERNATING PAGES
> grid-stacked in the one sticky box (experience-gated, reduced-motion and
> no-JS read the plain stacked flow): the statement (eyebrow / h2 / summary)
> holds 0.40–0.68 of the measured pin travel, a copy-free seam follows, and
> the record page takes 0.74→release — each page resolving through the same
> 150ms settle grammar via per-page sub-windows
> (`journey-copy-motion.ts resolveJourneyPageMotion`, registered in
> `main.ts measureJourney` off the computed grid display). The N9 clearance
> now measures the ACTIVE page's bottom (max-of-candidates weighted by
> body × page ink, `thread-organism.ts`), so the full-size ribbon keeps a
> ~400px stage under whichever page is inked for the entire hold — at
> 390x844 the record page's bottom rule sits at ~411px and the ribbon's
> natural pose needs almost no duck at all. `ABOUT_MORPH_HOLD` 0.46→0.40
> (the shorter box grew the travel; same absolute morph runway). Fifth pass
> (user: the record page vanished too fast): section 300svh→330svh and the
> tail lengthens (statement release 0.70→0.68, record engage 0.78→0.74) —
> the record is the denser read and takes the longer hold. Gated by
> the rewritten two-page tests in glyph-contour.spec.ts (per-page band
> density + triple-ink stillness) and mobile-machine.spec.ts (three-probe
> pinned about with a dynamic band floor: organism top hugs the active
> page's bottom within 90px, replacing the old 60px sliver guarantee).

> Addendum 2026-07-17 (WS2-desktop), user-directed (carry the reveal-in-place
> grammar to the desktop journey). DESKTOP about is now a PINNED BEAT too:
> `.chapter-copy--profile` sticks at `top: 18svh` (`align-self: start`) and
> `.chapter--afterimage` grows 96svh→190svh, so the whole desktop about journey
> reveals IN PLACE through the same measured pin window as the instrument beat,
> instead of the copy riding centred through the section. This SUPERSEDES the
> repeated "desktop staging ... is unchanged" / "desktop morph was already fully
> in frame" notes above: the COMPOSITION is unchanged (record left, geometry
> right — the record still stacks under the statement, the ribbon still sweeps
> centre-right), only the reveal grammar. The copy-free MORPH HOLD stays MOBILE
> grammar — `ABOUT_MORPH_HOLD` is gated on the overlay's computed grid display
> (the same CSS truth the two-page sub-windows use), so desktop takes the plain
> pin inset; the deer→organism morph is already fully in frame there and needs
> no long copy-free stretch. The ≤52rem block still overrides
> position/top/min-height, so mobile is untouched (verified: profile stays
> sticky top 0 / grid, afterimage on its own mobile unit — 330svh since the
> fifth-pass rebalance). Gated by the desktop
> locality/strength blast-radius specs (glyph-contour, trail-isolation — all
> green with no re-probe) and the retuned ending contact beat.

> Addendum 2026-07-18, user-directed ("nie lubimy skakania" / SE pass, iPhone
> SE 375x667). HOLD-WEIGHT DOCK GRAMMAR — one unified mechanism replaces the
> ink-weighted per-page clearance. `main.ts` computes a per-beat HOLD WEIGHT
> (`frame.beatHolds` = { about, instrument, work }) from the beat's measured
> pin window: it ramps 0→1 on SCROLL across a ~200px runway ENDING at the
> beat's copy-engage edge and back out past release, so the organism pose
> DOCKS ON SCROLL — before any copy inks — and never steps at ink time.
> `thread-organism.ts` blends each state's clamp toward ONE STATIC line per
> beat, keyed to the HOLD instead of copy ink (the ink no longer moves the
> organism, killing the +11px statement / +7.7px record steps and the 17px
> two-pose gap the SE about beat showed). The about line is the pinned body's
> content bottom — the deeper (taller) of the two grid-stacked pages, read off
> the body so the ±24px per-page reveal transform never drifts it: statement
> and record now dock at ONE pose. The clamp keys its envelope to the loom,
> never the scattered debris state, so the deer→loom morph no longer spikes the
> dock across the ink flip. Desktop keeps weights 0 (composition unchanged);
> reduced-motion / no-JS fall back to a full static clamp AT the about state so
> the stacked ribbon still sits below the stacked copy. Gated by the retuned
> stillness contract (glyph-contour.spec.ts — the copy-free morph beat, where
> the dock ramps and the ribbon morphs, is now exempt; the inked hold and the
> statePosition-1 crossing stay still) and the unchanged three-probe pinned
> about (mobile-machine.spec.ts).

### 3. Working principle / material instrument

Current useful copy direction:

> Make the system legible.

> If I cannot see what a system is doing, I eventually build an interface for
> it. That habit became editors, developer tools and small Node engines.

This section should explain a real pattern in Bartek's work, not act as filler.
The Solid / Wire / Points / Glyphs controls can expose the shared visual system
if every mode is polished and the section earns its duration.

> Addendum 2026-07-16 night, user-directed (N1): the instrument terminal
> (shell W5b, working command line W5c) was built and removed the same day at
> user direction — "niepotrzebne". Module, markup, wiring, styles and
> suggested-command chips are all gone; the section keeps only the material
> switcher and its status line.

> Addendum 2026-07-18 (SE pass, hold-weight grammar — see "### 2. About"). The
> state-2 (x-ray disc) clearance is now MEASURED, keyed to
> `.chapter-copy--instrument`'s own bottom (below the material-switcher buttons
> and status line) + 30, gated by the instrument beat's scroll hold. On SE the
> disc's upper fringe used to collide with the pinned switcher and status line
> (the old clearance only measured the About pages, off-screen in state 2, so
> nothing pushed); it now docks clear below the copy for the whole beat.

### 4. Selected work index

- Compact, factual directory.
- No giant white project names placed over a central light object.
- Every name must keep strong contrast on the current theme.
- The directory is an index into richer project moments, not the project story
  itself.

> Addendum 2026-07-16 night, user-directed (N6): the index is a PINNED BEAT
> like the project moments — `.work-intro__copy` is `position: sticky` inside
> a 150svh travel container (desktop pin at the old header-clearing line,
> mobile at 5.5rem) and joins the same `--beat` scrub (`project-index.ts`
> `wireBeatScrub`; no second mechanism). The strata print in sequence through
> the same clip-only windows: meta → "Current work." → the directory hairline →
> rows 01–04 one by one → the readout signature. Clip only, never opacity
> (Troika `readStaticOpacity` contract); `--beat` defaults to 1 so reduced
> motion, WebGL failure and no-JS read a plain static list. Row click targets,
> keyboard access and the case FLIP-source geometry are unchanged; the
> directory rows still dial into a project beat's reveal. Evidence:
> `.nuke/shots-n6/`.

> Addendum 2026-07-17, user-directed (reveal unification): the clip-window
> strata print above is rejected ("ta wcześniejsza sekcja ma inny reveal")
> and removed. The pinned 150svh travel, the `--beat` channel and the row
> dial-in stay; the copy reveal is the SAME grammar as the
> material-instrument beat — the whole `data-journey-copy` block resolves
> through the shared journey fade (`journey-copy-motion.ts`: latched engage
> window, one ~150ms settle of group opacity + 24px shift), which the Troika
> mask mirrors per frame. No per-row clip windows.

> Addendum 2026-07-17, user-directed (second pass — "nie róbmy tego że się
> wscrollowuje, tylko przy scrollowaniu niech się pokazuje"): sharing the
> fade grammar was not enough — the index is a static journey state, so its
> wide anchor-distance engage window fired ~300px before the sticky pin and
> the full-ink block visibly rode up the page before docking. The engage
> window for every pinned beat (this index and the four project moments) is
> now measured from the real pin travel (`main.ts` measureJourney →
> `setJourneyPinWindows`): the fade may only run while the composition is
> pinned, with a 72px release runway inside each pin edge so the settle
> finishes on a stationary block. The material-instrument beat keeps its
> anchor windows untouched (its crossings already sit deep inside its 225svh
> pin) and reads identically.

> Addendum 2026-07-17 (fifth pass, follows the ONE-pinned-stage rebuild
> under "Project moments"): the intro's private 150svh pin is retired — even
> with the measured window and 72px runway, its sticky RELEASE at the
> intro→stage seam was the last visible ride-out in the section. The
> `.work-intro` header now lives INSIDE `.project-index` as beat 0 of the
> same grid-stacked stage: five layers on one uniform time axis (desktop
> 650svh, mobile 750svh — the exact 150svh + stage total preserved), every
> body pinned for the whole container travel, disjoint beat windows
> (0.18-of-a-slice insets) between the intro and beat 1 like every other
> boundary. Directory dial-in, case landings and `#work`/`#project-*` hash
> corrections all resolve beats on the 5-slice axis (`work-stage.ts` stays
> the single owner; projects are beats 1–4); tabbing into a directory row
> from elsewhere on the axis dials the stage to beat 0. Static fallback,
> no-JS and reduced motion keep the intro's old in-flow presentation.
> Gate: mobile-machine.spec.ts "the intro dissolves in place at the
> intro→stage seam" (390x844 + 1440x900); evidence `.nuke/shots-introseam/`.

> Addendum 2026-08-17 (section-rail runway; supersedes the budget quoted
> above): the axis is one number for both profiles — 100svh + 5x215svh =
> 1175svh — and the mobile `grid-template-rows: 750svh` override is retired,
> so there is one slice length to tune instead of two that drift. The
> five-layer structure, the disjoint beat windows and the beat ownership are
> unchanged; only the slice grew, to give each beat a fully-inked hold between
> its copy-free transits now that the section rail marks the stops.

> Addendum 2026-07-18 (SE pass, hold-weight grammar — see "### 2. About"). The
> state-3 orbit's measured directory alignment now REVEALS into view before it
> settles. Its weight is the state presence × the beat's scroll hold, and the
> hold ramps in across the beat ENTRY (while the directory is still dark), so
> the orbit ENTERS at its natural higher pose and eases DOWN into the band as
> the directory prints — instead of snapping below the fold on approach, where
> on SE (375x667) the orbit and the directory were never co-visible (only a
> ~77px crown peeked once the directory had scrolled away). The settled band
> and the −3.32 static fallback are unchanged.

### 5. Project moments

Each project gets its own form and facts while remaining part of the same
organism.

> Superseded 2026-07-15 (see the addendum above): projects are now FOUR machines —
> diffraction (Diffgazer) / relay (tiny-spec) / constellation (agent-skills) /
> reactor (nuke-skills). agent-skills enters as project 03 (before nuke-skills) as
> the constellation that condenses into the trefoil; nuke-skills becomes 04.

> Addendum 2026-07-16 night, user-directed (N5): each project moment is a
> PINNED BEAT, presented like the material-instrument section — the copy is a
> `position: sticky` full-beat composition that stands still while scroll
> scrubs the reveal, instead of a column that scrolls away. `--beat` (written
> by `project-index.ts` across the sticky travel) prints the copy strata in
> place through per-stratum clip windows in the case print grammar
> (meta → title → lede → facts → actions, a 1px sweep rule riding the
> title/lede clip edge); the journey engage window for project indices is
> narrowed to the pin travel (`journey-copy-motion.ts`: 0.22/0.28 desktop,
> 0.15/0.2 mobile) so project copy is only ever visible while pinned, and the
> machine metamorphosis owns the viewport between beats. Desktop keeps the
> ~124svh unit (pin at the 18svh hang line, 64svh composition, facts/actions
> docked to the beat floor; the B1 page-hang padding is superseded by the pin
> line). Mobile restages the beat as one 100svh sticky composition — copy
> strata above, the W2 stage band (now INSIDE `.project__body`, flex-filling
> the spare height) below — inside a 150svh unit (supersedes the 108svh
> content-driven unit; the pin needs authored travel). The work-directory rows
> dial into a beat's reveal (landing ~1/3 into the pin travel) instead of the
> section edge. Reduced motion never scrubs: `--beat` defaults to 1 and the
> strata are simply present; WebGL failure keeps the DOM-only scrub working.
> Evidence: `.nuke/shots-n5/`.

> Addendum 2026-07-17, user-directed (reveal unification): the per-stratum
> clip windows and the 1px sweep rule are rejected and removed — mid-scrub
> they guillotined glyphs and the sweep rule crossed the machine. The pinned
> beat geometry, `--beat`, the narrowed engage windows and the reduced-motion
> fallback are unchanged; the copy reveal is now literally the
> material-instrument grammar — the shared journey fade resolves the whole
> block in place, mirrored into the Troika mask per frame, so the
> mask-opacity contract is exact.

> Addendum 2026-07-17, user-directed (second pass): the narrowed
> anchor-distance windows above only approximated the pin — projects still
> released past their pin end, so the copy visibly rode up while fading out.
> Superseded by measured pin windows (see the matching addendum under
> "Selected work index"): the journey fade for a pinned beat engages and
> releases strictly inside the measured sticky travel (72px runway + 24px
> hysteresis per edge), so copy only ever fades while the composition stands
> still. The 0.22/0.28 and 0.15/0.2 constants remain only as the no-DOM
> fallback in `journey-copy-motion.ts`.

> Addendum 2026-07-17, user-directed (fourth pass — "przy scrollowaniu w
> projektach … jakby się pokazuje i nagle przechodzi do góry"): per-project
> sticky sections are retired ENTIRELY — even with measured windows, every
> pin RELEASE visibly accelerated the composed block (and on mobile the
> machine band with it) up the page. The four project moments are now ONE
> persistently pinned work stage: the articles grid-stack over the full
> height of one tall `.project-index` container (desktop 500svh, mobile
> 600svh — the stretched budget preserved) and every article's sticky body
> pins at its hang line for the WHOLE container travel, so scroll across
> the section is purely a time axis. Copy appears, stands and dissolves in
> place through the unchanged journey fade; adjacent beat windows are kept
> disjoint in time (0.18-of-a-slice insets, `work-stage.ts` +
> `main.ts measureJourney`) so between beats the machine owns the viewport.
> The pin stays ON the blended body — a sticky wrapper would isolate the
> difference blend. On mobile every body's `.project__stage` band takes
> IDENTICAL absolute geometry (top measured past the tallest copy stack),
> so the machine slot never moves between beats, and `journeyMobilePose`
> reads the band in settled pinned coordinates, so section entry/exit is a
> morph in place, not a ride. Journey anchors, `--beat`, directory dial-in
> and case-close landings all live on the container's time axis
> (`work-stage.ts` is the single owner). No-JS, WebGL fallback and reduced
> motion read plain stacked articles — all copy present, no empty stage.
> Evidence: `.nuke/shots-onestage/`; gate: mobile-machine.spec.ts
> "one pinned work stage".

#### Diffgazer

- Current description: five focused reviewers for one Git diff.
- Facts should explain the five lenses, CLI + embedded React interface, and
  TypeScript/Hono/React/Ink shape.
- The visual cannot be “four worms” or a generic ball. It should communicate
  diffraction, parallel review lenses, multiple readings of one change, or
  evidence converging on a finding.
- Detail view should use a real demo GIF/video and interactive findings, not a
  thin overlay with a paragraph.
- Source: `../diffgazer` and the current `src/shared/projects.ts`.

#### tiny-spec

- Earlier working names included Diptych and briefrail; the current public
  project name in this repository is `tiny-spec`.
- The product is a cost-aware planner / implementer / validation loop for
  coding work.
- Show planning and implementation as distinct actors connected by durable
  Task Briefs, evidence, validation, and retry/escalation.
- The visual must not collapse into generic crossing ribbons. It should make
  the plan -> brief -> build -> validate loop intelligible.
- If the repository/product name changes again, change the portfolio data in
  one place rather than hardcoding it across the scene.
- Source: `../tiny-spec` and `src/shared/projects.ts`.

#### nuke-skills

- This is the strongest currently approved project symbol.
- Radiation/nuke trefoil made from ASCII/glyph material.
- Add an atomic/orbital core so the mark does not feel empty.
- It may become the repository logo.
- The form should communicate evidence before confidence: inspect, challenge,
  verify, hand off.
- Source: `../nuke-skills` and `public/nuke-skills-mark.svg`.

### 6. Project detail / routing

> Superseded 2026-07-15 (see the addendum above): the "transition cover" (the
> full-screen glyph curtain) is retired. Opening a project is now an OBJECT event —
> name FLIP + machine travel + a radial glyph-cell theme drain from the clicked
> row — and the next-case handoff erodes the machine into the next project's
> machine. Routing, scroll restore and focus restore below are unchanged.
> Contract: `.nuke/prototypes/2026-07-15-case-continuity/INTEGRATION-SPEC.md`.
>
> Addendum 2026-07-16 (W4a; hole superseded by the N10 addendum below): the
> drain used to punch a soft destination-out hole tracking the traveling
> machine — removed 2026-07-16 night. Still current from this pass: the drain
> is origin-theme aware — opened from a
> dark section it plays a light-glyph front only (paper-toned glyphs, no fill)
> and the FLIP title ink starts at the live page foreground instead of paper
> ink, so the signature never no-ops on black. Close remains the exact reverse
> film with the same origin palette. Evidence: `.nuke/shots-w4a/`.
>
> Addendum 2026-07-16 (user-approved, W4b): arrival and departure speak the
> case grammar end-to-end. The FLIP landing carries the spec §6 CMY snap —
> three ghost twins of the name (hero ghost grammar, lifted production inks)
> on `bell(progress, 0.76, 0.06)`, opacity ≤0.42 / offsets ≤4px, zeroed under
> reduced motion and on coarse pointers. The case hero copy enters as a case
> file: the instrument line decodes (~240ms) as the FLIP lands and the
> intro/why/facts print behind the `--print-y` sweep; only below-fold sections
> keep the plain fade. The index exit radiates from the clicked row: sibling
> copy groups fade in distance order (45ms per rank) and the clicked row's
> meta glyph-rolls once as the name lifts out. Evidence: `.nuke/shots-w4b/`.
>
> Addendum 2026-07-16 (user-approved, W4c): the drain also LEAVES in its own
> grammar — after the wipe completes, a second origin-outward scalar
> un-resolves the cells (solid → glyph band → transparent) over progress
> 0.70–0.94, replacing the whole-canvas opacity fade; the reverse-played close
> re-resolves from the far corners back toward the origin, so the film stays
> symmetric. The transition is regression-gated:
> `?diagnostics=case-transition` exposes `window.__caseTransition` (progress,
> flipLandingError, drainCoverageAt, drainAlphaAt) and
> `testing/e2e/case-studies.spec.ts` asserts the ≤1px FLIP landing, the
> cell-grammar exit, and the dark-origin glyph front. Evidence:
> `.nuke/shots-w4c/`.
>
> Addendum 2026-07-16 night (user-directed, N10): the cinematic mid-flight
> staging is retired — no travel hole tracking the machine, no presence
> peaking, no watchable journey→fig.01 choreography ("chciałem po prostu żeby
> coś z tyłu się pokazywało"). The machine fades out as the drain front leaves
> the clicked row, travels unseen (the pose math stays the J6 pure function,
> compressed to finish at progress 0.75), and resolves QUIETLY in the case
> background — already at rest in its docked pose — as the drain exit uncovers
> the settled page. Kept intact: the radial drain wipe, the name FLIP + CMY
> snap, the dark-origin palette (light-glyph front + white FLIP ink), scroll
> and focus restore, and close as the exact reverse film (fade out under the
> returning drain, quiet resolve near the index pose as it retreats).

- Clicking a project animates the current form into a transition cover and
  routes to a project-specific URL/query.
- The detailed state contains meaningful facts, decisions, limits, process,
  source link, and real media.
- Closing reverses the transition, restores the exact scroll position, and
  restores focus to the trigger.
- Rich media loads on demand and is released when the detail closes.
- Adding another project should be primarily data-driven.

### 7. Contact and footer

- “Still here?” is acceptable because it is small and self-aware, not a sales
  billboard.
  > Addendum 2026-07-17 (WS2-desktop), user-directed. DESKTOP contact copy is
  > now a PINNED BEAT too, matching the mobile grammar recorded under "### 2.
  > About" (third pass): `.contact-runway` becomes a plain block (the portable
  > sticky constraint box — grid areas are not portable sticky containers),
  > `.chapter-copy--contact` sticks at `top: calc(50svh − 8rem)`, and the
  > section's first row grows to `calc(100svh + 28rem)`, so "Still here?" reveals
  > IN PLACE at the lower-middle and releases before the footer instead of riding
  > through the section. `CONTACT_COPY_HOLD` (0.45) now applies on BOTH profiles
  > — the copy stays dark through the first ~45% of the pin travel while the
  > reactor erodes into the deer glyph stream, then prints once the machine is
  > mostly dissolved. `overflow: clip`, not hidden — a hidden-overflow section is
  > a scroll container that eats the pin (the mobile lesson). The ≤52rem block
  > keeps its own taller runway and lower hang (`top: calc(100svh − 16rem)`), so
  > mobile is untouched. Gated by the retuned ending contact beat (opacity 1
  > across fraction 0.915–0.95 at 1440x900; `testing/e2e/ending.spec.ts`).
- The footer signature is **THE DIFF** (it replaces the old Patch Current
  canvas field, which is gone along with the contact DOM glyph field and its
  ASCII basin). It runs on the fixed WebGL canvas: as the final section scrolls
  in, the scattered organism glyph cloud fades out and the 3000-glyph **deer**
  reassembles crown-first — the exact reverse of its scroll-out erosion —
  right-of-center on black.
  > Addendum 2026-07-16 (W3b, user-approved direction): the reassembly is a
  > per-glyph staggered event — each glyph rewinds its own exit inside a
  > crown-first window spread across the whole footer approach, condensing on
  > the CONTACT state's strand lines (the cloud that is visibly dimming)
  > before flying home, never popping in through a global gate.
  > Addendum 2026-07-16 night (user-directed, N7): the contact-cloud source is
  > rejected ("nie zmienia się z tych elementów co są w nuke"). Returning
  > glyphs now condense on the LAST project machine's strand lines — the nuke
  > trefoil the viewer is watching erode (`strandCenters(journeyState(last))`)
  > — and fly home from it, so the footer reads trefoil → glyph stream → deer,
  > one material. The strand-line loom source rides the metamorphosis path
  > (`uMorphOn`), so it is the interactive-desktop mechanism; on ≤52rem and
  > under reduced motion the deer instead re-forms by rewinding its rain fall
  > directly beneath the same eroding trefoil — continuity reads through
  > position, without the fly-home stream. The crown-first stagger and the
  > ≤52rem band lift are unchanged. On ≤52rem the
  > approach also lifts the animal from the hero band pose into the clear
  > band under the pinned diff header, so neither deer nor wolf ever forms
  > behind the footer links. The wolf is framed at 240° near-profile, 0.88 of
  > the deer frame — muzzle left, both ears clear of the viewport top.
  > Evidence: `.nuke/shots/w3b2-*.png`, `.nuke/shots/wolf-yaw-fine.png`.
  > Addendum 2026-07-16 (W3c, user-approved): the mobile ending band is
  > 19–46svh (centered at 32.5svh) — measured so the diff header (bottom
  > ~18.7svh on a 390x664 phone; corrected 2026-07-17 validator pass, the
  > earlier ~17.7svh figure was optimistic and the block actually grazed the
  > band at 19.4svh until the line gap/line-height tighten) and the footer's
  > status caption (top ≥48svh with the compact spacer row and the 20rem
  > footer floor) never intersect the animal through arrive → morph → wolf.
  > The diff header, status line, trailer, note, and links are the protected
  > copy zones; `testing/e2e/ending.spec.ts` pins them against the band at
  > 390x844 and 390x664.
  > Evidence: `.nuke/shots/w3c-m-*.png`.
  > Addendum 2026-07-17 (user: "na mobile na contact za mało miejsca i w złym
  > miejscu pokazuje się ten wilk i jeleń"): the fixed 19–46svh band is
  > retired — it parked the animal small in the upper middle with a ~24svh
  > void over the colophon on 390x844. The ending stage is now measured live
  > in `layoutGlyphDeer` like the hero band: from the pinned diff header's
  > real bottom to the colophon trailer's real top, minus 1.5rem seams, with
  > the scale capped at 0.92 viewport width (the deer frame is near-square).
  > main.ts publishes the frame the animal spans as `data-ending-band`;
  > `testing/e2e/ending.spec.ts` asserts the copy zones clear it with a 12px
  > guard plus a ≥32svh presence floor, at 390x844 / 390x664 / 430x932.
  > Evidence: `.nuke/shots-mobile-stage/`.
- Reaching the actual document bottom starts an explicit ending state machine:
  `away → waiting → morphing → wolf`. The deer holds for a short beat, then the
  glyph set is rewritten into a **wolf head** framed as a git patch. Travelers
  flow deer→wolf, deletions dim and sink away, additions ignite fresh at the
  wolf, and a restrained CMY snap peaks at the apply instant (~0.82).
- Scroll no longer needs to scrub through a separate footer reveal to start the
  morph. Leaving the bottom interrupts autoplay and returns from the current
  progress through `returning → away`; the ending state is explicit rather than
  hidden in a scroll-only scalar.
- A viewport-pinned diff header reveals with `--ending-progress`:
  `--- a/deer` / `+++ b/wolf` / `you're looking at unstaged changes.` It sits in
  the empty left column (top-left on mobile) so it stays legible against the wolf
  rather than scrolling out of the section before the change lands.
  > Addendum 2026-07-16, user-approved (W5b): on desktop the diff header lives
  > inside a terminal window — title `b4r7x@portfolio:~/footer`, hairline ring,
  > inset corner marks, and a status line swapping `main - unstaged changes` ↔
  > `patch applied` on the same applied-state decoder as the footer caption.
  > The window is transparent (no panel over the scene) and stays in the empty
  > left column, clear of the wolf. On ≤52rem there is no room between the
  > opaque 4.75rem header and the 19svh scene band for title/status rows, so
  > mobile keeps the bare pinned diff (W3c geometry unchanged).
  > Addendum 2026-07-16 night (user-directed, N8): the terminal window is
  > rejected and removed. The pinned header is the same plain hairline block
  > as the case handoff trailer: `--- a/deer` / `+++ b/wolf` /
  > `unstaged change · keep scrolling to apply` (swapping to
  > `patch applied cleanly` on the applied decoder), over a 2px morph meter
  > filled by the continuous `--ending-morph` scalar. The diff lines ignite
  > red/green only while the morph is live (N2 grammar) and settle back to the
  > monochrome dim/bright decoder once applied. Mobile hides the meter and pins
  > the block flush under the opaque 4.75rem header (the old 9svh clamp hid the
  > first diff line behind it on 390x664) with a tighter 0.2rem line gap and
  > 1.4 line-height (2026-07-17 validator pass: the earlier 0.25rem/1.5 combo
  > bottomed at 19.4svh on 390x664, grazing the band), so all three lines sit
  > above the 19svh scene band with ~2px to spare on the shortest phone.
- The status caption scrambles from **"unstaged changes / deer -> wolf"** to
  **"patch applied cleanly"** above progress 0.82 (with hysteresis so it does not
  flap), and the identity signs off as a git patch trailer
  (`--` / `b4r7x / bartek wojtczak / łódź, pl / 2026`).
- The wolf head loads as an **uncompressed** GLB and is sampled with the same
  plain `GLTFLoader` as the deer — no Draco decoder is wired into the app, so the
  asset must ship without `KHR_draco_mesh_compression` or the morph silently
  no-ops and the deer just holds.
- Reduced-motion stops on the resolved deer (no autoplay, no storm, no breath,
  no CMY), keeping the contact copy and links readable without an autonomous
  transition.
  > Addendum 2026-07-16 (user-approved): touch profiles run the full
  > deer→wolf ending — the same timed state machine and morph as desktop.
  > The CMY snap stays off on touch (the direct trail mode holds `uPrism` at
  > 0). Only reduced motion stops on the resolved deer.
- Email, GitHub, and “Back to top” stay real DOM links in the footer — the
  single canonical set — obvious, keyboard accessible, with a glyph-roll hover.
- No autoplay sound.

## Header and navigation

- The first header implementation was too basic: centered labels, a hard line,
  and little identity.
- Use the better structural thinking from the Diffgazer landing/header as a
  local reference when that workspace is available.
- Header should be compact, instrument-like, theme-aware, and feel integrated
  with the scene.
- Index/menu interactions need careful typography and transition craft.
- Do not add a large conventional navigation bar over the canvas.

## Mobile contract

Mobile is a redesigned composition, not a scaled desktop screenshot.

> Addendum 2026-07-16 (user-approved, W2 mobile recomposition). On ≤52rem
> every project section owns a reserved stage band in the reading order
> (`.project__stage`, copy strata above, ~44svh band below); the machine
> contain-fits that band via a live-rect pose (`journeyMobilePose`,
> `JOURNEY_MOBILE_FILL`) and copy never overlaps machines. The case machine
> docks into the fig.01 frame, shown as a full-width band under the case hero
> copy, and rides out of view with it — the fullscreen watermark is retired.
> The machines' semantic animation clock RUNS on touch when reduced-motion is
> off (case pages at half rate); only the pointer prism/CMY/tilt stays
> desktop-only. Mobile DPR is capped at 2 (was 1), the mobile per-project
> min-height tightened to 108svh (content-driven above it), and the hero deer
> is contain-fit to the visible band measured under the stacked hero copy.
> 2026-07-16 night, user-directed (N5): the stage band moved INSIDE the sticky
> `.project__body` so the whole beat pins as one composition, and the mobile
> per-project unit is 150svh (100svh pinned + 50svh scrub travel) — see the
> pinned-beat addendum under "Project moments".
> Evidence: `.nuke/shots-w2/`.
> 2026-07-17 (fourth pass): the per-project unit is superseded by the ONE
> pinned work stage — 600svh for all four beats, every body pinned for the
> whole travel, and the band ONE identical slot across beats — see the
> fourth-pass addendum under "Project moments".

- Normal vertical scroll and fully readable copy.
- No pointer trail, CMYK pointer split, or excessive device-tilt rotation.
- Project click/detail transitions remain meaningful.
- Geometry can appear below or beside copy but may not obscure the last fact,
  button, status line, or project link.
- Camera, scale, and offsets are authored for the mobile reading order.
- Reduced-motion keeps the experience stable without hiding semantic content.
- WebGL failure falls back to readable DOM content and a static ASCII form.

## Accessibility, resilience, and performance

- Semantic HTML remains the source of truth.
- Keyboard navigation, visible focus, skip link, dialog focus, restored trigger
  focus, and reduced motion are required.
- Project routes remain usable when Three.js or the deer asset fails.
- Context loss restores readable DOM copy.
- Rich media is lazy and route-local.
- No new GPU programs, render targets, or textures should be created during
  steady-state scroll after warm-up.
- Post-processing must be profiled after visual approval. A beautiful effect
  that turns the site into 25–40 FPS is not finished.
- Visual quality is judged on a real desktop browser and a 390x844 viewport,
  not only by unit tests or headless pixel counts.

## Inspiration library

These references are sources of principles and techniques, not templates to
clone wholesale.

| Reference | What to learn | What not to copy |
| --- | --- | --- |
| [MONOLOG](https://bymonolog.com/) | confidence, premium pacing, dense-to-quiet composition, deliberate transitions | agency sales copy, claims, or its brand identity |
| [Yuta Abe](https://yutaabe.com/) | a memorable interactive 3D identity object used as part of the interface | the cat itself; the portfolio needs its own object language |
| [About Luca](https://www.aboutluca.com/) | creative-developer pacing, strong image/section choreography, minimal navigation | exact layout or asset sequence |
| [Kento Kawazoe](https://kentokawazoe.com/) | monochrome restraint, typography, spatial confidence | literal recreation |
| [Ryan Ritzenthaler](https://www.ryanritzenthaler.com/) | extensive work browsing, list/card modes, project depth | generic service/sales copy and duplicated filler |
| An editorial product site (reference kept unnamed) | uneven editorial pacing, whitespace, terminal/instrument details, sections that feel authored, not templated; solve the plumbing so time goes into the parts people see | its copy, product identity, exact layout, or asset sequence |
| [Codrops](https://tympanus.net/codrops/) | primary laboratory for WebGL, compositing, scroll, distortion, and transition techniques | stacking unrelated demos until the page becomes a showcase reel |
| [Grid Distortion Effect](https://tympanus.net/Development/GridDistortionEffect/) | the interaction model for a fading grid/flow displacement | its default RGB profile or aggressive settings |
| [Responsive and SEO-friendly WebGL Text](https://tympanus.net/codrops/2025/06/05/how-to-create-responsive-and-seo-friendly-webgl-text/) | DOM-first layout and accessible source copy, with Troika used only as an auxiliary mask source here | processing or replacing the final semantic copy |
| [Composite Rendering](https://tympanus.net/codrops/2026/02/23/composite-rendering-the-brilliance-behind-inspiring-webgl-transitions/) | separate render targets and layered scenes for precise compositing | unnecessary scene duplication |
| [Shader Uniforms / Flowmap Text Distortion](https://tympanus.net/codrops/2026/05/06/from-shader-uniforms-to-clip-path-wipes-how-gsap-drives-my-portfolio/) | velocity-driven directional channel separation and idle guards | full-strength rainbow or constant activity |
| [Apple Fifth Avenue Cube](https://tympanus.net/codrops/2019/12/20/how-to-create-the-apple-fifth-avenue-cube-in-webgl/) | FBO-driven refraction direction and content sampling | the cube or its exact shader |

## Local visual/source references

- `../portfolio-old`: identity facts, older sections, and the original fractured
  deer source.
- `../portfolio-old/src/components/Scene/components/CrashedNode.jsx`: earlier
  transmission/chromatic-aberration treatment of deer fragments.
- `../portfolio-old/public/3d/deer_particles_full.glb`: preferred detailed deer
  source.
- `../diffgazer`: real project facts and visual language.
- `../tiny-spec`: real planner/implementer system and current naming.
- `../nuke-skills`: real skills, constitution, and potential repository mark.
- `artifacts/current-feedback/`: screenshots from the latest implementation
  rounds. They are evidence of experiments, not blanket approval.

## Rejected patterns / hard “no” list

- A generic 3D human/programmer as the permanent main object.
- A cat copied from Yuta Abe.
- A horizontal rail, forced path, or fake journey instead of ordinary scroll.
- Static geometry that only rotates or swaps one material in place.
- Generic torus/ball/worm forms that say nothing about the project.
- Giant billboard slogans and self-congratulatory copy.
- Black or paper rectangles behind text.
- Text blur caused by applying the canvas distortion to final copy.
- A rectangle-based mask that pushes geometry away from a copy block.
- Same-tone visible text, wires, or deer fragments on paper; white source copy
  is acceptable only when difference compositing visibly resolves it to dark.
- Large, hard pixel blocks on the light theme.
- CMYK/RGB interaction on mobile, coarse pointer, or reduced motion.
- Section divider lines that slide across the 3D object.
- Weak project details with no real media or interaction.
- A generic footer consisting only of a thin divider and links.
- Declaring the phase complete because tests pass while the requested effect is
  not visible.

## Definition of done

The portfolio is not done until all of the following are true:

1. A first-time desktop visitor sees a polished initial animation and a
   compelling lightly filled deer, then immediately understands the page can
   transform as they scroll.
2. The organism visibly changes form, material, density, position, and camera
   relationship across sections.
3. Text remains crisp and readable while geometry stays intact behind it;
   browser difference inversion and a glyph-local prism provide separation.
4. Deer rest and hover have the same light fill, and hover still has an obvious
   but restrained diffraction effect.
5. Dark and paper themes never produce same-color foreground collisions.
6. Diffgazer, tiny-spec, and nuke-skills each have an intelligible and distinct
   form; nuke remains the quality floor, not the exception.
7. Project open/close transitions are reversible, routed, detailed, and restore
   scroll/focus.
8. Mobile copy is unobscured, interaction is deliberate, and no desktop-only
   prism leaks into touch/reduced profiles.
9. Header, index, contact, and footer feel authored to the same standard as the
   WebGL centerpiece.
10. A real-browser visual review passes before performance and automated test
    gates are treated as proof of completion.

## Open decisions

- Final name and public positioning of `tiny-spec` may still change.
- Final media/GIFs for tiny-spec and nuke-skills are not available yet.
- Music remains a possible opt-in future layer, not part of the current scope.
- The exact strength and radius of the glyph-contour prism must be tuned with
  Bartek from screenshots/video, not chosen solely by a numeric test.
