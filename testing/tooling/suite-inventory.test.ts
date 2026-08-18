import { globSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const phaseFiveSuiteFloor = [
  "src/cases/routing.test.ts",
  "src/shared/projects.test.ts",
  "src/scene/constellation/geometry.test.ts",
  "src/scene/ending/glyph-deer.test.ts",
  "src/scene/ending/glyph-deer/mesh.test.ts",
  "src/scene/ambient-field.test.ts",
  "src/scene/ending/state-machine.test.ts",
  "src/scene/journey/copy-motion.test.ts",
  "src/scene/thread/layout.test.ts",
  "src/scene/thread/organism/mobile-docking.test.ts",
  "src/scene/trail/mode.test.ts",
  "testing/tooling/css-integrity.test.ts",
  "testing/tooling/glyph-contour-contract.test.ts",
  "testing/tooling/lifecycle-ownership/app.test.ts",
  "testing/tooling/lifecycle-ownership/case-cleanup.test.ts",
  "testing/tooling/lifecycle-ownership/case-contracts.test.ts",
  "testing/tooling/lifecycle-ownership/cleanup-ledger.test.ts",
  "testing/tooling/lifecycle-ownership/ending.test.ts",
  "testing/tooling/lifecycle-ownership/graphics.test.ts",
  "testing/tooling/lifecycle-ownership/inventory.test.ts",
  "testing/tooling/lifecycle-ownership/scene.test.ts",
  "testing/tooling/source-anchor-integrity.test.ts",
  "testing/tooling/suite-inventory.test.ts",
  "testing/tooling/typescript-programs.test.ts",
];

const laterSuiteAllowlist = [
  "src/app/chrome/controller.test.ts",
  "src/app/chrome/controller/atomicity.test.ts",
  "src/app/chrome/controller/ending-footer.test.ts",
  "src/app/chrome/controller/section-rail.test.ts",
  "src/app/chrome/index-reveal.test.ts",
  "src/app/chrome/menu-field.test.ts",
  "src/app/work/directory.test.ts",
  "src/cases/content/rail.test.ts",
  "src/cases/content/registry.test.ts",
  "src/cases/enhancement/ambient.test.ts",
  "src/cases/enhancement/controller.test.ts",
  "src/cases/enhancement/media-develop.test.ts",
  "src/cases/enhancement/media-lifecycle.test.ts",
  "src/cases/handoff.test.ts",
  "src/cases/media/controller.test.ts",
  "src/cases/media.test.ts",
  "src/scene/deterministic-hash.test.ts",
  "src/scene/ending/glyph-deer/wolf-targets.test.ts",
  "src/scene/experience/frame-publication.test.ts",
  "src/scene/experience/webgl-copy-preparation.test.ts",
  "src/scene/intro.test.ts",
  "src/scene/journey/controller.test.ts",
  "src/scene/journey/material-instrument.test.ts",
  "src/scene/journey/webgl-copy.test.ts",
  "src/scene/machines/constellation.test.ts",
  "src/scene/machines/constellation-visual.test.ts",
  "src/scene/machines/contract.test.ts",
  "src/scene/machines/sample.test.ts",
  "src/scene/thread/geometry.test.ts",
  "src/scene/thread/organism/frame-resolution.test.ts",
  "src/scene/thread/organism/placement.test.ts",
  "src/scene/thread/organism/transition-resolution.test.ts",
  "src/scene/thread/targets.test.ts",
  "src/scene/trail/contour-pass.test.ts",
  "src/scene/trail/pixel-pass.test.ts",
  "src/shared/deterministic-random.test.ts",
  "src/shared/material-preview.test.ts",
  "src/shared/page-scroll.test.ts",
  "src/shared/text-motion.test.ts",
  "testing/tooling/architecture-document.test.ts",
  "testing/tooling/lifecycle-ownership/diagnostics.test.ts",
  "testing/tooling/spec-coverage.test.ts",
  "testing/tooling/structure/dependency-direction.test.ts",
  "testing/tooling/structure/path-conventions.test.ts",
  "testing/tooling/structure/public-contracts.test.ts",
];

describe("unit suite inventory", () => {
  it("keeps every phase-five baseline suite discoverable", () => {
    const listedSuites = globSync(
      ["src/**/*.test.ts", "testing/tooling/**/*.test.ts"],
      { cwd: repositoryRoot },
    ).map((suitePath) => suitePath.replaceAll("\\", "/"));

    expect(new Set(listedSuites).size).toBe(listedSuites.length);
    for (const suite of phaseFiveSuiteFloor) {
      expect(listedSuites.filter((listed) => listed === suite)).toHaveLength(1);
    }
    for (const suite of listedSuites) {
      expect([...phaseFiveSuiteFloor, ...laterSuiteAllowlist]).toContain(suite);
    }
  });
});
