import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  structureProblems,
  validStructureFixture,
  withFixture,
} from "./fixture";

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const UNALLOWLISTED_ROOT_SOURCE_FIXTURE = {
  "src/rogue.ts": "export const rogue = true;\n",
};
const UNDERSIZED_NESTED_SLICE_FIXTURE = {
  "src/app/deep/slice/owner.ts": "export const owner = true;\n",
};
const NESTED_SEVENTH_SHARED_CONTRACT_FIXTURE = {
  "src/shared/seventh/owner.ts": "export const owner = true;\n",
};

describe("repository path structure", () => {
  it("accepts the maintained source and test paths", async () => {
    const [sourceProblems, testProblems] = await Promise.all([
      structureProblems(join(REPOSITORY_ROOT, "src")),
      structureProblems(join(REPOSITORY_ROOT, "testing"), false),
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

  it("rejects an unallowlisted top-level source root", async () => {
    await withFixture(validStructureFixture({
      "src/feature/owner.ts": "export const owner = true;\n",
    }), async (fixtureRoot) => {
      expect(await structureProblems(join(fixtureRoot, "src"))).toContain(
        "unallowlisted source root: feature/owner.ts",
      );
    });
  });

  it("rejects an unallowlisted root source file", async () => {
    await withFixture(
      validStructureFixture(UNALLOWLISTED_ROOT_SOURCE_FIXTURE),
      async (root) => {
        expect(await structureProblems(join(root, "src"))).toContain(
          "unallowlisted source root: rogue.ts",
        );
      },
    );
  });

  it("rejects a slice-local folder below three cohesive modules", async () => {
    await withFixture(validStructureFixture({
      "src/scene/math/scalar-math.ts": "export const value = true;\n",
    }), async (fixtureRoot) => {
      const problems = await structureProblems(join(fixtureRoot, "src"));
      expect(problems).toEqual(expect.arrayContaining([
        expect.stringContaining("unit folder below three modules"),
      ]));
    });
  });

  it("rejects an undersized nested slice-local folder", async () => {
    await withFixture(
      validStructureFixture(UNDERSIZED_NESTED_SLICE_FIXTURE),
      async (root) => {
        expect(await structureProblems(join(root, "src"))).toContain(
          "unit folder below three modules: app/deep/slice (1)",
        );
      },
    );
  });

  it("rejects a nested seventh shared contract", async () => {
    await withFixture(
      validStructureFixture(NESTED_SEVENTH_SHARED_CONTRACT_FIXTURE),
      async (root) => {
        expect(await structureProblems(join(root, "src"))).toEqual(
          expect.arrayContaining([expect.stringContaining("shared runtime allowlist")]),
        );
      },
    );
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
