import { execFileSync } from "node:child_process";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const phaseFiveSuiteFloor = [
  "src/cases/routing.test.ts",
  "src/shared/projects.test.ts",
  "src/scene/constellation/geometry.test.ts",
  "src/scene/ending/glyph-deer.test.ts",
  "src/scene/ending/state-machine.test.ts",
  "src/scene/journey/copy-motion.test.ts",
  "src/scene/thread/layout.test.ts",
  "src/scene/trail/mode.test.ts",
  "tests/tooling/css-integrity.test.ts",
  "tests/tooling/glyph-contour-contract.test.ts",
  "tests/tooling/lifecycle-ownership.test.ts",
  "tests/tooling/source-anchor-integrity.test.ts",
  "tests/tooling/suite-inventory.test.ts",
  "tests/tooling/typescript-programs.test.ts",
];

const laterSuiteAllowlist = [
  "src/scene/machines/sample.test.ts",
  "tests/tooling/structure.test.ts",
  "tests/tooling/architecture-document.test.ts",
  "tests/tooling/spec-coverage.test.ts",
];

describe("unit suite inventory", () => {
  it("phase 5 suite inventory contains the 14-file floor and never shrinks", () => {
    const listedSuites = execFileSync(
      "pnpm",
      ["exec", "vitest", "list", "--filesOnly"],
      { cwd: repositoryRoot, encoding: "utf8" },
    )
      .trim()
      .split(/\r?\n/u)
      .filter(Boolean)
      .map((suitePath) =>
        relative(repositoryRoot, resolve(repositoryRoot, suitePath)).replaceAll(
          "\\",
          "/",
        ),
      );

    expect(new Set(listedSuites).size).toBe(listedSuites.length);
    for (const suite of phaseFiveSuiteFloor) {
      expect(listedSuites.filter((listed) => listed === suite)).toHaveLength(1);
    }
    for (const suite of listedSuites) {
      expect([...phaseFiveSuiteFloor, ...laterSuiteAllowlist]).toContain(suite);
    }
  });
});
