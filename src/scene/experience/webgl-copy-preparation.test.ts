import { afterEach, describe, expect, test, vi } from "vitest";
import { PerspectiveCamera, Scene, WebGLRenderer } from "three";

const copyBoundary = vi.hoisted(() => ({
  create: vi.fn(),
}));

vi.mock("../journey/webgl-copy", () => ({
  WebGLCopy: class {
    static create = copyBoundary.create;
  },
}));

import { WebGLCopyPreparation } from "./webgl-copy-preparation";

function createMarkerElement(): {
  readonly dataset: Record<string, string | undefined>;
  readonly getAttribute: (name: string) => string | null;
  readonly removeAttribute: (name: string) => void;
  readonly setAttribute: (name: string, value: string) => void;
} {
  const attributes = new Map<string, string>();
  const dataset: Record<string, string | undefined> = {};
  Object.defineProperty(dataset, "webglCopy", {
    get: () => attributes.get("data-webgl-copy"),
    set: (value: unknown) => attributes.set("data-webgl-copy", String(value)),
  });
  return {
    dataset,
    getAttribute: (name) => attributes.get(name) ?? null,
    removeAttribute: (name) => attributes.delete(name),
    setAttribute: (name, value) => attributes.set(name, value),
  };
}

function createPreparation(): {
  readonly marker: ReturnType<typeof createMarkerElement>;
  readonly preparation: WebGLCopyPreparation;
  readonly render: ReturnType<typeof vi.fn>;
  readonly root: { readonly dataset: Record<string, string | undefined> };
  readonly crossSeam: () => void;
} {
  const marker = createMarkerElement();
  const root: { readonly dataset: Record<string, string | undefined> } = { dataset: {} };
  vi.stubGlobal("document", {
    documentElement: root,
    querySelectorAll: () => [marker],
  });
  vi.stubGlobal("window", globalThis);
  // A Set mirrors the DOM's identical-listener dedupe, which the preparation
  // relies on to rebind unconditionally on every start.
  const seamListeners = new Set<() => void>();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: (_type: string, listener: () => void) => seamListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => seamListeners.delete(listener),
  }));
  const render = vi.fn();
  const preparation = new WebGLCopyPreparation({
    owner: {},
    scene: new Scene(),
    camera: new PerspectiveCamera(),
    renderer: Object.create(WebGLRenderer.prototype),
    requestRender: render,
  });
  return {
    marker,
    preparation,
    render,
    root,
    crossSeam: () => { for (const listener of [...seamListeners]) listener(); },
  };
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

afterEach(() => {
  copyBoundary.create.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("WebGLCopyPreparation", () => {
  test("publishes a copy that completes inside the cold-start budget", async () => {
    vi.useFakeTimers();
    const copy = { dispose: vi.fn(), warmup: vi.fn() };
    let settleCopy: ((value: typeof copy) => void) | undefined;
    copyBoundary.create.mockImplementationOnce(() => new Promise<typeof copy>((resolve) => {
      settleCopy = resolve;
    }));
    const { marker, preparation, render, root } = createPreparation();

    preparation.start();
    expect(marker.getAttribute("data-webgl-copy")).toBe("");

    await vi.advanceTimersByTimeAsync(14_999);
    if (settleCopy === undefined) throw new Error("The copy boundary did not start.");
    settleCopy(copy);
    await flushPromises();

    expect(preparation.value).toBe(copy);
    expect(root.dataset.webglCopyReady).toBe("true");
    expect(copy.warmup).toHaveBeenCalledOnce();
    expect(render).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(1);
    await flushPromises();
    expect(copy.dispose).not.toHaveBeenCalled();
  });

  test("aborts an over-budget copy, restores its DOM state and says so", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let signal: AbortSignal | undefined;
    copyBoundary.create.mockImplementationOnce((options: { readonly signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise((_, reject) => {
        options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
      });
    });
    const { marker, preparation, render, root } = createPreparation();

    preparation.start();
    expect(marker.getAttribute("data-webgl-copy")).toBe("");

    await vi.advanceTimersByTimeAsync(15_000);
    await flushPromises();

    expect(signal?.aborted).toBe(true);
    expect(preparation.value).toBeNull();
    expect(marker.getAttribute("data-webgl-copy")).toBeNull();
    expect(root.dataset.webglCopyReady).toBeUndefined();
    expect(render).not.toHaveBeenCalled();
    // A failed build degrades visibly-documented, never silently.
    expect(warn).toHaveBeenCalledOnce();
  });

  test("publishes a replacement copy after an earlier attempt aborts", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const copy = { dispose: vi.fn(), warmup: vi.fn() };
    copyBoundary.create
      .mockImplementationOnce((options: { readonly signal: AbortSignal }) => new Promise((_, reject) => {
        options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
      }))
      .mockImplementationOnce(() => Promise.resolve(copy));
    const { marker, preparation, render, root } = createPreparation();

    preparation.start();
    await vi.advanceTimersByTimeAsync(15_000);
    await flushPromises();
    expect(preparation.value).toBeNull();
    expect(marker.getAttribute("data-webgl-copy")).toBeNull();

    preparation.start();
    await flushPromises();

    expect(preparation.value).toBe(copy);
    expect(root.dataset.webglCopyReady).toBe("true");
    expect(copy.warmup).toHaveBeenCalledOnce();
    expect(render).toHaveBeenCalledOnce();
  });

  test("re-arms a failed session when the viewport crosses the mobile seam", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const copy = { dispose: vi.fn(), warmup: vi.fn() };
    copyBoundary.create
      .mockImplementationOnce(() => Promise.reject(new Error("copy build failed")))
      .mockImplementationOnce(() => Promise.resolve(copy));
    const { marker, preparation, root, crossSeam } = createPreparation();

    preparation.start();
    await flushPromises();
    expect(preparation.value).toBeNull();
    expect(root.dataset.webglCopyReady).toBeUndefined();

    crossSeam();
    await flushPromises();

    expect(preparation.value).toBe(copy);
    expect(root.dataset.webglCopyReady).toBe("true");
    expect(marker.getAttribute("data-webgl-copy")).toBe("");
  });

  test("rebuilds a published copy on a seam crossing and stops after dispose", async () => {
    vi.useFakeTimers();
    const first = { dispose: vi.fn(), warmup: vi.fn() };
    const second = { dispose: vi.fn(), warmup: vi.fn() };
    copyBoundary.create
      .mockImplementationOnce(() => Promise.resolve(first))
      .mockImplementationOnce(() => Promise.resolve(second));
    const { preparation, root, crossSeam } = createPreparation();

    preparation.start();
    await flushPromises();
    expect(preparation.value).toBe(first);

    // The other profile renders a different stamped set, so the standing copy
    // must be rebuilt, not resized.
    crossSeam();
    await flushPromises();
    expect(first.dispose).toHaveBeenCalled();
    expect(preparation.value).toBe(second);
    expect(root.dataset.webglCopyReady).toBe("true");

    preparation.dispose();
    crossSeam();
    await flushPromises();
    expect(copyBoundary.create).toHaveBeenCalledTimes(2);
  });
});
