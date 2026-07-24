import { describe, expect, test } from "vitest";
import { moduleText } from "./module-source";

describe("cross-domain contract ownership", () => {
  test("thread factory exports match the spec exactly", () => {
    expect(moduleText("src/scene/thread/targets.ts")).toContain("export function createThreadTargets(");
    expect(moduleText("src/scene/thread/geometry.ts")).toContain("export function createThreadGeometry(");
    expect(moduleText("src/scene/thread/atomic-field.ts")).toContain("export function createAtomicField(");
    expect(moduleText("src/scene/thread/deer-field.ts")).toContain("export function createDeerField(");
    expect(moduleText("src/scene/thread/shaders.ts")).toContain("export const THREAD_SHADER_SOURCES:");
  });

  test("thread factories roll back failed construction without exporting disposal", () => {
    for (const path of ["targets", "geometry", "atomic-field", "deer-field"]) {
      const source = moduleText(`src/scene/thread/${path}.ts`);
      expect(source).toContain("ConstructionResources");
      expect(source).not.toMatch(/export function dispose/);
    }
    expect(moduleText("src/scene/thread/shaders.ts")).not.toContain(".dispose(");
  });

  test("scene teardown attempts both owned disposers and preserves the primary startup error", () => {
    const start = moduleText("src/scene/start.ts");
    // Instrument and experience are released through the scene cleanup
    // aggregator, so a throwing instrument disposer cannot skip experience
    // disposal on either the returned handle or the startup rollback.
    expect(start).toContain('import { completeCleanup } from "./construction"');
    expect(start).toContain("const disposeOwned = (): void => completeCleanup([");
    expect(start).toContain("() => instrument?.dispose()");
    expect(start).toContain("() => experience?.dispose()");
    // The startup rollback swallows a cleanup failure so the original start
    // error stays authoritative; the returned handle surfaces its own failure.
    const rollbackStart = start.indexOf("} catch (error: unknown) {");
    const swallow = start.indexOf("// The startup failure stays authoritative.");
    const rethrow = start.indexOf("throw error;");
    expect(swallow).toBeGreaterThan(rollbackStart);
    expect(rethrow).toBeGreaterThan(swallow);
  });

});
