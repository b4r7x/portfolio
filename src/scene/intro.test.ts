import { describe, expect, test, vi } from "vitest";
import { createIntroController } from "./intro";

describe("createIntroController", () => {
  test.each(["wheel", "touchstart"])("fast-forwards to the fully printed, revealed hero when the first %s arrives before GSAP's first tick", async (eventType) => {
    const properties = new Map<string, string>();
    const root = {
      dataset: {},
      style: {
        overflow: "",
        setProperty(property: string, value: string): void {
          properties.set(property, value);
        },
        removeProperty(property: string): string {
          if (property === "overflow") this.overflow = "";
          properties.delete(property);
          return "";
        },
      },
    } as unknown as HTMLElement;
    const inputTarget = new EventTarget();
    const controller = createIntroController({
      root,
      inputTarget: inputTarget as unknown as Window,
      reducedMotion: { matches: false } as MediaQueryList,
      channels: { storm: 0, assemble: 0, pulse: 0, print: 0, reveal: 0, impact: 0 },
      readStartContext: () => ({
        mobile: false,
        scrollY: 0,
        viewportHeight: 900,
        caseOpen: false,
        domAlreadySettled: false,
      }),
      pausePageScroll: () => {},
      resumePageScroll: () => {},
      requestFrame: () => {},
    });

    try {
      controller.start();
      inputTarget.dispatchEvent(new Event(eventType));

      expect(root.style.overflow).toBe("hidden");
      await vi.waitFor(() => expect(root.dataset.introState).toBe("settled"), { timeout: 2_500 });
      expect(root.style.overflow).toBe("");
      // The settled hero must publish both terminal print/reveal values the
      // production CSS reads to show the fully inked, revealed hero.
      expect(properties.get("--hero-print")).toBe("1");
      expect(properties.get("--hero-reveal")).toBe("1");
    } finally {
      controller.dispose();
    }
  });
});
