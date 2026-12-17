import { arrived } from "../app/loader";
import type { SceneFrame } from "../scene/frame";
import type { Renderer } from "../scene/renderer";
import { afterPaint } from "./entrance";

// Keep the interface independent of WebGL. In particular a rejected module
// load, a worker that never answers and a failed restore all leave the same
// fully navigable document.
export function startGraphics(canvas: HTMLCanvasElement, fonts: Promise<unknown>, reduced: boolean) {
  const session = new AbortController();
  const { signal } = session;
  let renderer: Renderer | undefined;
  let timeout: number | undefined;
  let resolve: () => void;
  const ready = new Promise<void>((done) => {
    resolve = done;
  });

  function dispose() {
    clearTimeout(timeout);
    session.abort();
    renderer = undefined;
    resolve();
  }

  function fail(error: unknown) {
    if (signal.aborted) return;
    console.warn("Scene unavailable", error);
    document.documentElement.classList.add("fallback");
    canvas.hidden = true;
    canvas.style.display = "none";
    dispose();
  }

  function watch() {
    clearTimeout(timeout);
    // Shader preparation waits for animation frames, suspended in hidden tabs.
    if (!document.hidden && !signal.aborted) {
      timeout = window.setTimeout(() => fail(new Error("Scene preparation stalled")), 12_000);
    }
  }

  function progress(value: number) {
    if (signal.aborted) return;
    watch();
    arrived(value);
  }

  async function mount() {
    progress(0.18);
    const { prepareRenderer } = await import("../scene/renderer");
    signal.throwIfAborted();
    const scene = await prepareRenderer({ canvas, fonts, progress, reduced, signal, onError: fail });
    // Let the last geometry update reach the screen before the page clock
    // can submit the first expensive GPU frame.
    await afterPaint(signal);
    if (signal.aborted) {
      scene.dispose();
      return;
    }
    progress(0.9);
    renderer = scene;
    canvas.style.opacity = "1";
    await scene.firstFrame;
    if (signal.aborted) return;
    clearTimeout(timeout);
    document.removeEventListener("visibilitychange", watch);
    resolve();
  }

  document.addEventListener("visibilitychange", watch, { signal });
  void mount().catch(fail);
  return { ready, draw: (frame: SceneFrame) => renderer?.draw(frame), dispose };
}

export type Graphics = ReturnType<typeof startGraphics>;
