import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as ts from "typescript";

const PROJECT_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ROOT_CONFIG = join(PROJECT_ROOT, "tsconfig.json");
const PROGRAM_ANCHORS = [
  {
    config: "tsconfig.app.json",
    source: "src/bootstrap.ts",
  },
  {
    config: "tsconfig.tests.json",
    source: "src/scene/trail/mode.test.ts",
  },
  {
    config: "tsconfig.tools.json",
    source: "vite.config.ts",
  },
] satisfies readonly {
  config: string;
  source: string;
}[];
const STRICT_OPTIONS = {
  strict: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  noFallthroughCasesInSwitch: true,
  noUncheckedSideEffectImports: true,
  isolatedModules: true,
};

function maintainedProgramConfigPaths(): string[] {
  const parsedRoot = parseMaintainedProgram(ROOT_CONFIG);
  const references = parsedRoot.projectReferences ?? [];
  expect(references.length).toBeGreaterThan(0);

  return references.map(({ path }) => normalize(path));
}

function parseMaintainedProgram(configPath: string) {
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsedConfig = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    PROJECT_ROOT,
    undefined,
    configPath,
  );

  expect(configFile.error).toBeUndefined();
  expect(parsedConfig.errors).toEqual([]);

  return parsedConfig;
}

describe("TypeScript programs", () => {
  it("all maintained TypeScript programs participate in check", () => {
    const discoveredConfigs = maintainedProgramConfigPaths();
    const expectedConfigs = PROGRAM_ANCHORS.map(({ config }) => normalize(join(PROJECT_ROOT, config)));

    expect([...discoveredConfigs].sort()).toEqual([...expectedConfigs].sort());

    for (const program of PROGRAM_ANCHORS) {
      const configPath = join(PROJECT_ROOT, program.config);
      const parsedConfig = parseMaintainedProgram(configPath);
      const sourcePath = normalize(join(PROJECT_ROOT, program.source));

      expect(parsedConfig.fileNames.map(normalize)).toContain(sourcePath);
      expect(parsedConfig.options).toMatchObject(STRICT_OPTIONS);
    }
  });
});
