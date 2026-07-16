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

### 2. About

- Bartosz Wojtczak / Software Engineer.
- Frontend first, interfaces, Node.js systems, open source.
- Compact facts: Łódź; TypeScript/React; Node.js/backend; independent tools,
  experiments, and bad jokes.
- Geometry may cross behind the fact table only if the glyph-contour treatment
  keeps every line readable.

### 3. Working principle / material instrument

Current useful copy direction:

> Make the system legible.

> If I cannot see what a system is doing, I eventually build an interface for
> it. That habit became editors, developer tools and small Node engines.

This section should explain a real pattern in Bartek's work, not act as filler.
The Solid / Wire / Points / Glyphs controls can expose the shared visual system
if every mode is polished and the section earns its duration.

### 4. Selected work index

- Compact, factual directory.
- No giant white project names placed over a central light object.
- Every name must keep strong contrast on the current theme.
- The directory is an index into richer project moments, not the project story
  itself.

### 5. Project moments

Each project gets its own form and facts while remaining part of the same
organism.

> Superseded 2026-07-15 (see the addendum above): projects are now FOUR machines —
> diffraction (Diffgazer) / relay (tiny-spec) / constellation (agent-skills) /
> reactor (nuke-skills). agent-skills enters as project 03 (before nuke-skills) as
> the constellation that condenses into the trefoil; nuke-skills becomes 04.

#### Diffgazer

- Current description: five focused reviewers for one Git diff.
- Facts should explain the five lenses, CLI + embedded React interface, and
  TypeScript/Hono/React/Ink shape.
- The visual cannot be “four worms” or a generic ball. It should communicate
  diffraction, parallel review lenses, multiple readings of one change, or
  evidence converging on a finding.
- Detail view should use a real demo GIF/video and interactive findings, not a
  thin overlay with a paragraph.
- Source: `../diffgazer` and the current `src/experience/data.ts`.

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
- Source: `../tiny-spec` and `src/experience/data.ts`.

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
- The footer signature is **THE DIFF** (it replaces the old Patch Current
  canvas field, which is gone along with the contact DOM glyph field and its
  ASCII basin). It runs on the fixed WebGL canvas: as the final section scrolls
  in, the scattered organism glyph cloud fades out and the 3000-glyph **deer**
  reassembles crown-first — the exact reverse of its scroll-out erosion —
  right-of-center on black.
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
- The status caption scrambles from **"unstaged changes / deer -> wolf"** to
  **"patch applied cleanly"** above progress 0.82 (with hysteresis so it does not
  flap), and the identity signs off as a git patch trailer
  (`--` / `b4r7x / bartek wojtczak / łódź, pl / 2026`).
- The wolf head loads as an **uncompressed** GLB and is sampled with the same
  plain `GLTFLoader` as the deer — no Draco decoder is wired into the app, so the
  asset must ship without `KHR_draco_mesh_compression` or the morph silently
  no-ops and the deer just holds.
- Reduced-motion and touch profiles stop on the resolved deer (no autoplay, no
  storm, no breath, no CMY), keeping the contact copy and links readable without
  an autonomous transition.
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
| [an editorial reference]([reference removed]) | uneven editorial pacing, whitespace, terminal/instrument details, sections that feel authored, not templated | its copy, product identity, or a requirement to turn every image into ASCII |
| [Codrops article about an editorial reference](a Codrops case study) | discipline: solve the plumbing so time goes into the parts people see; coherent decisions held across the whole product | the product proposition |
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
