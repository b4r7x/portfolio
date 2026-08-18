import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, test } from "vitest";

const repositoryRoot = resolve(process.cwd());
const architecture = readFileSync(join(repositoryRoot, "docs/architecture.md"), "utf8");

const headings = [
  "Dependency direction",
  "Exact target tree",
  "Contract ownership",
  "Lifecycle and cleanup owners",
  "Verification gates",
  "Migration boundaries",
  "Decisions and falsifiers",
  "Dependency upgrades",
] as const;

function section(name: typeof headings[number]): string {
  const startToken = `## ${name}`;
  const start = architecture.indexOf(startToken);
  if (start < 0) throw new Error(`Missing architecture section: ${name}`);
  const end = architecture.indexOf("\n## ", start + startToken.length);
  return architecture.slice(start, end < 0 ? architecture.length : end);
}

function table(name: typeof headings[number], subheading: string): string[][] {
  const body = section(name);
  const startToken = `### ${subheading}`;
  const start = body.indexOf(startToken);
  if (start < 0) throw new Error(`Missing architecture table: ${subheading}`);
  const end = body.indexOf("\n### ", start + startToken.length);
  return body
    .slice(start + startToken.length, end < 0 ? body.length : end)
    .split("\n")
    .filter((line) => line.startsWith("|") && !/^\|\s*-+/u.test(line))
    .map((line) => line.slice(1, -1).split("|").map((cell) => cell.trim()))
    .slice(1);
}

function maintainedFiles(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = join(path, entry.name);
    if (entry.isDirectory()) return maintainedFiles(absolutePath);
    return entry.isFile()
      ? [relative(repositoryRoot, absolutePath).replaceAll("\\", "/")]
      : [];
  });
}

function documentedPaths(): string[] {
  const match = /### Maintained paths\s+```text\n([\s\S]*?)\n```/u.exec(
    section("Exact target tree"),
  );
  if (match?.[1] === undefined) throw new Error("Missing maintained path census");
  return match[1].split("\n").filter(Boolean);
}

const importMatrix = [
  ["bootstrap", "app", "allowed", "Composition root wires page UI."],
  ["bootstrap", "cases", "allowed", "Composition root wires case routing and lifecycle."],
  ["bootstrap", "scene", "allowed", "Composition root starts the optional scene."],
  ["bootstrap", "shared", "allowed", "Composition root consumes application foundations."],
  ["app", "shared", "allowed", "Page UI consumes application foundations."],
  ["cases", "shared", "allowed", "Case behavior consumes application foundations."],
  ["scene", "shared", "allowed", "Scene behavior consumes application foundations."],
  ["shared", "external only", "allowed", "Shared modules may use platform and package APIs, never concrete domains."],
  ["app", "bootstrap", "forbidden", "Bootstrap is the composition root, not a service."],
  ["app", "scene", "forbidden", "Page UI cannot own or reach renderer behavior."],
  ["app", "cases", "forbidden", "App consumes shared case seams instead of importing case modules."],
  ["cases", "bootstrap", "forbidden", "A feature cannot import its composition root."],
  ["cases", "app", "forbidden", "Cases receive page capabilities at their boundary."],
  ["cases", "scene", "forbidden", "Cases publish values instead of reaching the renderer."],
  ["scene", "bootstrap", "forbidden", "A feature cannot import its composition root."],
  ["scene", "app", "forbidden", "Scene receives inputs instead of querying page owners."],
  ["scene", "cases", "forbidden", "Scene and cases remain isolated peer domains."],
  ["shared", "bootstrap", "forbidden", "Foundations cannot import their composer."],
  ["shared", "app", "forbidden", "Foundations cannot import a concrete domain."],
  ["shared", "cases", "forbidden", "Foundations cannot import a concrete domain."],
  ["shared", "scene", "forbidden", "Foundations cannot import a concrete domain."],
] as const;

