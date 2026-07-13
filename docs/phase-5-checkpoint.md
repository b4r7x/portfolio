# Phase 5 handoff (historical)

This checkpoint records the earlier Phase 5 baseline. It is not the current
release verdict and predates the July 2026 compositing, case-motion, and Patch
Current footer changes. The experience is served from `/`; `/concepts.html`
remains only as a compatibility mirror.

## Proven state

- TypeScript, production build, and unit tests pass: 27/27.
- Playwright browser tests pass: 24/24.
- Desktop and mobile Lighthouse audits score 100 for accessibility, best
  practices, SEO, and agentic browsing; measured CLS is about 0.0004.
- Desktop, reduced-motion, coarse-pointer, keyboard, and 390x844 touch flows
  were checked.
- The CMYK prism interaction is subtle and desktop-only. Touch, coarse-pointer,
  and reduced-motion profiles bypass it entirely.
- The full routed project flow restores scroll and focus, and unloads project
  media after close.
- Project routing remains interactive when the initial GLB or the dynamic
  Three.js chunk fails; WebGL is never a prerequisite for project content.
- The worst-case full-page scroll plus simultaneous pointer input averages
  25.37 ms per sampled frame in headless Chromium, with a 33.3 ms p95 and no
  shader, texture, or framebuffer creation after warm-up.

## Final visual system

- The fragmented deer opens the experience, then breaks into the shared WebGL
  organism as the page scrolls.
- The organism moves through solid, wire, point, and glyph states rather than
  behaving as separate decorative scenes.
- Diffgazer uses a multi-lens field, tiny-spec uses interleaved plan/build
  rails, and nuke-skills uses an orbital trefoil with an atomic core.
- Project copy stays sharp while a restrained, local prism forms around it.
- Project routes use a full-screen WebGL/glyph curtain instead of a hard page
  cut or an opaque panel behind the copy.
- Contact finishes with falling glyphs and an ASCII basin, then reveals the
  fixed footer.
- On mobile, project copy cuts a quiet organic void through the scene so facts
  stay readable; the desktop composition keeps the more aggressive wrap.

## What we learned from an editorial reference

[an editorial reference]([reference removed]) and its
[Codrops case study](a Codrops case study)
are references for compositional craft, not a template to reproduce.

Applied qualities:

- uneven editorial pacing and strong changes of spatial density;
- boundaries made with fields, whitespace, motion, and tone instead of divider
  lines;
- large neutral type for the main voice and monospace only for metadata and
  controls;
- compact instrument-like navigation and precise microinteractions;
- sticky scenes that earn their duration by changing state;
- deliberate route cover/reveal and footer reveal;
- mobile compositions rebuilt around reading order rather than scaled down;
- pausing hidden work, warming GPU programs, and loading rich media on demand.
- mounting semantic project content and chrome before dynamically loading the
  heavy Three.js experience.

Not adopted:

- ASCII-to-real media reveals are not a requirement and are not the concept's
  central device;
- the reference's identity, copy, layout, and section sequence are not copied.

The portfolio's own language remains the fragmented deer, one morphing WebGL
organism, the CMYK prism, project-specific computational forms, and routed
interactive case studies.

## Next content pass

- Replace temporary project media when final GIFs or videos are available.
