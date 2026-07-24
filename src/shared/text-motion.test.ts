import { afterEach, describe, expect, it, vi } from "vitest";
import { bindGlyphRoll, createDecode } from "./text-motion";

type Listener = () => void;

class MockElement {
  textContent = "";
  parentElement: MockElement | null = null;
  private readonly listeners = new Map<string, Set<Listener>>();

  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener();
  }
}

class MockMediaQuery {
  constructor(public matches: boolean) {}
}

const clock = { now: 0 };
const pendingFrames = new Map<number, FrameRequestCallback>();
let nextFrameHandle = 0;

function installFrameHarness(): void {
  clock.now = 0;
  pendingFrames.clear();
  nextFrameHandle = 0;
  vi.stubGlobal("performance", { now: () => clock.now });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    nextFrameHandle += 1;
    pendingFrames.set(nextFrameHandle, callback);
    return nextFrameHandle;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => {
    pendingFrames.delete(handle);
  });
}

function runNextFrame(atMs: number): void {
  clock.now = atMs;
  const scheduled = [...pendingFrames.values()];
  pendingFrames.clear();
  for (const callback of scheduled) callback(atMs);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bindGlyphRoll", () => {
  it("settles the label to its resting text when reduced motion turns on mid-roll", () => {
    installFrameHarness();
    const owner = new MockElement();
    const label = new MockElement();
    label.parentElement = owner;
    label.textContent = "MENU";
    const reducedMotion = new MockMediaQuery(false);

    const roll = bindGlyphRoll(
      label as unknown as HTMLElement,
      reducedMotion as unknown as MediaQueryList,
      { pinLabel: false },
    );

    owner.dispatch("pointerenter");
    runNextFrame(100);
    expect(label.textContent).not.toBe("MENU");

    reducedMotion.matches = true;
    runNextFrame(200);

    expect(label.textContent).toBe("MENU");
    expect(pendingFrames.size).toBe(0);

    roll.dispose();
  });
});

describe("createDecode", () => {
  it("settles to the target text and fires onSettle when reduced motion turns on mid-decode", () => {
    installFrameHarness();
    const element = new MockElement();
    const reducedMotion = new MockMediaQuery(false);
    const decode = createDecode(
      element as unknown as HTMLElement,
      reducedMotion as unknown as MediaQueryList,
    );

    let settledCount = 0;
    decode.decodeTo("READY", () => {
      settledCount += 1;
    });

    runNextFrame(10);
    expect(element.textContent).not.toBe("READY");
    expect(settledCount).toBe(0);

    reducedMotion.matches = true;
    runNextFrame(20);

    expect(element.textContent).toBe("READY");
    expect(settledCount).toBe(1);
    expect(pendingFrames.size).toBe(0);
  });
});