const sharedRuntime = [
  ["case-motion.ts", "bootstrap, cases, scene", "Atomic discriminated case-to-scene motion."],
  ["case-route.ts", "app, cases, scene", "Case-URL builder, deep-linked-project parser and unmodified-primary-click predicate."],
  ["deterministic-random.ts", "app, cases, scene", "Seeded mulberry32 stream for deterministic fields."],
  ["material-preview.ts", "app, scene", "Material-preview mode values and event-boundary guard."],
  ["page-scroll.ts", "bootstrap, app, scene", "Page-scroll engine and control boundary."],
  ["portfolio-diagnostics.ts", "cases, scene", "Diagnostic value types and global Window boundary."],
  ["projects.ts", "app, cases, scene", "Project catalog and visual-family values."],
  ["text-motion.ts", "app, cases", "Decode and glyph-roll motion."],
  ["work-stage.ts", "bootstrap, app, scene", "Work-stage measurement and navigation geometry."],
] as const;

const lifecycleClasses = [
  ["CaseController", "src/cases/controller.ts", "Keep facade; retain route/history/focus/open-close/dispose."],
  ["Experience", "src/scene/experience.ts", "Keep facade; retain renderer, ordered frame, context and final disposal."],
  ["ThreadOrganism", "src/scene/thread/organism.ts", "Keep facade; retain GPU storage/update/disposal."],
  ["GlyphDrain", "src/cases/enhancement/glyph-drain/glyph-material.ts", "Keep class and owned canvas cleanup."],
  ["MaterialInstrument", "src/scene/journey/material-instrument.ts", "Keep DOM lifecycle class."],
  ["MenuField", "src/app/chrome/menu-field.ts", "Keep canvas/listener lifecycle class."],
  ["EndingStateMachine", "src/scene/ending/state-machine.ts", "Keep state-machine class and independent instances."],
  ["CaseAmbient", "src/cases/enhancement/ambient.ts", "Keep canvas/RAF lifecycle class."],
  ["PixelTrailPass", "src/scene/trail/pixel-pass.ts", "Keep terminal, idempotent render-target owner."],
  ["GlyphContourPass", "src/scene/trail/contour-pass.ts", "Keep; ShaderPass inheritance is required."],
  ["WebGLCopy", "src/scene/journey/webgl-copy.ts", "Keep DOM-to-WebGL text/resource owner."],
] as const;

const cleanupOwners = [
  ["bootstrap", "Pagehide/pageshow/fallback listeners, watchdog, two startup RAFs, then page-scroll, work, chrome, cases and resolved-scene aggregates."],
  ["CaseController", "Route/focus/open-close transaction; transition, content, media, handoff, enhancement and input; both token-guarded restoration RAFs."],
  ["case content", "Hunk/orientation observers, the rail-arrival terminus latch, and decodes; transferred system-steps then registry, exactly once."],
  ["case transition", "The single open/close/handoff-arrival GSAP timeline and operation token."],
  ["optional case enhancement", "Media observer, paper-edge listeners, ambient, drain, and exclusive media-develop handle with its ResizeObserver and pointer listeners."],
  ["case media", "Native video/audio listeners, playback, timers, RAF and system-map DOM only; no media-develop or fine-pointer-policy ownership."],
  ["case handoff", "Injected wheel/touch/tap listeners, release timer, scramble interval and GSAP tween; CaseController removes the identity-guarded diagnostic adapter."],
  ["work controller", "Work-directory and beat-scrub children plus delegated index/directory listeners."],
  ["chrome controller", "Every decode/reveal/rail/menu/title child, observers, listeners, timers, RAFs and owned DOM baseline restoration."],
  ["Experience", "Frame/context, intro/journey/ending/diagnostics, guarded wolf-settlement frame request, webgl-copy, glyph-deer, ambient, organism, pixel, contour and renderer."],
  ["intro", "Timeline, wheel/touch input and only the conditional page-scroll lock it acquired."],
  ["journey", "Copy DOM, anchors, beat/page state; reset publishes empty pin/page maps and a null work band."],
  ["ending", "Document/footer datasets, --ending-morph, event publication buckets and visibility/state reset."],
  ["glyph-deer", "Guarded pending-to-ready-or-failed callback; Experience owns the resulting frame request."],
  ["ThreadOrganism", "Both target textures, atlas, three geometries, three thread materials, every atomic-orbit geometry/material and every deer geometry/material, exactly once."],
] as const;

