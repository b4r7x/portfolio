import { afterEach, describe, expect, it, vi } from "vitest";
import { attach } from "./media-develop";

type GlMock = { gl: WebGL2RenderingContext; calls: Record<string, number> };

function makeGl(): GlMock {
  const calls: Record<string, number> = {};
  const cache = new Map<string, ReturnType<typeof vi.fn>>();
  const truthy = new Set([
    "createShader",
    "createProgram",
    "createBuffer",
    "createTexture",
    "getUniformLocation",
    "getAttribLocation",
  ]);
  const gl = new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string") return undefined;
        if (/^[A-Z][A-Z0-9_]*$/u.test(prop)) return 1;
        let fn = cache.get(prop);
        if (fn === undefined) {
          fn = vi.fn((..._args: unknown[]) => {
            calls[prop] = (calls[prop] ?? 0) + 1;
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
  return { gl, calls };
}

function make2dContext(): Record<string, unknown> {
  return {
    fillStyle: "",
    textAlign: "",
    textBaseline: "",
    font: "",
    fillText: vi.fn(),
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    drawImage: vi.fn(),
  };
}

class FakeVideo {
  paused = true;
  ended = false;
  readyState = 2;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  private readonly listeners = new Map<string, Array<() => void>>();
  addEventListener(type: string, callback: () => void): void {
    const bucket = this.listeners.get(type) ?? [];
    bucket.push(callback);
    this.listeners.set(type, bucket);
  }
  removeEventListener = vi.fn();
  emit(type: string): void {
    for (const callback of this.listeners.get(type) ?? []) callback();
  }
}

function makeContainer(): HTMLElement {
  return {
    clientWidth: 100,
    clientHeight: 100,
    getBoundingClientRect: () => ({ width: 100, height: 100 }),
    appendChild: vi.fn(),
  } as unknown as HTMLElement;
}

function stubBrowser(provideGl: WebGL2RenderingContext | null): {
  canvases: Array<{ remove: ReturnType<typeof vi.fn> }>;
  frames: FrameRequestCallback[];
} {
  const canvases: Array<{ remove: ReturnType<typeof vi.fn> }> = [];
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("document", {
    createElement: (tag: string) => {
      if (tag === "canvas") {
        const canvas = {
          width: 0,
          height: 0,
          style: {},
          className: "",
          setAttribute: vi.fn(),
          remove: vi.fn(),
          getBoundingClientRect: () => ({ width: 100, height: 100 }),
          getContext: (type: string) => (type === "webgl2" ? provideGl : make2dContext()),
        };
        canvases.push(canvas);
        return canvas;
      }
      return { style: {}, setAttribute: vi.fn(), append: vi.fn(), appendChild: vi.fn() };
    },
  });
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  vi.stubGlobal("performance", { now: () => 0 });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal("HTMLVideoElement", FakeVideo);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  return { canvases, frames };
}

describe("attach media develop", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("removes its canvas and preserves native media when WebGL2 is unavailable", () => {
    const { canvases } = stubBrowser(null);
    const container = makeContainer();
    const source = new FakeVideo() as unknown as HTMLVideoElement;

    expect(() => attach(container, source)).toThrow("media-develop: WebGL2 unavailable");
    expect(canvases[0].remove).toHaveBeenCalled();
  });

  it("uploads a paused video once and re-uploads only when a new frame arrives", () => {
    const { gl, calls } = makeGl();
    const { frames } = stubBrowser(gl);
    const container = makeContainer();
    const video = new FakeVideo();
    const handle = attach(container, video as unknown as HTMLVideoElement, { reducedMotion: false });

    handle.setLens(10, 10);
    for (let i = 0; i < 6; i += 1) {
      frames.shift()?.(i);
    }
    expect(calls.texSubImage2D ?? 0).toBe(0);

    video.emit("seeked");
    frames.shift()?.(99);
    expect(calls.texSubImage2D).toBe(1);

    handle.destroy();
  });
});
