import { CaseAmbient } from "./ambient";
import type {
  CaseEnhancement,
  CaseEnhancementOpenContext,
  CaseEnhancementTargets,
  CaseEnhancementViewport,
} from "./contract";
import { GlyphDrain, PAPER_EDGE_HEIGHT, paintPaperEdge } from "./glyph-drain";
import { createMediaLifecycle } from "./media-lifecycle";

// The shutter cut owns the landing⇄case cover (2026-08-06): nothing paints
// into the drain canvas any more and the case type keeps its stylesheet ink.
// The ambient dust materializes once the blades have released onto the black
// ground.
const AMBIENT_START = 0.6;
const AMBIENT_END = 0.92;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(value: number): number {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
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
    targets.view.style.setProperty(
      "--case-ambient",
      smoothstep((progress - AMBIENT_START) / (AMBIENT_END - AMBIENT_START)).toFixed(3),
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
      return { progress };
    },
    close() {
      ambient.stop();
      mediaLifecycle.release();
      drain.clear();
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
      targets.view.style.removeProperty("--case-ambient");
      context = null;
    },
  };
}
