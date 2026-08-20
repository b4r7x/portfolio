# Portfolio architecture

This document is the maintained ownership contract for the application. Its tables and path census are validated mechanically by `testing/tooling/architecture-document.test.ts`.

## Dependency direction

### Import matrix

| From | To | Status | Constraint |
| --- | --- | --- | --- |
| bootstrap | app | allowed | Composition root wires page UI. |
| bootstrap | cases | allowed | Composition root wires case routing and lifecycle. |
| bootstrap | scene | allowed | Composition root starts the optional scene. |
| bootstrap | shared | allowed | Composition root consumes application foundations. |
| app | shared | allowed | Page UI consumes application foundations. |
| cases | shared | allowed | Case behavior consumes application foundations. |
| scene | shared | allowed | Scene behavior consumes application foundations. |
| shared | external only | allowed | Shared modules may use platform and package APIs, never concrete domains. |
| app | bootstrap | forbidden | Bootstrap is the composition root, not a service. |
| app | scene | forbidden | Page UI cannot own or reach renderer behavior. |
| app | cases | forbidden | App consumes shared case seams instead of importing case modules. |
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
src/app/chrome/cleanup.ts
src/app/chrome/contact-title.ts
src/app/chrome/controller.test.ts
src/app/chrome/controller.ts
src/app/chrome/controller/atomicity.test.ts
src/app/chrome/controller/case-scroll.ts
src/app/chrome/controller/ending-footer.test.ts
src/app/chrome/controller/ending-footer.ts
src/app/chrome/controller/hash-navigation.ts
src/app/chrome/controller/index-menu.ts
src/app/chrome/controller/journey-state.ts
src/app/chrome/controller/progress.ts
src/app/chrome/controller/section-rail.test.ts
src/app/chrome/controller/section-rail.ts
src/app/chrome/header.css
src/app/chrome/index-reveal.test.ts
src/app/chrome/index-reveal.ts
src/app/chrome/index.css
src/app/chrome/menu-field.test.ts
src/app/chrome/menu-field.ts
src/app/chrome/scroll-rail.ts
src/app/chrome/section-rail.css
src/app/chrome/status-decode.ts
src/app/chrome/style.css
src/app/document.css
src/app/footer.css
src/app/journey.css
src/app/journey/base.css
src/app/journey/chapter-copy.css
src/app/journey/contact.css
src/app/journey/glyph-title.css
src/app/journey/hero.css
src/app/journey/work-actions.css
src/app/journey/work.css
src/app/reduced-motion.css
src/app/responsive.css
src/app/responsive/cases.css
src/app/responsive/chrome.css
src/app/responsive/contact.css
src/app/responsive/ending-footer.css
src/app/responsive/journey.css
src/app/responsive/work.css
src/app/work/beat-scrub.ts
src/app/work/controller.ts
src/app/work/directory.test.ts
src/app/work/directory.ts
src/app/work/heading.ts
src/app/work/project-card.ts
src/bootstrap.ts
src/bootstrap/baseline.ts
src/bootstrap/case-loader.ts
src/bootstrap/fallback.ts
src/cases/content/controller.ts
src/cases/content/rail.test.ts
src/cases/content/rail.ts
src/cases/content/registry.test.ts
src/cases/content/registry.ts
src/cases/content/system-steps.ts
src/cases/controller.ts
src/cases/controller/children.ts
src/cases/controller/construction.ts
src/cases/controller/diagnostics.ts
src/cases/controller/enhancement-lifecycle.ts
src/cases/controller/enhancement.ts
src/cases/controller/handoff-settlement.ts
src/cases/controller/initial-route.ts
src/cases/controller/input.ts
src/cases/controller/listeners.ts
src/cases/controller/location-restoration.ts
src/cases/controller/motion.ts
src/cases/controller/presentation.ts
src/cases/controller/project-presentation.ts
src/cases/controller/route.ts
src/cases/controller/runtime.ts
src/cases/controller/shell.ts
src/cases/controller/title.ts
src/cases/controller/transition-request.ts
src/cases/controller/view.ts
src/cases/enhancement/ambient.test.ts
src/cases/enhancement/ambient.ts
src/cases/enhancement/contract.ts
src/cases/enhancement/controller.test.ts
src/cases/enhancement/controller.ts
src/cases/enhancement/glyph-drain.ts
src/cases/enhancement/glyph-drain/glyph-material.ts
src/cases/enhancement/glyph-drain/paper-edge.ts
src/cases/enhancement/media-develop.test.ts
src/cases/enhancement/media-develop.ts
src/cases/enhancement/media-develop/gl.ts
src/cases/enhancement/media-develop/interaction.ts
src/cases/enhancement/media-develop/resources.ts
src/cases/enhancement/media-develop/shaders.ts
src/cases/enhancement/media-lifecycle.test.ts
src/cases/enhancement/media-lifecycle.ts
src/cases/handoff.test.ts
src/cases/handoff.ts
src/cases/media.test.ts
src/cases/media.ts
src/cases/media/controller.test.ts
src/cases/media/controller.ts
src/cases/media/svg-trace.ts
src/cases/media/video.ts
src/cases/routing.test.ts
src/cases/routing.ts
src/cases/style.css
src/cases/style/closing.css
src/cases/style/closing/footer.css
src/cases/style/closing/paper.css
src/cases/style/media.css
src/cases/style/press.css
src/cases/style/registry.css
src/cases/style/responsive.css
src/cases/style/shell.css
src/cases/style/shell/frame.css
src/cases/style/shell/hero.css
src/cases/style/shell/rail.css
src/cases/style/shutter.css
src/cases/style/system.css
src/cases/transition.ts
src/cases/transition/arrival.ts
src/cases/transition/blades.ts
src/cases/transition/close.ts
src/cases/transition/flight.ts
src/cases/transition/open.ts
src/cases/transition/press.ts
src/cases/transition/request.ts
src/cases/transition/shutter.ts
src/scene/ambient-field.test.ts
src/scene/ambient-field.ts
src/scene/constellation/data.ts
src/scene/constellation/dock.ts
src/scene/constellation/geometry.test.ts
src/scene/constellation/geometry.ts
src/scene/constellation/labels.ts
src/scene/construction.ts
src/scene/deterministic-hash.test.ts
src/scene/deterministic-hash.ts
src/scene/diagnostics.ts
src/scene/ending/controller.ts
src/scene/ending/glyph-deer.test.ts
src/scene/ending/glyph-deer.ts
src/scene/ending/glyph-deer/atlas.ts
src/scene/ending/glyph-deer/fragment-shader.ts
src/scene/ending/glyph-deer/mesh.test.ts
src/scene/ending/glyph-deer/mesh.ts
src/scene/ending/glyph-deer/shader.ts
src/scene/ending/glyph-deer/wolf-targets.test.ts
src/scene/ending/glyph-deer/wolf-targets.ts
src/scene/ending/state-machine.test.ts
src/scene/ending/state-machine.ts
src/scene/ending/style.css
src/scene/experience.ts
src/scene/experience/case-motion.ts
src/scene/experience/diagnostics.ts
src/scene/experience/disposal-plan.ts
src/scene/experience/ending-choreography.ts
src/scene/experience/events.ts
src/scene/experience/frame-publication.test.ts
src/scene/experience/frame-publication.ts
src/scene/experience/intro-runtime.ts
src/scene/experience/layout.ts
src/scene/experience/marker-restore.ts
src/scene/experience/render-context.ts
src/scene/experience/scroll-lease.ts
src/scene/experience/scroll-state.ts
src/scene/experience/startup.ts
src/scene/experience/trail-state.ts
src/scene/experience/viewport.ts
src/scene/experience/webgl-copy-preparation.test.ts
src/scene/experience/webgl-copy-preparation.ts
src/scene/intro.test.ts
src/scene/intro.ts
src/scene/journey/controller.test.ts
src/scene/journey/controller.ts
src/scene/journey/copy-motion.test.ts
src/scene/journey/copy-motion.ts
src/scene/journey/material-instrument.test.ts
src/scene/journey/material-instrument.ts
src/scene/journey/webgl-copy.test.ts
src/scene/journey/webgl-copy.ts
src/scene/machines/constellation-visual.test.ts
src/scene/machines/constellation.test.ts
src/scene/machines/constellation.ts
src/scene/machines/contract.test.ts
src/scene/machines/contract.ts
src/scene/machines/diffraction.ts
src/scene/machines/reactor.ts
src/scene/machines/relay-layout.ts
src/scene/machines/relay.ts
src/scene/machines/sample-primitives.ts
src/scene/machines/sample.test.ts
src/scene/machines/sample.ts
src/scene/machines/sedno.ts
src/scene/machines/wire-scales.ts
src/scene/scalar-math.ts
src/scene/start.ts
src/scene/style.css
src/scene/thread/atomic-field.ts
src/scene/thread/deer-field.ts
src/scene/thread/geometry.test.ts
src/scene/thread/geometry.ts
src/scene/thread/layout.test.ts
src/scene/thread/layout.ts
src/scene/thread/machine-state.ts
src/scene/thread/organism.ts
src/scene/thread/organism/field-animation.ts
src/scene/thread/organism/frame-resolution.test.ts
src/scene/thread/organism/frame-resolution.ts
src/scene/thread/organism/geometry-bounds.ts
src/scene/thread/organism/material-transition.ts
src/scene/thread/organism/mobile-docking.test.ts
src/scene/thread/organism/mobile-docking.ts
src/scene/thread/organism/placement.test.ts
src/scene/thread/organism/placement.ts
src/scene/thread/organism/pose-resolver.ts
src/scene/thread/organism/presentation.ts
src/scene/thread/organism/resource-construction.ts
src/scene/thread/organism/state-catalog.ts
src/scene/thread/organism/transition-resolution.test.ts
src/scene/thread/organism/transition-resolution.ts
src/scene/thread/shaders.ts
src/scene/thread/targets.test.ts
src/scene/thread/targets.ts
src/scene/thread/visual-state-manifest.ts
src/scene/trail/contour-material.ts
src/scene/trail/contour-pass.test.ts
src/scene/trail/contour-pass.ts
src/scene/trail/mode.test.ts
src/scene/trail/mode.ts
src/scene/trail/pixel-material.ts
src/scene/trail/pixel-pass.test.ts
src/scene/trail/pixel-pass.ts
src/scene/trail/pixel-pool.ts
src/shared/case-motion.ts
src/shared/case-route.ts
src/shared/deterministic-random.test.ts
src/shared/deterministic-random.ts
src/shared/material-preview.test.ts
src/shared/material-preview.ts
src/shared/page-scroll.test.ts
src/shared/page-scroll.ts
src/shared/portfolio-diagnostics.ts
src/shared/projects.test.ts
src/shared/projects.ts
src/shared/projects/agent-skills.ts
src/shared/projects/assets.ts
src/shared/projects/diffgazer.ts
src/shared/projects/model.ts
src/shared/projects/nuke-skills.ts
src/shared/projects/sedno.ts
src/shared/projects/splitbrief.ts
src/shared/text-motion.test.ts
src/shared/text-motion.ts
src/shared/work-stage.ts
src/styles.css
src/types/troika-three-text.d.ts
testing/e2e/case-studies/content.spec.ts
testing/e2e/case-studies/enhancement-loading.spec.ts
testing/e2e/case-studies/enhancement.spec.ts
testing/e2e/case-studies/focus-dialog.spec.ts
testing/e2e/case-studies/handoff.spec.ts
testing/e2e/case-studies/media-history.spec.ts
testing/e2e/case-studies/mobile-steppers.spec.ts
testing/e2e/case-studies/navigation.spec.ts
testing/e2e/case-studies/rail.spec.ts
testing/e2e/case-studies/scene-motion.spec.ts
testing/e2e/chrome-interactions.spec.ts
testing/e2e/ending/footer-accessibility.spec.ts
testing/e2e/ending/footer-visual.spec.ts
testing/e2e/ending/mobile-scene-band.spec.ts
testing/e2e/ending/reduced-motion.spec.ts
testing/e2e/ending/resilience.spec.ts
testing/e2e/ending/scroll-flow.spec.ts
testing/e2e/ending/scroll-helpers.ts
testing/e2e/glyph-contour-visual/capture.spec.ts
testing/e2e/glyph-contour-visual/journey.spec.ts
testing/e2e/glyph-contour-visual/metrics-helpers.ts
testing/e2e/glyph-contour-visual/metrics.spec.ts
testing/e2e/glyph-contour/copy.spec.ts
testing/e2e/glyph-contour/diagnostics.spec.ts
testing/e2e/glyph-contour/footer-canvas.spec.ts
testing/e2e/glyph-contour/journey.spec.ts
testing/e2e/glyph-contour/mobile-clearance.spec.ts
testing/e2e/glyph-contour/mobile-morph.spec.ts
testing/e2e/glyph-contour/pixels.spec.ts
testing/e2e/glyph-contour/resources.spec.ts
testing/e2e/helpers/experience.ts
testing/e2e/helpers/glyph-contour.ts
testing/e2e/helpers/screenshot.ts
testing/e2e/hero-intro.spec.ts
testing/e2e/index-closing-frame.png
testing/e2e/mobile-machine/canvas-ink.ts
testing/e2e/mobile-machine/case.spec.ts
testing/e2e/mobile-machine/journey.spec.ts
testing/e2e/mobile-machine/slots.spec.ts
testing/e2e/mobile-machine/work.spec.ts
testing/e2e/regressions/a11y-routing.spec.ts
testing/e2e/regressions/application-ownership.spec.ts
testing/e2e/regressions/case-controller-lifecycle.spec.ts
testing/e2e/regressions/fallback.spec.ts
testing/e2e/regressions/lifecycle-helpers.ts
testing/e2e/regressions/lifecycle.spec.ts
testing/e2e/regressions/work-stage.spec.ts
testing/e2e/trail-isolation/journey.spec.ts
testing/e2e/trail-isolation/release.spec.ts
testing/e2e/trail-isolation/visual-analysis.ts
testing/e2e/trail-isolation/visual-support.ts
testing/e2e/trail-isolation/visual.spec.ts
testing/e2e/visual-baselines/case-fallback.png
testing/e2e/visual-baselines/ending-fallback.png
testing/e2e/visual-baselines/index-fallback.png
testing/e2e/work-interactions.spec.ts
testing/tooling/architecture-document.test.ts
testing/tooling/check-test-discovery.mjs
testing/tooling/css-integrity.test.ts
testing/tooling/fixtures/css-integrity/imported.css
testing/tooling/fixtures/css-integrity/root.css
testing/tooling/glyph-contour-contract.test.ts
testing/tooling/implementation-evidence.tsv
testing/tooling/lifecycle-ownership/app.test.ts
testing/tooling/lifecycle-ownership/case-cleanup.test.ts
testing/tooling/lifecycle-ownership/case-contracts.test.ts
testing/tooling/lifecycle-ownership/cleanup-ledger.test.ts
testing/tooling/lifecycle-ownership/contracts.ts
testing/tooling/lifecycle-ownership/diagnostics.test.ts
testing/tooling/lifecycle-ownership/ending.test.ts
testing/tooling/lifecycle-ownership/graphics.test.ts
testing/tooling/lifecycle-ownership/inventory.test.ts
testing/tooling/lifecycle-ownership/module-source.ts
testing/tooling/lifecycle-ownership/scene.test.ts
testing/tooling/lifecycle-ownership/source.ts
testing/tooling/source-anchor-integrity.test.ts
testing/tooling/spec-coverage.test.ts
testing/tooling/structure/dependency-direction.test.ts
testing/tooling/structure/fixture.ts
testing/tooling/structure/path-conventions.test.ts
testing/tooling/structure/public-contracts.test.ts
testing/tooling/suite-inventory.test.ts
testing/tooling/typescript-programs.test.ts
```

The census contains every regular file under `src/` and `testing/`. Phase 9 must update this section in the same change that adds its final evidence artifacts.

## Contract ownership

`bootstrap.ts` is the only composition root. `app` owns page DOM, while `cases` and `scene` are isolated feature peers. The three aggregate authorities remain `CaseController`, `Experience`, and `ThreadOrganism`.

### Shared runtime allowlist

| File | Consumers | Contract |
| --- | --- | --- |
| case-motion.ts | bootstrap, cases, scene | Atomic discriminated case-to-scene motion. |
| case-route.ts | app, cases, scene | Case-URL builder, deep-linked-project parser and unmodified-primary-click predicate. |
| deterministic-random.ts | app, cases, scene | Seeded mulberry32 stream for deterministic fields. |
| material-preview.ts | app, scene | Material-preview mode values and event-boundary guard. |
| page-scroll.ts | bootstrap, app, scene | Page-scroll engine and control boundary. |
| portfolio-diagnostics.ts | cases, scene | Diagnostic value types and global Window boundary. |
| projects.ts | app, cases, scene | Project catalog and visual-family values. |
| text-motion.ts | app, cases | Decode and glyph-roll motion. |
| work-stage.ts | bootstrap, app, scene | Work-stage measurement and navigation geometry. |

This is a closed application-local allowlist, not a reusable library promise. A tenth runtime file requires the same named contract to have two real domain consumers.

## Lifecycle and cleanup owners

### Lifecycle classes

| Class | Path | Decision |
| --- | --- | --- |
| CaseController | src/cases/controller.ts | Keep facade; retain route/history/focus/open-close/dispose. |
| Experience | src/scene/experience.ts | Keep facade; retain renderer, ordered frame, context and final disposal. |
| ThreadOrganism | src/scene/thread/organism.ts | Keep facade; retain GPU storage/update/disposal. |
| GlyphDrain | src/cases/enhancement/glyph-drain/glyph-material.ts | Keep class and owned canvas cleanup. |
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
| CaseController | Route/focus/open-close transaction; transition, content, media, handoff, enhancement and input; both token-guarded restoration RAFs. |
| case content | Hunk/orientation observers, the rail-arrival terminus latch, and decodes; transferred system-steps then registry, exactly once. |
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

### CSS integrity

`testing/tooling/css-integrity.test.ts` resolves `src/styles.css` transitively in manifest import order, concatenates each contributing leaf (and any facade bytes that are not pure `@import` forwarding), and compares a SHA-256 digest of that flattened stream. The gate rejects missing imports, cycles, unsupported import forms, manifest drift, and segment-order drift against the maintained path list. `testing/tooling/fixtures/css-integrity/` holds a mixed `@import` plus local-rule fixture used to prove both imported and root-local bytes affect the digest.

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
| shared-nine | Shared contains exactly nine concrete runtime modules. | Add a file only when the same named contract has two real domain consumers. |
| lifecycle classes | Keep all eleven classes and split subordinate work only from the three facades. | A rewrite needs evidence that lifecycle/resource identity disappeared, plus a separate spec and baseline. |
| synchronous transition | Route-critical cases/transition.ts remains synchronous. | Move it only if optional-code failure can no longer endanger navigation, focus or scroll restoration. |
| optional enhancement | Only ambient, paper-edge and media-develop behavior is optional and retryable. | Any design must still leave route/history/readable content/close/focus usable after load or initialization failure. |
| concepts redirect | concepts.html remains a Vite input that preserves query/hash and does not bootstrap the incompatible page. | Remove it only in a separately tested retirement of the public URL and build input. |
| CSS parity | Keep nine ordered byte-equivalent slices. | Stop before browser tests on a hash mismatch; stop on any pixel delta until an explicit behavior correction is approved. |
| app tier | App is the page-DOM tier and bootstrap is the composition root; app reaches case behavior only through shared seams such as case-route.ts. | Expand only for a concrete consumed capability that preserves one-way dependency authority. |
| e2e naming | Keep Playwright-default testing/e2e/*.spec.ts; .spec is an allowed tooling suffix. | Rename only for a separate convention migration with enough benefit to justify history churn. |
| CSS ownership | Fallback-critical readable page copy belongs to app; decoration driven only by scene state belongs with scene. | Move a style only when its visible-state owner and fallback contract change. |
| stop pure move | Stop if a pure move changes behavior, a mandatory suite disappears or a forbidden import is required. | Resume only after restoring the behavior, suite or allowed dependency graph; never destructively roll back the dirty tree. |
| stop domain spike | Retain the old umbrella if the spike needs more than six shared contracts, creates cases-to-scene coupling, moves aggregate disposal, or increases reader load without removing a violation. | Proceed only when the shallow tree satisfies every stated bound. |
| stop split | A child cannot own route/history/focus, renderer/context/final GPU disposal, sibling DOM, or asymmetric cleanup. | Split only when explicit inputs and symmetric lifecycle preserve timing and parent authority. |
| stop CSS | Hash mismatch stops before browser testing; unexplained non-zero pixel diff stops the phase. | Continue only after exact parity or an explicitly approved correction is recorded. |
| stop class rewrite | Do not replace a class with a factory in this migration. | Reconsider with new evidence that lifecycle/resource identity disappeared and a separate baseline. |
| stop components | Touching DOM does not justify components and a second consumer must not be manufactured. | Apply the three-file single-meaning and real-second-consumer thresholds when they arise naturally. |
| post-spec ports | Five recorded implementation deviations extend the spec's verbatim contracts: CaseEnhancementTargets.mediaCaption, CaseMediaHandle.pause() for the close-time media pause, content moveFocus ports that keep focus writes controller-owned, the scene cancellation ports cancelPendingWebGLExperience and setExperienceStartSignal, and SceneHandle.ownsIntroScrollLock() for bootstrap's live startup-lock handover. | Remove or extend a recorded port only with an updated contract test and a dated entry here; an unrecorded public-surface change is a gate failure. |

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
