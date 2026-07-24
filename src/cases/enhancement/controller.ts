import { CaseAmbient } from "./ambient";
import type {
  CaseEnhancement,
  CaseEnhancementOpenContext,
  CaseEnhancementTargets,
  CaseEnhancementViewport,
} from "./contract";
import { GlyphDrain, PAPER_EDGE_HEIGHT, paintPaperEdge } from "./glyph-drain";
import { createMediaLifecycle } from "./media-lifecycle";

const DRAIN_WINDOW = 0.65;
const DRAIN_EXIT_START = 0.7;
const DRAIN_EXIT_END = 0.94;
const FLIP_START = 0.08;
const FLIP_END = 0.8;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(value: number): number {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function expoInOut(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value < 0.5
    ? 2 ** (20 * value - 11)
    : (2 - 2 ** (-20 * value + 10)) / 2;
}

export function createCaseEnhancement(targets: CaseEnhancementTargets): CaseEnhancement {
  const drain = new GlyphDrain(targets.drainCanvas);
  let ambient: CaseAmbient;
  try {
    ambient = new CaseAmbient(targets.ambientCanvas);
  } catch (error: unknown) {
    drain.dispose();
    throw error;
  }
  const narrow = window.matchMedia("(max-width: 52rem)");
  let context: CaseEnhancementOpenContext | null = null;
  let progress = 0;
  let reduced = false;
  let disposed = false;
  const mediaLifecycle = createMediaLifecycle(targets, () => reduced);

  // One case-local ambient policy over reduced motion, width, and pointer.
  // Every open, preference change, and capability change routes through here.
  const ambientEligible = (): boolean =>
    context !== null && targets.finePointer.matches && !narrow.matches;

  const syncAmbient = (): void => {
    if (disposed || !ambientEligible()) {
      ambient.stop();
      return;
    }
    if (reduced) ambient.settle();
    else ambient.start();
  };

  const onAmbientPolicyChange = (): void => syncAmbient();
  narrow.addEventListener("change", onAmbientPolicyChange);
  targets.finePointer.addEventListener("change", onAmbientPolicyChange);

  const render = (): void => {
    if (disposed || context === null) return;
    const wipe = clamp(progress / DRAIN_WINDOW);
    const exit = clamp((progress - DRAIN_EXIT_START) / (DRAIN_EXIT_END - DRAIN_EXIT_START));
    drain.render(wipe, exit, performance.now());
    const interpolation = expoInOut(clamp((progress - FLIP_START) / (FLIP_END - FLIP_START)));
    const x = context.titlePath.from.x
      + (context.titlePath.to.x - context.titlePath.from.x) * interpolation;
    const y = context.titlePath.from.y
      + (context.titlePath.to.y - context.titlePath.from.y) * interpolation;
    const coverage = drain.coverageAt(x, y, wipe);
    const ink = Math.round((context.darkOrigin ? 255 : 35) + (255 - (context.darkOrigin ? 255 : 35)) * coverage);
    targets.title.style.color = `rgb(${ink}, ${ink}, ${ink})`;
    targets.view.style.setProperty(
      "--case-ambient",
      smoothstep((progress - DRAIN_EXIT_START) / (DRAIN_EXIT_END - DRAIN_EXIT_START)).toFixed(3),
    );
  };

  const resize = (next: CaseEnhancementViewport): void => {
    if (disposed) return;
    drain.resize(next.width, next.height, next.dpr);
    ambient.resize(next.width, next.height, next.dpr);
    const exclusion = next.exclusion;
    if (exclusion !== null) {
      ambient.setExclusion(exclusion.left, exclusion.top, exclusion.width, exclusion.height);
    }
    for (const edge of targets.paperEdges) {
      edge.canvas.style.height = `${PAPER_EDGE_HEIGHT}px`;
      const bounds = edge.canvas.getBoundingClientRect();
      paintPaperEdge(
        edge.canvas,
        bounds.width > 0 ? bounds.width : next.width,
        next.dpr,
        edge.direction,
      );
    }
    render();
  };

  return {
    open(next) {
      if (disposed) return;
      context = next;
      drain.setDarkOrigin(next.darkOrigin);
      if (next.origin !== null) drain.setOrigin(next.origin.x, next.origin.y);
      resize(next.viewport);
      ambient.setScrollTop(next.scrollTop);
      syncAmbient();
      mediaLifecycle.mount();
    },
    resize,
    setScrollTop(next) {
      ambient.setScrollTop(next);
    },
    setTransitionProgress(next) {
      progress = clamp(next);
      render();
    },
    inspect() {
      return {
        progress,
        coverageAt: (x, y) => drain.coverageAt(x, y, clamp(progress / DRAIN_WINDOW)),
        alphaAt: (x, y) => drain.alphaAt(x, y),
      };
    },
    close() {
      ambient.stop();
      mediaLifecycle.release();
      drain.clear();
      targets.title.style.removeProperty("color");
      targets.view.style.removeProperty("--case-ambient");
      context = null;
    },
    setReduced(next) {
      if (reduced === next) return;
      reduced = next;
      if (next) {
        const video = targets.mediaRoot.querySelector("video");
        if (video instanceof HTMLVideoElement) video.pause();
      }
      syncAmbient();
      if (context !== null) mediaLifecycle.mount();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      narrow.removeEventListener("change", onAmbientPolicyChange);
      targets.finePointer.removeEventListener("change", onAmbientPolicyChange);
      mediaLifecycle.release();
      ambient.dispose();
      drain.dispose();
      targets.title.style.removeProperty("color");
      targets.view.style.removeProperty("--case-ambient");
      context = null;
    },
  };
}
