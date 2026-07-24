import { describe, it } from "vitest";
import {
  cruiseFixture,
  expectForbidden,
  expectPermitted,
  type CruiseResult,
} from "./fixture";

let dependencyCruise: Promise<CruiseResult> | undefined;

function cruiseDependencyFixture(): Promise<CruiseResult> {
  dependencyCruise ??= cruiseFixture({
    "src/shared/offender.ts": [
      'import "../app/owner";',
      'import "../cases/owner";',
      'import "../scene/owner";',
    ].join("\n"),
    "src/cases/offender.ts": [
      'import "../app/owner";',
      'import "../scene/owner";',
      'import "../bootstrap";',
    ].join("\n"),
    "src/scene/offender.ts": [
      'import "../app/owner";',
      'import "../cases/owner";',
      'import "../bootstrap";',
    ].join("\n"),
    "src/app/offender.ts": [
      'import "../bootstrap";',
      'import "../scene/owner";',
      'import "../cases/controller";',
    ].join("\n"),
    "src/bootstrap.ts": [
      'import "./app/allowed-owner";',
      'import "./cases/allowed-owner";',
      'import "./scene/allowed-owner";',
      'import "./shared/allowed-owner";',
    ].join("\n"),
    "src/app/allowed-owner.ts": 'import "../shared/allowed-owner";',
    "src/cases/allowed-owner.ts": 'import "../shared/allowed-owner";',
    "src/scene/allowed-owner.ts": 'import "../shared/allowed-owner";',
    "src/app/owner.ts": "export const app = true;",
    "src/cases/owner.ts": "export const cases = true;",
    "src/cases/controller.ts": "export const controller = true;",
    "src/scene/owner.ts": "export const scene = true;",
    "src/shared/allowed-owner.ts": "export const shared = true;",
    "src/app/cycle-first.ts": 'import "./cycle-second";',
    "src/app/cycle-second.ts": 'import "./cycle-first";',
    "src/app/orphan.ts": "export const orphan = true;",
    "src/app/unresolvable.ts": 'import "src/missing";',
  });
  return dependencyCruise;
}

describe("dependency direction", () => {
  it.each([
    ["src/app/owner.ts", "shared-is-foundation"],
    ["src/cases/owner.ts", "shared-is-foundation"],
    ["src/scene/owner.ts", "shared-is-foundation"],
  ] as const)("rejects shared to %s", async (targetPath, rule) => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule,
      from: "src/shared/offender.ts",
      to: targetPath,
    });
  });

  it.each([
    ["src/app/owner.ts", "cases-is-isolated"],
    ["src/scene/owner.ts", "cases-is-isolated"],
    ["src/bootstrap.ts", "cases-is-isolated"],
  ] as const)("rejects cases to %s", async (targetPath, rule) => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule,
      from: "src/cases/offender.ts",
      to: targetPath,
    });
  });

  it.each([
    ["src/app/owner.ts", "scene-is-isolated"],
    ["src/cases/owner.ts", "scene-is-isolated"],
    ["src/bootstrap.ts", "scene-is-isolated"],
  ] as const)("rejects scene to %s", async (targetPath, rule) => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule,
      from: "src/scene/offender.ts",
      to: targetPath,
    });
  });

  it("rejects app to bootstrap", async () => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule: "app-does-not-own-bootstrap",
      from: "src/app/offender.ts",
      to: "src/bootstrap.ts",
    });
  });

  it("rejects app to scene", async () => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule: "app-does-not-reach-scene",
      from: "src/app/offender.ts",
      to: "src/scene/owner.ts",
    });
  });

  it("rejects app to cases", async () => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule: "app-does-not-reach-cases",
      from: "src/app/offender.ts",
      to: "src/cases/controller.ts",
    });
  });

  it("permits bootstrap to app cases scene shared", async () => {
    const result = await cruiseDependencyFixture();
    for (const to of [
      "src/app/allowed-owner.ts",
      "src/cases/allowed-owner.ts",
      "src/scene/allowed-owner.ts",
      "src/shared/allowed-owner.ts",
    ]) {
      expectPermitted(result, { from: "src/bootstrap.ts", to });
    }
  });

  it("permits app to shared", async () => {
    const result = await cruiseDependencyFixture();
    expectPermitted(result, {
      from: "src/app/allowed-owner.ts",
      to: "src/shared/allowed-owner.ts",
    });
  });

  it("permits cases and scene to shared", async () => {
    const result = await cruiseDependencyFixture();
    expectPermitted(result, {
      from: "src/cases/allowed-owner.ts",
      to: "src/shared/allowed-owner.ts",
    });
    expectPermitted(result, {
      from: "src/scene/allowed-owner.ts",
      to: "src/shared/allowed-owner.ts",
    });
  });

  it("rejects cycle", async () => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule: "no-circular",
      from: "src/app/cycle-first.ts",
    });
  });

  it("rejects orphan", async () => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule: "no-orphans",
      from: "src/app/orphan.ts",
    });
  });

  it("rejects unresolvable", async () => {
    expectForbidden(await cruiseDependencyFixture(), {
      rule: "no-unresolvable",
      from: "src/app/unresolvable.ts",
    });
  });
});
