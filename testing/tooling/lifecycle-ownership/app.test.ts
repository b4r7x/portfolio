import { describe, expect, test } from "vitest";
import { initializeCaseController } from "../../../src/bootstrap/case-loader";
import { moduleText } from "./module-source";
import { typeAlias, typeLiteralMembers } from "./source";

describe("cross-domain contract ownership", () => {
  test("chrome child handles expose only controls consumed by the controller", () => {
    const controller = moduleText("src/app/chrome/controller.ts");
    const handles = [
      {
        path: "src/app/chrome/controller/case-scroll.ts",
        typeName: "CaseScrollHandle",
        owner: "caseScroll",
      },
      {
        path: "src/app/chrome/controller/journey-state.ts",
        typeName: "JourneyStateHandle",
        owner: "journeyState",
      },
      {
        path: "src/app/chrome/controller/index-menu.ts",
        typeName: "IndexMenuHandle",
        owner: "indexMenu",
      },
      {
        path: "src/app/chrome/controller/ending-footer.ts",
        typeName: "EndingFooterHandle",
        owner: "endingFooter",
      },
      {
        path: "src/app/chrome/controller/hash-navigation.ts",
        typeName: "HashNavigationHandle",
        owner: "hashNavigation",
      },
    ];

    for (const { path, typeName, owner } of handles) {
      const members = typeLiteralMembers(typeAlias(path, typeName).type);
      expect(members).toContain("dispose(): void");
      for (const member of members) {
        const method = member.slice(0, member.indexOf("("));
        expect(controller).toMatch(new RegExp(`${owner}\\??\\.${method}\\(`, "u"));
      }
    }
  });

  test("application teardown attempts every owned disposer in reverse order and surfaces the first failure", () => {
    const bootstrap = moduleText("src/bootstrap.ts");
    const cleanup = [
      "release(() => scene?.dispose())",
      "release(() => caseController.dispose())",
      "release(() => chromeController.dispose())",
      "release(() => workController.dispose())",
      "release(disposeScrollEngine)",
      "release(restoreApplicationBaseline)",
    ];
    for (const step of cleanup) expect(bootstrap).toContain(step);
    for (let index = 1; index < cleanup.length; index += 1) {
      expect(bootstrap.lastIndexOf(cleanup[index - 1] ?? "")).toBeLessThan(
        bootstrap.lastIndexOf(cleanup[index] ?? ""),
      );
    }
    // A throwing owned disposer is recorded, not propagated, so later owners
    // still run; the first failure is rethrown only after every attempt.
    expect(bootstrap).toContain("failure ??= { error }");
    expect(bootstrap.indexOf("if (failure !== undefined) throw failure.error"))
      .toBeGreaterThan(bootstrap.lastIndexOf("release(restoreApplicationBaseline)"));
    expect(bootstrap).toContain('window.removeEventListener("pagehide", onPageHide)');
    expect(bootstrap).toContain('window.removeEventListener("pageshow", onPageShow)');
    expect(bootstrap).toContain(
      'window.removeEventListener("b4r7x:webgl-fallback", onFallback)',
    );
    expect(bootstrap).toContain("window.clearTimeout(watchdog)");
    expect(bootstrap).toContain("cancelAnimationFrame(firstStartupFrame)");
    expect(bootstrap).toContain("cancelAnimationFrame(secondStartupFrame)");
  });

  test("startup rollback disposes every started child and preserves the original failure", () => {
    const bootstrap = moduleText("src/bootstrap.ts");
    const children = [
      "() => cases?.dispose()",
      "() => chrome?.dispose()",
      "() => work?.dispose()",
      "disposeScrollEngine",
      "restoreApplicationBaseline",
    ];
    const rollbackStart = bootstrap.indexOf("} catch (error: unknown) {");
    for (const child of children) {
      expect(bootstrap.indexOf(child, rollbackStart)).toBeGreaterThan(rollbackStart);
    }
    // The startup error is authoritative: each child cleanup runs inside a try
    // that swallows its own failure, and the original error is rethrown last.
    const swallow = bootstrap.indexOf("// The startup failure stays authoritative.");
    const rethrow = bootstrap.indexOf("throw error;");
    expect(swallow).toBeGreaterThan(rollbackStart);
    expect(rethrow).toBeGreaterThan(swallow);
  });

  test("case startup releases its controller when either startup step fails", () => {
    for (const failingStep of ["start", "scene"]) {
      const events: string[] = [];
      const failure = new Error(`${failingStep} failed`);
      const controller = {
        start(): void {
          events.push("start");
          if (failingStep === "start") throw failure;
        },
        setSceneAvailable(value: boolean): void {
          events.push(`scene:${String(value)}`);
          if (failingStep === "scene") throw failure;
        },
        dispose(): void {
          events.push("dispose");
        },
      };

      expect(() => initializeCaseController(controller)).toThrow(failure);
      expect(events).toEqual(
        failingStep === "start"
          ? ["start", "dispose"]
          : ["start", "scene:false", "dispose"],
      );
    }
  });

  test("case scroll lease acquires once and releases idempotently beside the controller", () => {
    const loader = moduleText("src/bootstrap/case-loader.ts");
    // One inline lease owner: acquire only while unlocked, release-and-null so
    // a repeated pause or resume is a no-op.
    expect(loader).toContain("let caseScrollLock: PageScrollLock | null = null;");
    expect(loader).toContain("caseScrollLock ??= acquireScrollLock()");
    expect(loader).toContain("caseScrollLock?.release()");
    expect(loader).toContain("caseScrollLock = null");
    // The single-use factory boundary is gone.
    expect(loader).not.toContain("createScrollLeaseControls");
    expect(moduleText("src/bootstrap/fallback.ts")).not.toContain("createScrollLeaseControls");
  });

});
