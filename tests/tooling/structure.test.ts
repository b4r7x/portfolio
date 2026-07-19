import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { CasePageCapabilities } from "../../src/cases/controller";
import type {
  CaseHandoffInspection,
  CaseHandoffProgress,
  CaseHandoffProject,
} from "../../src/cases/handoff";
import type {
  CaseArrivalTransitionRequest,
  CaseTransitionInspection,
  CaseTransitionNodes,
  CaseTransitionResult,
} from "../../src/cases/transition";
import type {
  EndingControllerInput,
  EndingControllerSnapshot,
} from "../../src/scene/ending/controller";
import type { IntroStartContext } from "../../src/scene/intro";
import type {
  JourneyFrame,
  JourneyUpdate,
  JourneyViewport,
} from "../../src/scene/journey/controller";
import type { AtomicOrbit } from "../../src/scene/thread/atomic-field";
import type { DeerFragment } from "../../src/scene/thread/deer-field";

const REPOSITORY_ROOT = fileURLToPath(new URL("../..", import.meta.url));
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

type FixtureFiles = Readonly<Record<string, string>>;

type SpecDeclaredPublicContracts = readonly [
  CasePageCapabilities,
  CaseTransitionResult,
  CaseTransitionNodes,
  CaseArrivalTransitionRequest,
  CaseTransitionInspection,
  CaseHandoffProgress,
  CaseHandoffProject,
  CaseHandoffInspection,
  IntroStartContext,
  JourneyViewport,
  JourneyUpdate,
  JourneyFrame,
  EndingControllerInput,
  EndingControllerSnapshot,
  AtomicOrbit,
  DeerFragment,
];

type CruiseResult = {
  readonly status: number | null;
  readonly output: string;
};

