import { spawnSync } from "node:child_process";
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as ts from "typescript";

const PROJECT_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const TSC_PATH = join(PROJECT_ROOT, "node_modules/typescript/bin/tsc");
const PROGRAMS = [
  {
    config: "tsconfig.app.json",
    source: "src/bootstrap.ts",
    missingSymbol: "typescriptProgramAppMissingSymbol",
  },
  {
    config: "tsconfig.tests.json",
    source: "src/scene/trail/mode.test.ts",
    missingSymbol: "typescriptProgramTestsMissingSymbol",
  },
  {
    config: "tsconfig.tools.json",
    source: "vite.config.ts",
    missingSymbol: "typescriptProgramToolsMissingSymbol",
  },
] satisfies readonly {
  config: string;
  source: string;
  missingSymbol: string;
}[];
const STRICT_OPTIONS = {
  strict: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  noFallthroughCasesInSwitch: true,
  noUncheckedSideEffectImports: true,
  isolatedModules: true,
};

function runTypeScript(temporaryRoot: string, args: readonly string[]) {
  return spawnSync(process.execPath, [TSC_PATH, ...args], {
    cwd: temporaryRoot,
    encoding: "utf8",
  });
}

function diagnostics(result: ReturnType<typeof runTypeScript>): string {
  return `${result.stdout}${result.stderr}`;
}

async function createTemporaryProject(): Promise<string> {
  const temporaryRoot = await mkdtemp(join(PROJECT_ROOT, ".typescript-programs-"));
  const rootFiles = await readdir(PROJECT_ROOT);
  const toolConfigs = rootFiles.filter((file) => file.endsWith(".config.ts"));

  await Promise.all([
    "tsconfig.json",
    ...PROGRAMS.map(({ config }) => config),
    ...toolConfigs,
  ].map((config) => copyFile(join(PROJECT_ROOT, config), join(temporaryRoot, config))));
  await Promise.all([
    cp(join(PROJECT_ROOT, "src"), join(temporaryRoot, "src"), { recursive: true }),
    cp(join(PROJECT_ROOT, "tests"), join(temporaryRoot, "tests"), { recursive: true }),
    mkdir(join(temporaryRoot, "node_modules/.tmp"), { recursive: true }),
  ]);

  return temporaryRoot;
}

describe("TypeScript programs", () => {
  it("all maintained TypeScript programs participate in check", async () => {
    for (const program of PROGRAMS) {
      const temporaryRoot = await createTemporaryProject();

      try {
        const cleanResult = runTypeScript(temporaryRoot, ["-b", "--pretty", "false"]);
        expect(cleanResult.status, diagnostics(cleanResult)).toBe(0);

        const sourcePath = join(temporaryRoot, program.source);
        const source = await readFile(sourcePath, "utf8");
        await writeFile(sourcePath, `${source}\n${program.missingSymbol};\n`);

        const programResult = runTypeScript(
          temporaryRoot,
          ["-b", program.config, "--pretty", "false", "--force"],
        );
        const checkResult = runTypeScript(
          temporaryRoot,
          ["-b", "--pretty", "false", "--force"],
        );

        expect(programResult.status, `${program.config} unexpectedly passed`).not.toBe(0);
        expect(diagnostics(programResult)).toContain(
          `Cannot find name '${program.missingSymbol}'`,
        );
        expect(checkResult.status, "root check unexpectedly passed").not.toBe(0);
        expect(diagnostics(checkResult)).toContain(
          `Cannot find name '${program.missingSymbol}'`,
        );
      } finally {
        await rm(temporaryRoot, { recursive: true, force: true });
      }
    }
  }, 60_000);

  it("preserves the strictness baseline in every program", () => {
    for (const program of PROGRAMS) {
      const configPath = join(PROJECT_ROOT, program.config);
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
      expect(parsedConfig.options).toMatchObject(STRICT_OPTIONS);
    }
  });
});
