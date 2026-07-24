import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const DEPCRUISE_CONFIG = join(REPOSITORY_ROOT, ".dependency-cruiser.cjs");
const DEPCRUISE_BIN = join(
  REPOSITORY_ROOT,
  "node_modules/dependency-cruiser/bin/dependency-cruise.mjs",
);
const FIXTURE_TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    noEmit: true,
  },
  include: ["src"],
});
const SHARED_RUNTIME_FILES = [
  "case-motion.ts",
  "case-route.ts",
  "deterministic-random.ts",
  "material-preview.ts",
  "page-scroll.ts",
  "portfolio-diagnostics.ts",
  "projects.ts",
  "text-motion.ts",
  "work-stage.ts",
] as const;
const FORBIDDEN_GRAB_BAGS = new Set([
  "common.ts",
  "helpers.ts",
  "misc.ts",
  "shared.ts",
  "utils.ts",
]);
const TOOLING_SUFFIXES = new Set(["config", "d", "spec", "test"]);
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const MIN_SLICE_MODULES = 3;
const ALLOWED_SOURCE_ROOTS = new Set(["app", "bootstrap", "cases", "scene", "shared", "types"]);
const ALLOWED_ROOT_SOURCE_FILES = new Set(["bootstrap.ts", "styles.css"]);

type FixtureFiles = Readonly<Record<string, string>>;

type CruiseViolation = {
  readonly rule: string;
  readonly from: string;
  readonly to: string;
};

export type CruiseResult = {
  readonly status: number | null;
  readonly output: string;
  readonly dependencies: ReadonlyArray<{
    readonly from: string;
    readonly to: string;
  }>;
  readonly violations: readonly CruiseViolation[];
};

type ExpectedDependency = {
  readonly from: string;
  readonly to: string;
};

type ExpectedViolation = {
  readonly rule: string;
  readonly from: string;
  readonly to?: string;
};

export async function withFixture<T>(
  files: FixtureFiles,
  inspect: (root: string) => Promise<T> | T,
): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "portfolio-structure-"));
  let result: T;
  try {
    await Promise.all([
      mkdir(join(root, "src/app"), { recursive: true }),
      mkdir(join(root, "src/cases"), { recursive: true }),
      mkdir(join(root, "src/scene"), { recursive: true }),
      mkdir(join(root, "src/shared"), { recursive: true }),
      writeFile(join(root, "tsconfig.app.json"), FIXTURE_TSCONFIG),
    ]);
    for (const [path, source] of Object.entries(files)) {
      const absolutePath = join(root, path);
      await mkdir(dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, source);
    }
    result = await inspect(root);
  } catch (primary: unknown) {
    await removeFixtureRoot(root, primary);
    throw primary;
  }
  await removeFixtureRoot(root, undefined);
  return result;
}