const gates = [
  ["type-and-structure", "pnpm check"],
  ["production-build", "pnpm build"],
  ["unit", "pnpm run test:unit"],
  ["browser", "pnpm run test:e2e"],
  ["structure", "pnpm run check:structure"],
  ["complete-test", "pnpm test"],
] as const;

const boundaries = [
  ["Phase 1", "Seal TypeScript programs, dual test discovery, counts, CSS hash/screenshots and slow-test budgets."],
  ["Phase 2", "Correct confirmed runtime, public and gate contracts before structural churn."],
  ["Phase 3", "Introduce confirmed boundary contracts only, without moving domains."],
  ["Phase 4", "Pure moves in shared-to-app-to-cases-to-scene order; update imports and live source markers only."],
  ["Phase 5", "Colocate pure unit suites and move the existing glyph-contour source contract."],
  ["Phase 6", "Extract stable owners in order: chrome, machine samplers, cases, scene controllers, then thread constructors and pure modules."],
  ["Phase 7", "Split CSS by immutable source ranges and prove exact hash and visual parity."],
  ["Phase 8", "Add structure/dead-code enforcement and lifecycle ownership tests after paths settle."],
  ["Phase 9", "Verify final source anchors and provenance, update architecture, then run the complete sweep."],
  ["pure move before split", "A move changes paths/imports only; responsibility extraction happens after moves are green."],
  ["CSS migration is separate", "CSS byte/order migration is isolated from selector, cascade and ownership modernization."],
  ["dependency upgrades are separate", "Toolchain and rendering upgrades require their own baseline and regression track."],
] as const;

const decisions = [
  ["shallow domains", "Use src/app, src/cases, src/scene and the closed src/shared foundation.", "Reconsider only if another topology removes a proven boundary violation without adding reader depth or a generic umbrella."],
  ["components", "A generic root components bucket is forbidden; semantic owner slices win.", "A slice-local folder needs at least three cohesive modules with one component meaning and explicit root/input/lifecycle contracts; promotion to shared/components additionally needs a second real domain consumer."],
  ["libs", "No speculative libs or package layer exists.", "Add one only for an independently versionable reusable package with consumers outside this application."],
  ["shared-nine", "Shared contains exactly nine concrete runtime modules.", "Add a file only when the same named contract has two real domain consumers."],
  ["lifecycle classes", "Keep all eleven classes and split subordinate work only from the three facades.", "A rewrite needs evidence that lifecycle/resource identity disappeared, plus a separate spec and baseline."],
  ["synchronous transition", "Route-critical cases/transition.ts remains synchronous.", "Move it only if optional-code failure can no longer endanger navigation, focus or scroll restoration."],
  ["optional enhancement", "Only ambient, paper-edge and media-develop behavior is optional and retryable.", "Any design must still leave route/history/readable content/close/focus usable after load or initialization failure."],
  ["concepts redirect", "concepts.html remains a Vite input that preserves query/hash and does not bootstrap the incompatible page.", "Remove it only in a separately tested retirement of the public URL and build input."],
  ["CSS parity", "Keep nine ordered byte-equivalent slices.", "Stop before browser tests on a hash mismatch; stop on any pixel delta until an explicit behavior correction is approved."],
  ["app tier", "App is the page-DOM tier and bootstrap is the composition root; app reaches case behavior only through shared seams such as case-route.ts.", "Expand only for a concrete consumed capability that preserves one-way dependency authority."],
  ["e2e naming", "Keep Playwright-default testing/e2e/*.spec.ts; .spec is an allowed tooling suffix.", "Rename only for a separate convention migration with enough benefit to justify history churn."],
  ["CSS ownership", "Fallback-critical readable page copy belongs to app; decoration driven only by scene state belongs with scene.", "Move a style only when its visible-state owner and fallback contract change."],
  ["stop pure move", "Stop if a pure move changes behavior, a mandatory suite disappears or a forbidden import is required.", "Resume only after restoring the behavior, suite or allowed dependency graph; never destructively roll back the dirty tree."],
  ["stop domain spike", "Retain the old umbrella if the spike needs more than six shared contracts, creates cases-to-scene coupling, moves aggregate disposal, or increases reader load without removing a violation.", "Proceed only when the shallow tree satisfies every stated bound."],
  ["stop split", "A child cannot own route/history/focus, renderer/context/final GPU disposal, sibling DOM, or asymmetric cleanup.", "Split only when explicit inputs and symmetric lifecycle preserve timing and parent authority."],
  ["stop CSS", "Hash mismatch stops before browser testing; unexplained non-zero pixel diff stops the phase.", "Continue only after exact parity or an explicitly approved correction is recorded."],
  ["stop class rewrite", "Do not replace a class with a factory in this migration.", "Reconsider with new evidence that lifecycle/resource identity disappeared and a separate baseline."],
  ["stop components", "Touching DOM does not justify components and a second consumer must not be manufactured.", "Apply the three-file single-meaning and real-second-consumer thresholds when they arise naturally."],
  ["post-spec ports", "Five recorded implementation deviations extend the spec's verbatim contracts: CaseEnhancementTargets.mediaCaption, CaseMediaHandle.pause() for the close-time media pause, content moveFocus ports that keep focus writes controller-owned, the scene cancellation ports cancelPendingWebGLExperience and setExperienceStartSignal, and SceneHandle.ownsIntroScrollLock() for bootstrap's live startup-lock handover.", "Remove or extend a recorded port only with an updated contract test and a dated entry here; an unrecorded public-surface change is a gate failure."],
] as const;