async function withFixture<T>(
  files: FixtureFiles,
  inspect: (root: string) => Promise<T> | T,
): Promise<T> {
  const root = await mkdtemp(join(tmpdir(), "portfolio-structure-"));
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
    return await inspect(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function cruise(root: string): CruiseResult {
  const result = spawnSync(
    process.execPath,
    [DEPCRUISE_BIN, "--config", DEPCRUISE_CONFIG, "--", "src"],
    { cwd: root, encoding: "utf8" },
  );
  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
  };
}

async function expectForbidden(files: FixtureFiles, rule: string): Promise<void> {
  await withFixture(files, (root) => {
    const result = cruise(root);
    expect(result.status, result.output).not.toBe(0);
    expect(result.output).toContain(rule);
  });
}

async function expectPermitted(files: FixtureFiles): Promise<void> {
  await withFixture(files, (root) => {
    const result = cruise(root);
    expect(result.status, result.output).toBe(0);
  });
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

async function structureProblems(
  root: string,
  enforceSharedAllowlist = true,
): Promise<string[]> {
  const paths = await maintainedPaths(root);
  const problems: string[] = [];
  for (const path of paths) {
    const segments = path.split("/");
    const fileName = segments.pop();
    if (fileName === undefined) continue;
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

  if (enforceSharedAllowlist) {
    const sharedRuntimeFiles = paths
      .filter((path) => path.startsWith("shared/") && path.endsWith(".ts"))
      .map((path) => basename(path))
      .filter((fileName) => !fileName.endsWith(".test.ts") && !fileName.endsWith(".d.ts"))
      .sort();
    const expectedSharedFiles = [...SHARED_RUNTIME_FILES].sort();
    if (JSON.stringify(sharedRuntimeFiles) !== JSON.stringify(expectedSharedFiles)) {
      problems.push(`shared runtime allowlist: ${sharedRuntimeFiles.join(", ")}`);
    }
  }
  return problems;
}

function validStructureFixture(extra: FixtureFiles = {}): FixtureFiles {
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

describe("dependency direction", () => {
  it("rejects shared to app cases scene", async () => {
    for (const [importPath, targetPath] of [
      ["../app/owner", "src/app/owner.ts"],
      ["../cases/owner", "src/cases/owner.ts"],
      ["../scene/owner", "src/scene/owner.ts"],
    ] as const) {
      await expectForbidden({
        "src/shared/offender.ts": `import "${importPath}";`,
        [targetPath]: "export const owner = true;",
      }, "shared-is-foundation");
    }
  });

  it("rejects cases to app scene bootstrap", async () => {
    for (const [importPath, targetPath] of [
      ["../app/owner", "src/app/owner.ts"],
      ["../scene/owner", "src/scene/owner.ts"],
      ["../bootstrap", "src/bootstrap.ts"],
    ] as const) {
      await expectForbidden({
        "src/cases/offender.ts": `import "${importPath}";`,
        [targetPath]: "export const owner = true;",
      }, "cases-is-isolated");
    }
  });

  it("rejects scene to app cases bootstrap", async () => {
    for (const [importPath, targetPath] of [
      ["../app/owner", "src/app/owner.ts"],
      ["../cases/owner", "src/cases/owner.ts"],
      ["../bootstrap", "src/bootstrap.ts"],
    ] as const) {
      await expectForbidden({
        "src/scene/offender.ts": `import "${importPath}";`,
        [targetPath]: "export const owner = true;",
      }, "scene-is-isolated");
    }
  });

  it("rejects app to bootstrap", async () => {
    await expectForbidden({
      "src/app/offender.ts": 'import "../bootstrap";',
      "src/bootstrap.ts": "export const bootstrap = true;",
    }, "app-does-not-own-bootstrap");
  });

  it("rejects app to scene", async () => {
    await expectForbidden({
      "src/app/offender.ts": 'import "../scene/owner";',
      "src/scene/owner.ts": "export const scene = true;",
    }, "app-does-not-reach-scene");
  });

  it("rejects app to cases beyond routing", async () => {
    await expectForbidden({
      "src/app/offender.ts": 'import "../cases/controller";',
      "src/cases/controller.ts": "export const controller = true;",
    }, "app-into-cases-only-routing");
  });

  it("permits bootstrap to app cases scene shared", async () => {
    await expectPermitted({
      "src/bootstrap.ts": [
        'import "./app/owner";',
        'import "./cases/owner";',
        'import "./scene/owner";',
        'import "./shared/owner";',
      ].join("\n"),
      "src/app/owner.ts": "export const app = true;",
      "src/cases/owner.ts": "export const cases = true;",
      "src/scene/owner.ts": "export const scene = true;",
      "src/shared/owner.ts": "export const shared = true;",
    });
  });

  it("permits app to cases routing and shared", async () => {
    await expectPermitted({
      "src/app/owner.ts": [
        'import "../cases/routing";',
        'import "../shared/owner";',
      ].join("\n"),
      "src/cases/routing.ts": "export const routing = true;",
      "src/shared/owner.ts": "export const shared = true;",
    });
  });

  it("permits cases and scene to shared", async () => {
    await expectPermitted({
      "src/cases/owner.ts": 'import "../shared/owner";',
      "src/scene/owner.ts": 'import "../shared/owner";',
      "src/shared/owner.ts": "export const shared = true;",
    });
  });

  it("rejects cycle", async () => {
    await expectForbidden({
      "src/app/first.ts": 'import "./second";',
      "src/app/second.ts": 'import "./first";',
    }, "no-circular");
  });

  it("rejects orphan", async () => {
    await expectForbidden({
      "src/app/orphan.ts": "export const orphan = true;",
    }, "no-orphans");
  });

  it("rejects unresolvable", async () => {
    await expectForbidden({
      "src/app/owner.ts": 'import "src/missing";',
    }, "no-unresolvable");
  });
});

describe("repository path structure", () => {
  it("exports spec-declared public contracts", () => {
    expectTypeOf<SpecDeclaredPublicContracts>().toExtend<readonly unknown[]>();
  });

  it("accepts the maintained source and test paths", async () => {
    const [sourceProblems, testProblems] = await Promise.all([
      structureProblems(join(REPOSITORY_ROOT, "src")),
      structureProblems(join(REPOSITORY_ROOT, "tests"), false),
    ]);
    expect([...sourceProblems, ...testProblems]).toEqual([]);
  });

  it("rejects internal barrel", async () => {
    await withFixture(validStructureFixture({
      "src/app/index.ts": "export * from './owner';",
    }), async (root) => {
      expect(await structureProblems(join(root, "src"))).toContain(
        "internal barrel: app/index.ts",
      );
    });
  });

  it("rejects seventh shared runtime file", async () => {
    await withFixture(validStructureFixture({
      "src/shared/seventh.ts": "export const seventh = true;",
    }), async (root) => {
      expect(await structureProblems(join(root, "src"))).toEqual(
        expect.arrayContaining([expect.stringContaining("shared runtime allowlist")]),
      );
    });
  });

  it("rejects libs and components directories", async () => {
    await withFixture(validStructureFixture({
      "src/libs/owner.ts": "export const owner = true;",
      "src/app/components/owner.ts": "export const owner = true;",
    }), async (root) => {
      const problems = await structureProblems(join(root, "src"));
      expect(problems).toEqual(expect.arrayContaining([
        "forbidden directory: app/components/owner.ts",
        "forbidden directory: libs/owner.ts",
      ]));
    });
  });

  it("rejects non kebab case", async () => {
    await withFixture(validStructureFixture({
      "src/app/notKebab.ts": "export const value = true;",
      "src/app/BadFolder/owner.ts": "export const value = true;",
    }), async (root) => {
      const problems = await structureProblems(join(root, "src"));
      expect(problems).toEqual(expect.arrayContaining([
        "non-kebab file: app/notKebab.ts",
        "non-kebab directory: app/BadFolder/owner.ts",
      ]));
    });
  });

  it("rejects forbidden grab-bag names", async () => {
    await withFixture(validStructureFixture({
      "src/app/common.ts": "export const value = true;",
      "src/app/helpers.ts": "export const value = true;",
      "src/app/misc.ts": "export const value = true;",
      "src/app/shared.ts": "export const value = true;",
      "src/app/utils.ts": "export const value = true;",
    }), async (root) => {
      expect(await structureProblems(join(root, "src"))).toEqual(expect.arrayContaining([
        "grab-bag name: app/common.ts",
        "grab-bag name: app/helpers.ts",
        "grab-bag name: app/misc.ts",
        "grab-bag name: app/shared.ts",
        "grab-bag name: app/utils.ts",
      ]));
    });
  });
});
