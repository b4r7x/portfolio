import { describe, expect, test } from "vitest";
import { installSceneDiagnostics } from "../../../src/scene/diagnostics";
import type { PortfolioDiagnostics } from "../../../src/shared/portfolio-diagnostics";

function stub(label: string): PortfolioDiagnostics {
  return {
    freezeMotion: () => {},
    setThemePreview: () => {},
    setGlyphContourDebugMode: () => {},
    getGlyphContourDiagnostics: () => ({
      enabled: false,
      resourcesAllocated: false,
      targetWidth: 0,
      targetHeight: 0,
      allocationCount: 0,
      resizeCount: 0,
      maskRenderCount: 0,
      targetId: 0,
      strength: 0,
    }),
    readGlyphMaskDiagnostics: () => ({ maximumAlpha: 0, coveredPixels: 0 }),
    getPixelTrailDiagnostics: () => ({
      energy: 0,
      pointerEnabled: false,
      simulationReady: false,
      displacementPassEnabled: false,
    }),
    getRendererTextureCount: () => 0,
    probeGlyphRendererStateRestoration: () => true,
    requestFrame: () => {},
    readScrollSmoothing: () => ({ target: 0, position: 0 }),
    readOrganismPose: () => ({
      statePosition: 0,
      x: 0,
      y: 0,
      scale: 1,
      cameraZ: 0,
      cameraFov: 0,
    }),
    label,
  } as PortfolioDiagnostics & { label: string };
}

describe("scene diagnostic installation", () => {
  test("symmetric install and dispose preserves the active owner", () => {
    const target = {} as Window & { __portfolioDiagnostics?: PortfolioDiagnostics };
    const owner = stub("owner");
    const cleanup = installSceneDiagnostics({ target, enabled: true, diagnostics: owner });
    expect(target.__portfolioDiagnostics).toBe(owner);
    cleanup();
    expect(target.__portfolioDiagnostics).toBeUndefined();
  });

  test("a superseded owner's cleanup preserves the newer active owner", () => {
    const target = {} as Window & { __portfolioDiagnostics?: PortfolioDiagnostics };
    const first = stub("first");
    const second = stub("second");
    const disposeFirst = installSceneDiagnostics({ target, enabled: true, diagnostics: first });
    const disposeSecond = installSceneDiagnostics({ target, enabled: true, diagnostics: second });
    expect(target.__portfolioDiagnostics).toBe(second);

    disposeFirst();
    expect(target.__portfolioDiagnostics).toBe(second);

    disposeSecond();
    expect(target.__portfolioDiagnostics).toBeUndefined();
  });

  test("disabled installation is a no-op", () => {
    const target = {} as Window & { __portfolioDiagnostics?: PortfolioDiagnostics };
    const cleanup = installSceneDiagnostics({
      target,
      enabled: false,
      diagnostics: stub("unused"),
    });
    cleanup();
    expect(target.__portfolioDiagnostics).toBeUndefined();
  });
});
