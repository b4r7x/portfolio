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

  test("pins native touch scrolling while locked and releases it on dispose", () => {
    const root = {
      dataset: {},
      style: {
        overflow: "",
        touchAction: "",
        setProperty(): void {},
        removeProperty(property: string): string {
          if (property === "overflow") this.overflow = "";
          if (property === "touch-action") this.touchAction = "";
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
        mobile: true,
        scrollY: 0,
        viewportHeight: 800,
        caseOpen: false,
        domAlreadySettled: false,
      }),
      pausePageScroll: () => {},
      resumePageScroll: () => {},
      requestFrame: () => {},
    });

    controller.start();
    const duringLock = new Event("touchmove", { cancelable: true });
    inputTarget.dispatchEvent(duringLock);
    expect(duringLock.defaultPrevented).toBe(true);
    expect(root.style.touchAction).toBe("none");

    controller.dispose();
    expect(root.style.touchAction).toBe("");
    const afterRelease = new Event("touchmove", { cancelable: true });
    inputTarget.dispatchEvent(afterRelease);
    expect(afterRelease.defaultPrevented).toBe(false);
  });

  test("retains the assemble-only scroll lock while the settled DOM completes", () => {
    const root = {
      dataset: { introState: "settled" },
      style: {
        overflow: "",
        touchAction: "",
        setProperty(): void {},
        removeProperty(property: string): string {
          if (property === "overflow") this.overflow = "";
          if (property === "touch-action") this.touchAction = "";
          return "";
        },
      },
    } as unknown as HTMLElement;
    const controller = createIntroController({
      root,
      inputTarget: new EventTarget() as unknown as Window,
      reducedMotion: { matches: false } as MediaQueryList,
      channels: { storm: 1, assemble: 0, pulse: 0, print: 1, reveal: 1, impact: 0 },
      readStartContext: () => ({
        mobile: false,
        scrollY: 0,
        viewportHeight: 900,
        caseOpen: false,
        domAlreadySettled: true,
      }),
      pausePageScroll: () => {},
      resumePageScroll: () => {},
      requestFrame: () => {},
    });

    controller.start();

    expect(root.dataset.introState).toBe("settled");
    expect(controller.ownsScrollLock()).toBe(true);
    expect(root.style.overflow).toBe("hidden");

    controller.dispose();

    expect(controller.ownsScrollLock()).toBe(false);
    expect(root.style.overflow).toBe("");
  });
});
