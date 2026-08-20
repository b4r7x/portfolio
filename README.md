# b4r7x portfolio

A monochrome, scroll-directed portfolio for Bartek Wojtczak. The site combines semantic HTML with a persistent Three.js scene that moves from a fragmented deer into solid, wire, point, glyph, project-specific, and contact states before applying a timed deer-to-wolf ending.

The current work index contains [Diffgazer](https://github.com/b4r7x/diffgazer), [SPLITBRIEF](https://github.com/b4r7x/tiny-spec), [agent-skills](https://github.com/b4r7x/agent-skills), [nuke-skills](https://github.com/b4r7x/nuke-skills), and [sedno](https://github.com/b4r7x/sedno).

## Run locally

Requirements: Node.js `^22.17.0 || ^24.0.0 || >=26.0.0`, pnpm `10.12.4`, and the pinned Playwright Chromium (installed under Verify and build).

```bash
pnpm install
pnpm dev
```

Open the URL printed by Vite. The finished experience is served at `/`.

## Verify and build

`pnpm test` runs the Playwright end-to-end suite, which launches a version-pinned Chromium. `pnpm install` does not provision that browser, so install it once before the first run:

```bash
pnpm exec playwright install chromium
pnpm check
pnpm test
pnpm build
```

The production output is written to `dist/`. Narrower commands are available as `pnpm test:unit` and `pnpm test:e2e`.
Production assets use a relative base, so the same build works at a domain root or under the existing `/portfolio/` GitHub Pages path.

## Experience architecture

The maintained [architecture contract](docs/architecture.md) records the exact source tree,
dependency direction, lifecycle and cleanup owners, verification gates, migration boundaries,
and the evidence required before any future structural change.

## Runtime behavior

- Fine-pointer desktop devices get a subtle CMYK grid-displacement trail.
- Touch, reduced-motion, and open case-study states bypass pointer distortion.
- Dark and paper scenes use separate trail profiles.
- GPU simulations are cached, shaders are warmed before the loader exits, and rendering pauses when motion settles or the document is hidden.
- The semantic index and navigation mount synchronously. Project routing/GSAP and the WebGL stack load independently; Three.js and Troika start after the first paint.
- WebGL context loss restores readable DOM copy and a static ASCII fallback.
- Project routes remain usable if the deer asset or the Three.js chunk fails to load.
- Project media loads only when its case study opens and is released on close.
- Case routes use `?project=diffgazer`, `?project=splitbrief`, `?project=agent-skills`, `?project=nuke-skills`, and `?project=sedno`.
- Reaching the document bottom resolves the deer, waits briefly, and applies the deer-to-wolf patch automatically on fine-pointer desktop. Leaving the bottom reverses the morph; touch, reduced motion, hidden documents, and open case studies keep the ending deterministic and quiet.

## Evidence

Fresh desktop, mobile, transition, and case-study captures, plus thread performance output, are written under `artifacts/` by the browser and performance runs. That directory is git-ignored and absent from a fresh clone, so regenerate it locally rather than expecting the captures in version control.