async function removeFixtureRoot(root: string, primary: unknown): Promise<void> {
  try {
    await rm(root, { recursive: true, force: true });
  } catch (cleanupError: unknown) {
    if (primary === undefined) {
      throw new Error(`Failed to remove fixture root ${root}`, { cause: cleanupError });
    }
    if (primary instanceof Error && primary.cause === undefined) {
      primary.cause = cleanupError;
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string") throw new Error(`Invalid dependency-cruiser ${key}`);
  return value;
}

function parseCruiseOutput(output: string): Pick<CruiseResult, "dependencies" | "violations"> {
  const report: unknown = JSON.parse(output);
  if (!isRecord(report) || !isUnknownArray(report.modules) || !isRecord(report.summary)
    || !isUnknownArray(report.summary.violations)) {
    throw new Error("Invalid dependency-cruiser report");
  }

  const dependencies = report.modules.flatMap((moduleValue) => {
    if (!isRecord(moduleValue) || !isUnknownArray(moduleValue.dependencies)) {
      throw new Error("Invalid dependency-cruiser module");
    }
    const from = readString(moduleValue, "source");
    return moduleValue.dependencies.map((dependencyValue) => {
      if (!isRecord(dependencyValue)) throw new Error("Invalid dependency-cruiser dependency");
      return { from, to: readString(dependencyValue, "resolved") };
    });
  });
  const violations = report.summary.violations.map((violationValue) => {
    if (!isRecord(violationValue) || !isRecord(violationValue.rule)) {
      throw new Error("Invalid dependency-cruiser violation");
    }
    return {
      rule: readString(violationValue.rule, "name"),
      from: readString(violationValue, "from"),
      to: readString(violationValue, "to"),
    };
  });
  return { dependencies, violations };
}

function cruise(root: string): CruiseResult {
  const result = spawnSync(
    process.execPath,
    [DEPCRUISE_BIN, "--config", DEPCRUISE_CONFIG, "--output-type", "json", "--", "src"],
    { cwd: root, encoding: "utf8" },
  );
  const output = `${result.stdout}${result.stderr}`;
  if (result.status !== 0) {
    return { status: result.status, output, dependencies: [], violations: [] };
  }
  try {
    return { status: result.status, output, ...parseCruiseOutput(result.stdout) };
  } catch (parseError: unknown) {
    throw new Error(
      `dependency-cruiser report parse failed (status ${result.status}):\n${boundedOutput(output)}`,
      { cause: parseError },
    );
  }
}

function boundedOutput(output: string): string {
  const limit = 2000;
  return output.length > limit ? `${output.slice(0, limit)}…` : output;
}

export function cruiseFixture(files: FixtureFiles): Promise<CruiseResult> {
  return withFixture(files, (root) => cruise(root));
}

export function expectForbidden(result: CruiseResult, expected: ExpectedViolation): void {
  expect(result.status, result.output).toBe(0);
  expect(result.violations, result.output).toContainEqual(expect.objectContaining(expected));
}

export function expectPermitted(result: CruiseResult, expected: ExpectedDependency): void {
  expect(result.status, result.output).toBe(0);
  expect(result.dependencies, result.output).toContainEqual(expected);
  expect(result.violations, result.output).not.toContainEqual(expect.objectContaining(expected));
}

async function maintainedPaths(root: string, path = root): Promise<string[]> {
  const entries = await readdir(path, { withFileTypes: true });
  const paths = await Promise.all(entries.map(async (entry) => {
    const absolutePath = join(path, entry.name);
    if (entry.isDirectory()) return maintainedPaths(root, absolutePath);
    return [relative(root, absolutePath).replaceAll("\\", "/")];
  }));
  return paths.flat();
}

function kebabCaseFileName(fileName: string): boolean {
  const extension = extname(fileName);
  const segments = fileName.slice(0, -extension.length).split(".");
  const concept = segments.shift();
  return concept !== undefined
    && KEBAB_CASE.test(concept)
    && segments.every((segment) => TOOLING_SUFFIXES.has(segment));
}

export async function structureProblems(
  root: string,
  enforceSharedAllowlist = true,
): Promise<string[]> {
  const paths = await maintainedPaths(root);
  const problems: string[] = [];
  const enforceSourceRoots = basename(root) === "src";
  for (const path of paths) {
    const segments = path.split("/");
    const fileName = segments.pop();
    if (fileName === undefined) continue;
    if (enforceSourceRoots) {
      const [topLevel] = segments;
      const isAllowedSourcePath = topLevel === undefined
        ? ALLOWED_ROOT_SOURCE_FILES.has(fileName)
        : ALLOWED_SOURCE_ROOTS.has(topLevel);
      if (!isAllowedSourcePath) {
        problems.push(`unallowlisted source root: ${path}`);
      }
    }
    if (segments.some((segment) => !KEBAB_CASE.test(segment))) {
      problems.push(`non-kebab directory: ${path}`);
    }
    if (!kebabCaseFileName(fileName)) problems.push(`non-kebab file: ${path}`);
    if (segments.some((segment) => segment === "libs" || segment === "components")) {
      problems.push(`forbidden directory: ${path}`);
    }
    if (fileName === "index.ts") problems.push(`internal barrel: ${path}`);
    if (FORBIDDEN_GRAB_BAGS.has(fileName)) problems.push(`grab-bag name: ${path}`);
  }

  if (enforceSourceRoots) {
    const runtimeModules = paths.filter((pathValue) =>
      /^(app|cases|scene)\/.+\.ts$/u.test(pathValue)
      && !pathValue.endsWith(".test.ts")
      && !pathValue.endsWith(".d.ts"));
    const modulesByFolder = new Map<string, string[]>();
    for (const pathValue of runtimeModules) {
      const folder = pathValue.slice(0, pathValue.lastIndexOf("/"));
      const list = modulesByFolder.get(folder) ?? [];
      list.push(pathValue);
      modulesByFolder.set(folder, list);
    }
    for (const [folder, folderPaths] of modulesByFolder) {
      const moduleCount = folderPaths.length + Number(runtimeModules.includes(`${folder}.ts`));
      if (moduleCount < MIN_SLICE_MODULES) {
        problems.push(`unit folder below three modules: ${folder} (${moduleCount})`);
      }
    }
  }

  if (enforceSharedAllowlist) {
    const sharedRuntimeFiles = paths
      .filter((path) => /^shared\/.+\.ts$/u.test(path))
      .filter((path) => !path.endsWith(".test.ts") && !path.endsWith(".d.ts"))
      .map((path) => {
        const contractPath = path.slice("shared/".length);
        const contractEnd = contractPath.indexOf("/");
        return contractEnd === -1
          ? basename(path)
          : `${contractPath.slice(0, contractEnd)}.ts`;
      })
      .filter((fileName, index, files) => files.indexOf(fileName) === index)
      .sort();
    const expectedSharedFiles = [...SHARED_RUNTIME_FILES].sort();
    if (JSON.stringify(sharedRuntimeFiles) !== JSON.stringify(expectedSharedFiles)) {
      problems.push(`shared runtime allowlist: ${sharedRuntimeFiles.join(", ")}`);
    }
  }
  return problems;
}

export function validStructureFixture(extra: FixtureFiles = {}): FixtureFiles {
  return {
    ...Object.fromEntries(
      SHARED_RUNTIME_FILES.map((fileName) => [
        `src/shared/${fileName}`,
        "export const value = true;\n",
      ]),
    ),
    ...extra,
  };
}
