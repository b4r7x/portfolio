import { afterEach, describe, expect, it, vi } from "vitest";
import type { CaseEnhancementTargets } from "./contract";
import { createCaseEnhancement } from "./controller";

describe("createCaseEnhancement", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("disposes the drain when ambient construction fails", () => {
    vi.stubGlobal("document", {
      createElement: () => ({ width: 0, height: 0, getContext: () => ({}) }),
    });
    const drainContext = { clearRect: vi.fn() };
    const drainCanvas = { getContext: () => drainContext } as unknown as HTMLCanvasElement;
    const ambientCanvas = { getContext: () => null } as unknown as HTMLCanvasElement;
    const targets = { drainCanvas, ambientCanvas } as unknown as CaseEnhancementTargets;

    expect(() => createCaseEnhancement(targets)).toThrow(/ambient/);
    expect(drainContext.clearRect).toHaveBeenCalled();
  });
});
