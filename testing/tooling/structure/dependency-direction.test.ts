import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { ICruiseResult } from "dependency-cruiser";
import { describe, expect, it } from "vitest";

// Run the actual CLI and repository rules against a small graph. Some edges
// are intentionally invalid, so use the JSON report for individual assertions.
function cruise(files: Record<string, string>): ICruiseResult {
  const cwd = mkdtempSync(join(tmpdir(), "portfolio-dependencies-"));
  try {
    writeFileSync(join(cwd, "tsconfig.app.json"), JSON.stringify({
      compilerOptions: { module: "ESNext", moduleResolution: "Bundler" },
      include: ["src"],
      exclude: ["src/**/*.worker.ts", "src/**/*.test.ts"],
    }));
    for (const [file, contents] of Object.entries(files)) {
      const path = join(cwd, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, contents);
    }
    const report = execFileSync(process.execPath, [
      resolve("node_modules/dependency-cruiser/bin/dependency-cruise.mjs"),
      "--config", resolve(".dependency-cruiser.cjs"), "--output-type", "json", "--", "src",
    ], { cwd, encoding: "utf8" });
    return JSON.parse(report);
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}

const domains = ["app", "audio", "cases", "scene"];
const owners = [...domains, "shared"];
const files: Record<string, string> = {
  "src/bootstrap.ts": 'import "./bootstrap/start";',
  "src/bootstrap/start.ts": [
    "export type Options = { active: boolean };",
    ...owners.map((owner) => `import "../${owner}/owner";`),
    'import type { Renderer } from "../scene/renderer";',
    'void import("../scene/renderer");',
  ].join("\n"),
  "src/bootstrap/eager.ts": 'import "../scene/renderer";',
  "src/app/cover.ts": 'import "./owner"; import type { Cover } from "./loader";',
  "src/app/loader.ts": 'export type Cover = { visible: boolean };',
  "src/app/duplicate.ts": 'import "./cover";',
  "src/shared/owner.ts": "export const active = true;",
  "src/scene/renderer.ts": 'import "./preparation"; export type Renderer = { draw(): void };',
  "src/scene/preparation.ts": 'void import("./geometry/landscape");',
  "src/scene/geometry/landscape.ts": "export const landscape = true;",
  "src/scene/scenery.worker.ts": 'import "./geometry/landscape"; import "./worker-only";',
  "src/scene/worker-only.ts": "export const stage = true;",
  "src/scene/eager.ts": 'import "./geometry/landscape"; import "./scenery.worker";',
  "src/audio/cycle.ts": 'import type { Mode } from "./mode"; export type Cycle = Mode[];',
  "src/audio/mode.ts": 'import type { Cycle } from "./cycle"; export type Mode = { next: Cycle };',
  "src/app/orphan.ts": "export const unused = true;",
  "src/app/only-in-tests.ts": 'import "./owner";',
  "src/app/owner.test.ts": 'import "./only-in-tests";',
  "src/app/missing.ts": 'import "./missing-dependency";',
  "src/app/leak.ts": 'import "./owner.test"; import "../../tools/internal"; import "./theme.css";',
  "src/app/theme.css": ":root { color: black; }",
  "tools/internal.ts": "export const internal = true;",
};
for (const domain of domains) {
  files[`src/${domain}/owner.ts`] = 'import "../shared/owner";';
}
for (const owner of owners) {
  files[`src/${owner}/violation.ts`] = [
    'import "../bootstrap";',
    'import type { Options } from "../bootstrap/start";',
    ...domains.filter((domain) => domain !== owner).map((domain) => `void import("../${domain}/owner");`),
  ].join("\n");
}

const report = cruise(files);
const violations = report.summary.violations.map(({ rule, from, to }) => ({ rule: rule.name, from, to }));

function permitted(from: string, to: string) {
  const source = report.modules.find((module) => module.source === from);
  expect(source?.dependencies, from).toContainEqual(expect.objectContaining({ resolved: to, valid: true }));
  expect(report.modules.find((module) => module.source === to)?.valid, to).toBe(true);
}

describe("dependency direction", () => {
  it.each(owners)("keeps %s independent of bootstrap and sibling domains", (owner) => {
    const from = `src/${owner}/violation.ts`;
    const rule = owner === "shared" ? "shared-is-foundation" : `${owner}-is-isolated`;
    expect(violations).toContainEqual({ rule: "bootstrap-is-root", from, to: "src/bootstrap.ts" });
    expect(violations).toContainEqual({ rule, from, to: "src/bootstrap/start.ts" });
    for (const domain of domains.filter((domain) => domain !== owner)) {
      expect(violations).toContainEqual({ rule, from, to: `src/${domain}/owner.ts` });
    }
  });

  it("allows bootstrap to wire domains and each domain to use shared contracts", () => {
    permitted("src/bootstrap.ts", "src/bootstrap/start.ts");
    for (const owner of owners) permitted("src/bootstrap/start.ts", `src/${owner}/owner.ts`);
    for (const domain of domains) permitted(`src/${domain}/owner.ts`, "src/shared/owner.ts");
  });

  it("includes lazy imports and worker-only modules in the production graph", () => {
    permitted("src/bootstrap/start.ts", "src/scene/renderer.ts");
    permitted("src/scene/preparation.ts", "src/scene/geometry/landscape.ts");
    permitted("src/scene/scenery.worker.ts", "src/scene/geometry/landscape.ts");
    permitted("src/scene/scenery.worker.ts", "src/scene/worker-only.ts");
  });

  it("catches cycles through the worker URL, including an indirect type dependency", () => {
    const cycle = cruise({
      "src/bootstrap.ts": 'import "./scene/preparation";',
      "src/scene/preparation.ts": "export type Progress = (ratio: number) => void;",
      "src/scene/scenery.worker.ts": 'import "./geometry";',
      "src/scene/geometry.ts": 'import type { Progress } from "./preparation"; export type Build = (send: Progress) => void;',
    });
    expect(cycle.summary.violations).toContainEqual(expect.objectContaining({
      from: "src/scene/scenery.worker.ts",
      to: "src/scene/preparation.ts",
      rule: expect.objectContaining({ name: "worker-cannot-reach-launcher" }),
    }));
  });

  it.each([
    ["no-circular", "src/audio/cycle.ts"],
    ["no-orphans", "src/app/orphan.ts"],
    ["no-orphans", "src/app/only-in-tests.ts"],
    ["no-unresolvable", "src/app/missing.ts"],
    ["no-test-imports", "src/app/leak.ts"],
    ["production-stays-in-src", "src/app/leak.ts"],
    ["styles-use-the-manifest", "src/app/leak.ts"],
    ["standalone-cover", "src/app/cover.ts"],
    ["cover-is-a-separate-entry", "src/app/duplicate.ts"],
    ["worker-is-a-separate-entry", "src/scene/eager.ts"],
    ["lazy-graphics", "src/scene/eager.ts"],
    ["lazy-graphics", "src/bootstrap/eager.ts"],
  ])("enforces %s on %s", (rule, from) => {
    expect(violations).toContainEqual(expect.objectContaining({ rule, from }));
  });
});
