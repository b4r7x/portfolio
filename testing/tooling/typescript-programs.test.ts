import { globSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));

function parseProgram(config: string) {
  const path = join(root, config);
  const file = ts.readConfigFile(path, ts.sys.readFile);
  expect(file.error).toBeUndefined();
  const program = ts.parseJsonConfigFileContent(file.config, ts.sys, root, undefined, path);
  expect(program.errors).toEqual([]);
  return program;
}

describe("TypeScript programs", () => {
  const sources = globSync("src/**/*.ts", { cwd: root });
  const runtime = sources.filter((file) => !file.endsWith(".test.ts"));
  const programs = {
    "tsconfig.app.json": runtime.filter((file) => !file.endsWith(".worker.ts")),
    "tsconfig.worker.json": runtime.filter((file) => file.endsWith(".worker.ts")),
    "tsconfig.tests.json": [...sources, ...globSync("testing/**/*.ts", { cwd: root })],
    "tsconfig.tools.json": globSync("*.config.ts", { cwd: root }),
  };

  it("checks all four programs in the root build", () => {
    const references = parseProgram("tsconfig.json").projectReferences ?? [];
    expect(references.map(({ path }) => relative(root, path)).sort()).toEqual(Object.keys(programs).sort());
  });

  it("keeps the worker free of window and Node globals", () => {
    const { options } = parseProgram("tsconfig.worker.json");
    expect(options.lib).toContain("lib.webworker.d.ts");
    expect(options.lib).not.toContain("lib.dom.d.ts");
    expect(options.types).not.toContain("node");
  });

  it.each(Object.entries(programs))("%s checks all its files in strict mode", (config, files) => {
    const program = parseProgram(config);
    expect(program.fileNames.map((file) => relative(root, file)).sort()).toEqual([...files].sort());
    expect(program.options).toMatchObject({
      strict: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      noFallthroughCasesInSwitch: true,
      noUncheckedSideEffectImports: true,
      isolatedModules: true,
    });
  });
});