const upgrades = [
  ["TypeScript", "^5.8.3", "5.9.3", "7.0.2", "Separate native-compiler migration."],
  ["Vite", "^7.0.3", "7.3.6", "8.1.5", "Separate bundler migration."],
  ["Three.js", "^0.178.0", "0.178.0", "0.185.1", "Separate rendering regression track."],
  ["Playwright", "1.60.0", "1.60.0", "1.61.1", "Separate runner upgrade."],
  ["Vitest", "^4.1.10", "4.1.10", "4.1.10", "Already current at capture."],
] as const;

describe("architecture document contract", () => {
  test("architecture document enumerates exact target paths", () => {
    expect(Array.from(architecture.matchAll(/^## (.+)$/gmu), (match) => match[1]))
      .toEqual(headings);
    expect(existsSync(resolve(repositoryRoot, "src", "experience"))).toBe(false);
    expect(documentedPaths()).toEqual([...documentedPaths()].sort());
    expect(documentedPaths()).toEqual(
      [maintainedFiles(join(repositoryRoot, "src")), maintainedFiles(join(repositoryRoot, "testing"))]
        .flat()
        .sort(),
    );
  });

  test("architecture document encodes the complete import matrix", () => {
    expect(table("Dependency direction", "Import matrix")).toEqual(importMatrix);
    expect(table("Contract ownership", "Shared runtime allowlist")).toEqual(sharedRuntime);
  });

  test("architecture document maps every lifecycle and cleanup owner", () => {
    expect(table("Lifecycle and cleanup owners", "Lifecycle classes"))
      .toEqual(lifecycleClasses);
    expect(table("Lifecycle and cleanup owners", "Cleanup ledger")).toEqual(cleanupOwners);
  });

  test("architecture document lists every gate and migration boundary", () => {
    expect(table("Verification gates", "Commands")).toEqual(gates);
    expect(table("Migration boundaries", "Ordered boundaries")).toEqual(boundaries);
  });

  test("architecture document records every decision and falsifier", () => {
    expect(table("Decisions and falsifiers", "Decision records")).toEqual(decisions);
    expect(table("Dependency upgrades", "Separate tracks")).toEqual(upgrades);
    const readme = readFileSync(join(repositoryRoot, "README.md"), "utf8");
    expect(readme.match(/\]\(docs\/architecture\.md\)/gu)).toHaveLength(1);
  });
});
