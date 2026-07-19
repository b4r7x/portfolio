# Portfolio architecture

This document is the maintained ownership contract for the application. Its tables and path census are validated mechanically by `tests/tooling/architecture-document.test.ts`.

## Dependency direction

### Import matrix

| From | To | Status | Constraint |
| --- | --- | --- | --- |
| bootstrap | app | allowed | Composition root wires page UI. |
| bootstrap | cases | allowed | Composition root wires case routing and lifecycle. |
| bootstrap | scene | allowed | Composition root starts the optional scene. |
| bootstrap | shared | allowed | Composition root consumes application foundations. |
| app | cases/routing.ts | allowed | The concrete routing API is the sole app-to-cases surface. |
| app | shared | allowed | Page UI consumes application foundations. |
| cases | shared | allowed | Case behavior consumes application foundations. |
| scene | shared | allowed | Scene behavior consumes application foundations. |
| shared | external only | allowed | Shared modules may use platform and package APIs, never concrete domains. |
| app | bootstrap | forbidden | Bootstrap is the composition root, not a service. |
| app | scene | forbidden | Page UI cannot own or reach renderer behavior. |
| app | cases/* except cases/routing.ts | forbidden | App has one concrete routing exception only. |
| cases | bootstrap | forbidden | A feature cannot import its composition root. |
| cases | app | forbidden | Cases receive page capabilities at their boundary. |
| cases | scene | forbidden | Cases publish values instead of reaching the renderer. |
| scene | bootstrap | forbidden | A feature cannot import its composition root. |
| scene | app | forbidden | Scene receives inputs instead of querying page owners. |
| scene | cases | forbidden | Scene and cases remain isolated peer domains. |
| shared | bootstrap | forbidden | Foundations cannot import their composer. |
| shared | app | forbidden | Foundations cannot import a concrete domain. |
| shared | cases | forbidden | Foundations cannot import a concrete domain. |
| shared | scene | forbidden | Foundations cannot import a concrete domain. |

Imports within a domain name concrete files. Internal `index.ts` barrels are forbidden.

## Exact target tree

### Maintained paths

```text
src/app/chrome/contact-title.ts
src/app/chrome/controller.ts
src/app/chrome/index-reveal.ts
src/app/chrome/menu-field.ts
src/app/chrome/scroll-rail.ts
src/app/chrome/status-decode.ts
src/app/chrome/style.css
src/app/document.css
src/app/footer.css
src/app/journey.css
src/app/reduced-motion.css
src/app/responsive.css
src/app/work/beat-scrub.ts
src/app/work/controller.ts
src/app/work/directory.ts
src/app/work/project-card.ts
src/bootstrap.ts
src/cases/content/controller.ts
src/cases/content/registry.ts
src/cases/content/system-steps.ts
src/cases/controller.ts
src/cases/enhancement/ambient.ts
src/cases/enhancement/controller.ts
src/cases/enhancement/glyph-drain.ts
src/cases/enhancement/media-develop.ts
src/cases/handoff.ts
src/cases/media.ts
src/cases/routing.test.ts
src/cases/routing.ts
src/cases/style.css
src/cases/transition.ts
src/scene/ambient-field.ts
src/scene/constellation/data.ts
src/scene/constellation/geometry.test.ts
src/scene/constellation/geometry.ts
src/scene/diagnostics.ts
src/scene/ending/controller.ts
src/scene/ending/glyph-deer.test.ts
src/scene/ending/glyph-deer.ts
src/scene/ending/state-machine.test.ts
src/scene/ending/state-machine.ts
src/scene/ending/style.css
src/scene/experience.ts
src/scene/intro.ts
src/scene/journey/controller.ts
src/scene/journey/copy-motion.test.ts
src/scene/journey/copy-motion.ts
src/scene/journey/material-instrument.ts
src/scene/journey/webgl-copy.ts
src/scene/machines/constellation.ts
src/scene/machines/contract.ts
src/scene/machines/diffraction.ts
src/scene/machines/reactor.ts
src/scene/machines/relay.ts
src/scene/machines/sample.test.ts
src/scene/machines/sample.ts
src/scene/material-preview.ts
src/scene/scalar-math.ts
src/scene/start.ts
src/scene/style.css
src/scene/thread/atomic-field.ts
src/scene/thread/deer-field.ts
src/scene/thread/geometry.ts
src/scene/thread/layout.test.ts
src/scene/thread/layout.ts
src/scene/thread/organism.ts
src/scene/thread/shaders.ts
src/scene/thread/targets.ts
src/scene/trail/contour-pass.ts
src/scene/trail/mode.test.ts
src/scene/trail/mode.ts
src/scene/trail/pixel-pass.ts
src/shared/case-motion.ts
src/shared/page-scroll.ts
src/shared/portfolio-diagnostics.ts
src/shared/projects.test.ts
src/shared/projects.ts
src/shared/text-motion.ts
src/shared/work-stage.ts
src/styles.css
src/types/troika-three-text.d.ts
tests/e2e/case-studies.spec.ts
tests/e2e/ending.spec.ts
tests/e2e/glyph-contour-visual.spec.ts
tests/e2e/glyph-contour.spec.ts
tests/e2e/hero-intro.spec.ts
tests/e2e/mobile-machine.spec.ts
tests/e2e/regressions.spec.ts
tests/e2e/trail-isolation.spec.ts
tests/e2e/visual-baselines/case-fallback.png
tests/e2e/visual-baselines/ending-fallback.png
tests/e2e/visual-baselines/index-fallback.png
tests/tooling/architecture-document.test.ts
tests/tooling/css-integrity.test.ts
tests/tooling/glyph-contour-contract.test.ts
tests/tooling/implementation-evidence.tsv
tests/tooling/lifecycle-ownership.test.ts
tests/tooling/source-anchor-integrity.test.ts
tests/tooling/spec-coverage.test.ts
tests/tooling/structure.test.ts
tests/tooling/suite-inventory.test.ts
tests/tooling/typescript-programs.test.ts
```

The census contains every regular file under `src/` and `tests/`. Phase 9 must update this section in the same change that adds its final evidence artifacts.

## Contract ownership

`bootstrap.ts` is the only composition root. `app` owns page DOM, while `cases` and `scene` are isolated feature peers. The three aggregate authorities remain `CaseController`, `Experience`, and `ThreadOrganism`.

### Shared runtime allowlist

| File | Consumers | Contract |
| --- | --- | --- |
| case-motion.ts | bootstrap, cases, scene | Atomic discriminated case-to-scene motion. |
| page-scroll.ts | bootstrap, app, scene | Page-scroll engine and control boundary. |
| portfolio-diagnostics.ts | cases, scene | Diagnostic value types and global Window boundary. |
| projects.ts | app, cases, scene | Project catalog and visual-family values. |
| text-motion.ts | app, cases | Decode and glyph-roll motion. |
| work-stage.ts | bootstrap, app, scene | Work-stage measurement and navigation geometry. |

This is a closed application-local allowlist, not a reusable library promise. A seventh runtime file requires the same named contract to have two real domain consumers.

## Lifecycle and cleanup owners

### Lifecycle classes

| Class | Path | Decision |
| --- | --- | --- |
| CaseController | src/cases/controller.ts | Keep facade; retain route/history/focus/open-close/dispose. |
| Experience | src/scene/experience.ts | Keep facade; retain renderer, ordered frame, context and final disposal. |
| ThreadOrganism | src/scene/thread/organism.ts | Keep facade; retain GPU storage/update/disposal. |
| GlyphDrain | src/cases/enhancement/glyph-drain.ts | Keep class and owned canvas cleanup. |
| MaterialInstrument | src/scene/journey/material-instrument.ts | Keep DOM lifecycle class. |
| MenuField | src/app/chrome/menu-field.ts | Keep canvas/listener lifecycle class. |
| EndingStateMachine | src/scene/ending/state-machine.ts | Keep state-machine class and independent instances. |
| CaseAmbient | src/cases/enhancement/ambient.ts | Keep canvas/RAF lifecycle class. |
| PixelTrailPass | src/scene/trail/pixel-pass.ts | Keep terminal, idempotent render-target owner. |
| GlyphContourPass | src/scene/trail/contour-pass.ts | Keep; ShaderPass inheritance is required. |
| WebGLCopy | src/scene/journey/webgl-copy.ts | Keep DOM-to-WebGL text/resource owner. |

### Cleanup ledger

| Owner | Owned cleanup |
| --- | --- |
| bootstrap | Pagehide/pageshow/fallback listeners, watchdog, two startup RAFs, then page-scroll, work, chrome, cases and resolved-scene aggregates. |
| CaseController | Route/focus/open-close transaction; transition, content, media, handoff and enhancement; prepare timer; both token-guarded restoration RAFs. |
| case content | Hunk/orientation/terminus observers and decodes; transferred system-steps then registry, exactly once. |
| case transition | The single open/close/handoff-arrival GSAP timeline and operation token. |
| optional case enhancement | Media observer, paper-edge listeners, ambient, drain, and exclusive media-develop handle with its ResizeObserver and pointer listeners. |
| case media | Native video/audio listeners, playback, timers, RAF and system-map DOM only; no media-develop or fine-pointer-policy ownership. |
| case handoff | Injected wheel/touch/tap listeners, release timer, scramble interval and GSAP tween; CaseController removes the identity-guarded diagnostic adapter. |
| work controller | Work-directory and beat-scrub children plus delegated index/directory listeners. |
| chrome controller | Every decode/reveal/rail/menu/title child, observers, listeners, timers, RAFs and owned DOM baseline restoration. |
| Experience | Frame/context, intro/journey/ending/diagnostics, guarded wolf-settlement frame request, webgl-copy, glyph-deer, ambient, organism, pixel, contour and renderer. |
| intro | Timeline, wheel/touch input and only the conditional page-scroll lock it acquired. |
| journey | Copy DOM, anchors, beat/page state; reset publishes empty pin/page maps and a null work band. |
| ending | Document/footer datasets, --ending-morph, event publication buckets and visibility/state reset. |
| glyph-deer | Guarded pending-to-ready-or-failed callback; Experience owns the resulting frame request. |
| ThreadOrganism | Both target textures, atlas, three geometries, three thread materials, every atomic-orbit geometry/material and every deer geometry/material, exactly once. |

## Verification gates

### Commands

| Gate | Command |
| --- | --- |
| type-and-structure | pnpm check |
| production-build | pnpm build |
| unit | pnpm run test:unit |
| browser | pnpm run test:e2e |
| structure | pnpm run check:structure |
| complete-test | pnpm test |

## Migration boundaries

### Ordered boundaries

| Boundary | Contract |
| --- | --- |
| Phase 1 | Seal TypeScript programs, dual test discovery, counts, CSS hash/screenshots and slow-test budgets. |
| Phase 2 | Correct confirmed runtime, public and gate contracts before structural churn. |
| Phase 3 | Introduce confirmed boundary contracts only, without moving domains. |
| Phase 4 | Pure moves in shared-to-app-to-cases-to-scene order; update imports and live source markers only. |
| Phase 5 | Colocate pure unit suites and move the existing glyph-contour source contract. |
| Phase 6 | Extract stable owners in order: chrome, machine samplers, cases, scene controllers, then thread constructors and pure modules. |
| Phase 7 | Split CSS by immutable source ranges and prove exact hash and visual parity. |
| Phase 8 | Add structure/dead-code enforcement and lifecycle ownership tests after paths settle. |
| Phase 9 | Verify final source anchors and provenance, update architecture, then run the complete sweep. |
| pure move before split | A move changes paths/imports only; responsibility extraction happens after moves are green. |
| CSS migration is separate | CSS byte/order migration is isolated from selector, cascade and ownership modernization. |
| dependency upgrades are separate | Toolchain and rendering upgrades require their own baseline and regression track. |

## Decisions and falsifiers

### Decision records

| Decision | Rule | Falsifier |
| --- | --- | --- |
| shallow domains | Use src/app, src/cases, src/scene and the closed src/shared foundation. | Reconsider only if another topology removes a proven boundary violation without adding reader depth or a generic umbrella. |
| components | A generic root components bucket is forbidden; semantic owner slices win. | A slice-local folder needs at least three cohesive modules with one component meaning and explicit root/input/lifecycle contracts; promotion to shared/components additionally needs a second real domain consumer. |
| libs | No speculative libs or package layer exists. | Add one only for an independently versionable reusable package with consumers outside this application. |
| shared-six | Shared contains exactly six concrete runtime modules. | Add a file only when the same named contract has two real domain consumers. |
| lifecycle classes | Keep all eleven classes and split subordinate work only from the three facades. | A rewrite needs evidence that lifecycle/resource identity disappeared, plus a separate spec and baseline. |
| synchronous transition | Route-critical cases/transition.ts remains synchronous. | Move it only if optional-code failure can no longer endanger navigation, focus or scroll restoration. |
| optional enhancement | Only ambient, drain, paper-edge and media-develop behavior is optional and retryable. | Any design must still leave route/history/readable content/close/focus usable after load or initialization failure. |
| concepts redirect | concepts.html remains a Vite input that preserves query/hash and does not bootstrap the incompatible page. | Remove it only in a separately tested retirement of the public URL and build input. |
| CSS parity | Keep nine ordered byte-equivalent slices. | Stop before browser tests on a hash mismatch; stop on any pixel delta until an explicit behavior correction is approved. |
| app tier | App is the page-DOM tier, bootstrap is composition root, and cases/routing.ts is app's sole cases surface. | Expand only for a concrete consumed capability that preserves one-way dependency authority. |
| e2e naming | Keep Playwright-default tests/e2e/*.spec.ts; .spec is an allowed tooling suffix. | Rename only for a separate convention migration with enough benefit to justify history churn. |
| CSS ownership | Fallback-critical readable page copy belongs to app; decoration driven only by scene state belongs with scene. | Move a style only when its visible-state owner and fallback contract change. |
| stop pure move | Stop if a pure move changes behavior, a mandatory suite disappears or a forbidden import is required. | Resume only after restoring the behavior, suite or allowed dependency graph; never destructively roll back the dirty tree. |
| stop domain spike | Retain the old umbrella if the spike needs more than six shared contracts, creates cases-to-scene coupling, moves aggregate disposal, or increases reader load without removing a violation. | Proceed only when the shallow tree satisfies every stated bound. |
| stop split | A child cannot own route/history/focus, renderer/context/final GPU disposal, sibling DOM, or asymmetric cleanup. | Split only when explicit inputs and symmetric lifecycle preserve timing and parent authority. |
| stop CSS | Hash mismatch stops before browser testing; unexplained non-zero pixel diff stops the phase. | Continue only after exact parity or an explicitly approved correction is recorded. |
| stop class rewrite | Do not replace a class with a factory in this migration. | Reconsider with new evidence that lifecycle/resource identity disappeared and a separate baseline. |
| stop components | Touching DOM does not justify components and a second consumer must not be manufactured. | Apply the three-file single-meaning and real-second-consumer thresholds when they arise naturally. |
| post-spec ports | Four recorded implementation deviations extend the spec's verbatim contracts: CaseEnhancementTargets.mediaCaption, CaseMediaHandle.pause() for the close-time media pause, content moveFocus ports that keep focus writes controller-owned, and the scene cancellation ports cancelPendingWebGLExperience and setExperienceStartSignal. | Remove or extend a recorded port only with an updated contract test and a dated entry here; an unrecorded public-surface change is a gate failure. |

## Dependency upgrades

The registry versions below are evidence captured on 2026-07-18, not live-current claims. This migration keeps manifest and resolved versions pinned; each upgrade gets a separate baseline.

### Separate tracks

| Tool | Manifest | Resolved | Captured current | Track |
| --- | --- | --- | --- | --- |
| TypeScript | ^5.8.3 | 5.9.3 | 7.0.2 | Separate native-compiler migration. |
| Vite | ^7.0.3 | 7.3.6 | 8.1.5 | Separate bundler migration. |
| Three.js | ^0.178.0 | 0.178.0 | 0.185.1 | Separate rendering regression track. |
| Playwright | 1.60.0 | 1.60.0 | 1.61.1 | Separate runner upgrade. |
| Vitest | ^4.1.10 | 4.1.10 | 4.1.10 | Already current at capture. |
