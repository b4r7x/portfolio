import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePaperEdgeDirection, type CaseEnhancementTargets } from "./contract";
import { createMediaLifecycle } from "./media-lifecycle";

function makeGl(): WebGL2RenderingContext {
  const cache = new Map<string, ReturnType<typeof vi.fn>>();
  const truthy = new Set([
    "createShader",
    "createProgram",
    "createBuffer",
    "createTexture",
    "getUniformLocation",
    "getAttribLocation",
  ]);
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string") return undefined;
        if (/^[A-Z][A-Z0-9_]*$/u.test(prop)) return 1;
        let fn = cache.get(prop);
        if (fn === undefined) {
          fn = vi.fn(() => {
            if (truthy.has(prop)) return {};
            if (prop === "getShaderParameter" || prop === "getProgramParameter") return true;
            return undefined;
          });
          cache.set(prop, fn);
        }
        return fn;
      },
    },
  ) as unknown as WebGL2RenderingContext;
}

class FakeVideo {
  paused = true;
  ended = false;
  readyState = 2;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
}

type IntersectionEntryStub = { isIntersecting: boolean };
type ObserverStub = { callback: (entries: IntersectionEntryStub[], observer: ObserverStub) => void };

function makeFrame(source: FakeVideo): HTMLElement {
  return {
    querySelector: () => source,
    appendChild: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    getBoundingClientRect: () => ({ width: 100, height: 100, left: 0, top: 0 }),
    clientWidth: 100,
    clientHeight: 100,
  } as unknown as HTMLElement;
}

function makeTargets(getFrame: () => HTMLElement, finePointer: boolean): CaseEnhancementTargets {
  return {
    mediaRoot: { querySelector: () => getFrame() },
    mediaCaption: { append: vi.fn() },
    finePointer: { matches: finePointer },
  } as unknown as CaseEnhancementTargets;
}

function stubBrowser(): { observers: ObserverStub[]; canvasCount: () => number } {
  const gl = makeGl();
  const observers: ObserverStub[] = [];
  let canvases = 0;
  vi.stubGlobal("document", {
    createElement: (tag: string) => {
      if (tag === "canvas") {
        canvases += 1;
        return {
          width: 0,
          height: 0,
          style: {},
          className: "",
          setAttribute: vi.fn(),
          remove: vi.fn(),
          getBoundingClientRect: () => ({ width: 100, height: 100 }),
          getContext: (type: string) => (type === "webgl2" ? gl : make2dContext()),
        };
      }
      return {
        style: {},
        className: "",
        textContent: "",
        setAttribute: vi.fn(),
        append: vi.fn(),
        appendChild: vi.fn(),
        remove: vi.fn(),
      };
    },
  });
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  vi.stubGlobal("performance", { now: () => 0 });
  vi.stubGlobal("HTMLVideoElement", FakeVideo);
  vi.stubGlobal("HTMLImageElement", class {});
  vi.stubGlobal("PointerEvent", class {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      callback: ObserverStub["callback"];
      constructor(callback: ObserverStub["callback"]) {
        this.callback = callback;
        observers.push(this);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  return { observers, canvasCount: () => canvases };
}

function make2dContext(): Record<string, unknown> {
  return {
    fillStyle: "",
    textAlign: "",
    textBaseline: "",
    font: "",
    fillText: vi.fn(),
  };
}

describe("createMediaLifecycle", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds no WebGL pipeline when reduced motion is requested", () => {
    const env = stubBrowser();
    const lifecycle = createMediaLifecycle(makeTargets(() => makeFrame(new FakeVideo()), true), () => true);
    lifecycle.mount();
    expect(env.canvasCount()).toBe(0);
  });

  it("builds no WebGL pipeline on a coarse pointer", () => {
    const env = stubBrowser();
    const lifecycle = createMediaLifecycle(makeTargets(() => makeFrame(new FakeVideo()), false), () => false);
    lifecycle.mount();
    expect(env.canvasCount()).toBe(0);
  });

  it("develops media for a fine-pointer, motion-enabled session", () => {
    const env = stubBrowser();
    const lifecycle = createMediaLifecycle(makeTargets(() => makeFrame(new FakeVideo()), true), () => false);
    lifecycle.mount();
    expect(env.canvasCount()).toBeGreaterThan(0);
  });

  it("ignores a queued observer delivery from a released case", () => {
    const env = stubBrowser();
    const videoB = new FakeVideo();
    const frameA = makeFrame(new FakeVideo());
    const frameB = makeFrame(videoB);
    let current = frameA;
    const lifecycle = createMediaLifecycle(makeTargets(() => current, true), () => false);

    lifecycle.mount();
    current = frameB;
    lifecycle.mount();

    env.observers[0].callback([{ isIntersecting: true }], env.observers[0]);
    expect(videoB.play).not.toHaveBeenCalled();

    env.observers[1].callback([{ isIntersecting: true }], env.observers[1]);
    expect(videoB.play).toHaveBeenCalledTimes(1);
  });
});

describe("parsePaperEdgeDirection", () => {
  it("maps the top edge downward and the bottom edge upward", () => {
    expect(parsePaperEdgeDirection("top")).toBe("down");
    expect(parsePaperEdgeDirection("bottom")).toBe("up");
  });

  it("rejects unknown orientations instead of defaulting to a direction", () => {
    expect(parsePaperEdgeDirection(undefined)).toBeNull();
    expect(parsePaperEdgeDirection("sideways")).toBeNull();
  });
});
