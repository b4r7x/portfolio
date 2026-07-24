import { afterEach, describe, expect, test, vi } from "vitest";

const { MockLenis, lenisInstances } = vi.hoisted(() => {
  type LenisListener = (event: unknown) => void;
  type ScrollToCall = { readonly target: unknown; readonly options: unknown };
  const lenisInstances: MockLenis[] = [];
  class MockLenis {
    isStopped = false;
    isScrolling: false | "smooth" | "native" = false;
    readonly scrollToCalls: ScrollToCall[] = [];
    private readonly listeners = new Map<string, Set<LenisListener>>();

    constructor() {
      lenisInstances.push(this);
    }

    on(event: string, listener: LenisListener): void {
      const bucket = this.listeners.get(event) ?? new Set();
      bucket.add(listener);
      this.listeners.set(event, bucket);
    }

    stop(): void {
      this.isStopped = true;
    }

    start(): void {
      this.isStopped = false;
    }

    scrollTo(target: unknown, options?: unknown): void {
      this.scrollToCalls.push({ target, options });
    }

    destroy(): void {
      this.listeners.clear();
    }

    raf(_time: number): void {}
  }
  return { MockLenis, lenisInstances };
});

vi.mock("lenis", () => ({
  default: MockLenis,
}));

import {
  acquireScrollLock,
  disposeScrollEngine,
  scrollToPosition,
  startScrollEngine,
} from "./page-scroll";

function stubBrowser(scrollY: number): ReturnType<typeof vi.fn> {
  const scrollTo = vi.fn();
  vi.stubGlobal("window", {
    matchMedia: vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
    scrollY,
    scrollTo,
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  return scrollTo;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("page scroll locks", () => {
  test("overlapping leases hold the native scroll path until the final release restores the engine", () => {
    const nativeScroll = stubBrowser(120);
    startScrollEngine();
    const engine = lenisInstances.at(-1);
    if (engine === undefined) throw new Error("The scroll engine was not created.");

    const first = acquireScrollLock();
    const second = acquireScrollLock();

    // Both leases held: a programmatic scroll bypasses the paused engine and
    // writes the position natively rather than through the Lenis lerp.
    scrollToPosition(400);
    expect(nativeScroll).toHaveBeenCalledWith({ top: 400, behavior: "auto" });
    expect(engine.scrollToCalls).toEqual([]);

    // One lease still outstanding: still paused, still native.
    first.release();
    nativeScroll.mockClear();
    scrollToPosition(410);
    expect(nativeScroll).toHaveBeenCalledWith({ top: 410, behavior: "auto" });
    expect(engine.scrollToCalls).toEqual([]);

    // Final release resumes the engine; scrolls now route through Lenis.
    engine.scrollToCalls.length = 0;
    nativeScroll.mockClear();
    second.release();
    scrollToPosition(700);
    expect(nativeScroll).not.toHaveBeenCalled();
    expect(engine.scrollToCalls.at(-1)).toEqual({ target: 700, options: undefined });

    // A repeated release of the already-released lease is inert: no second
    // resume, no re-synced position.
    const resumedCalls = engine.scrollToCalls.length;
    second.release();
    scrollToPosition(710);
    expect(engine.scrollToCalls).toHaveLength(resumedCalls + 1);
    expect(engine.scrollToCalls.at(-1)).toEqual({ target: 710, options: undefined });

    disposeScrollEngine();
  });

  test("disposal clears outstanding leases so a stale release cannot re-pause a restarted engine", () => {
    const nativeScroll = stubBrowser(0);

    startScrollEngine();
    const stale = acquireScrollLock();
    disposeScrollEngine();

    // The restarted engine runs immediately — no pause inherited across dispose.
    startScrollEngine();
    const engine = lenisInstances.at(-1);
    if (engine === undefined) throw new Error("The scroll engine was not recreated.");
    scrollToPosition(300);
    expect(nativeScroll).not.toHaveBeenCalled();
    expect(engine.scrollToCalls.at(-1)).toEqual({ target: 300, options: undefined });

    // The lease abandoned before disposal cannot resurrect the pause.
    engine.scrollToCalls.length = 0;
    stale.release();
    scrollToPosition(310);
    expect(nativeScroll).not.toHaveBeenCalled();
    expect(engine.scrollToCalls.at(-1)).toEqual({ target: 310, options: undefined });

    // A fresh lease on the restarted engine pauses it again (native path returns).
    acquireScrollLock();
    nativeScroll.mockClear();
    scrollToPosition(320);
    expect(nativeScroll).toHaveBeenCalledWith({ top: 320, behavior: "auto" });

    disposeScrollEngine();
  });
});
