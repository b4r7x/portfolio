# b4r7x portfolio

A monochrome, scroll-directed portfolio for Bartek Wojtczak. The site combines semantic HTML with a persistent Three.js scene that moves from a fragmented deer into solid, wire, point, glyph, project-specific, and contact states before applying a timed deer-to-wolf ending.

The current work index contains [Diffgazer](https://github.com/b4r7x/diffgazer), [tiny-spec](https://github.com/b4r7x/tiny-spec), and [nuke-skills](https://github.com/b4r7x/nuke-skills).

## Run locally

Requirements: Node.js `^20.19.0` or `>=22.12.0`, pnpm `10.12.4`, and Chromium for Playwright.

```bash
pnpm install
pnpm dev
```

Open the URL printed by Vite. The finished experience is served at `/`.

## Verify and build

```bash
pnpm check
pnpm test
pnpm build
```

The production output is written to `dist/`. Narrower commands are available as `pnpm test:unit` and `pnpm test:e2e`.
Production assets use a relative base, so the same build works at a domain root or under the existing `/portfolio/` GitHub Pages path.

## Experience architecture

| Path | Responsibility |
| --- | --- |
| `index.html` | Semantic content, project index, case-study shell, metadata, and WebGL fallback. |
| `src/bootstrap.ts` | Mounts the data-driven index and chrome, then loads the heavy WebGL experience after first paint. |
| `src/experience/project-index.ts` | Builds the project directory and semantic project previews from project data. |
| `src/experience/main.ts` | Renderer lifecycle, scroll state, pointer mode, frame scheduling, and scene composition. |
| `src/experience/thread-organism.ts` | Deer fragments, procedural morph targets, material states, ASCII glyphs, and project sculptures. |
| `src/experience/visual-state-layout.ts` | Derives the complete journey/case manifest—indices, phrases, masks, responsive framing, and transitions—from the project list. |
| `src/experience/pixel-trail-pass.ts` | Codrops-inspired grid displacement with restrained CMYK prism behavior. |
| `src/experience/webgl-copy.ts` | Synchronizes semantic DOM copy into a mask-only Troika scene for glyph-local compositing. |
| `src/experience/glyph-contour-pass.ts` | Builds the glyph-alpha mask and applies the geometry-only CMYK contour treatment. |
| `src/experience/case-controller.ts` | Project routing, cover/reveal transitions, media lifecycle, focus, and interactive case studies. |
| `src/experience/site-chrome.ts` | Index navigation, glyph roll, current state, contact title, footer reveal, and ending status. |
| `src/experience/ending-state.ts` | Testable ending state machine for bottom dwell, autoplay, interruption, and return. |
| `src/experience/data.ts` | Additive project content and visual-family model. |
| `src/experience/styles.css` | Desktop/mobile composition, editorial rhythm, sticky footer, and reduced-motion behavior. |

## Runtime behavior

- Fine-pointer desktop devices get a subtle CMYK grid-displacement trail.
- Touch, reduced-motion, and open case-study states bypass pointer distortion.
- Dark and paper scenes use separate trail profiles.
- GPU simulations are cached, shaders are warmed before the loader exits, and rendering pauses when motion settles or the document is hidden.
- The semantic index and navigation mount synchronously. Project routing/GSAP and the WebGL stack load independently; Three.js and Troika start after the first paint.
- WebGL context loss restores readable DOM copy and a static ASCII fallback.
- Project routes remain usable if the deer asset or the Three.js chunk fails to load.
- Project media loads only when its case study opens and is released on close.
- Case routes use `?project=diffgazer`, `?project=tiny-spec`, and `?project=nuke-skills`.
- Reaching the document bottom resolves the deer, waits briefly, and applies the deer-to-wolf patch automatically on fine-pointer desktop. Leaving the bottom reverses the morph; touch, reduced motion, hidden documents, and open case studies keep the ending deterministic and quiet.

## Evidence

Fresh desktop, mobile, transition, and case-study captures are in [artifacts/phase5-validation](artifacts/phase5-validation). Performance output is in [artifacts/thread/performance.json](artifacts/thread/performance.json).
