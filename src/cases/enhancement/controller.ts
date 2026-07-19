import type { PortfolioProject } from "../../shared/projects";
import { CaseAmbient } from "./ambient";
import { GlyphDrain, PAPER_EDGE_HEIGHT, paintPaperEdge } from "./glyph-drain";
import { attach as attachMediaDevelop, type MediaDevelopHandle } from "./media-develop";

const DRAIN_WINDOW = 0.65;
const DRAIN_EXIT_START = 0.7;
const DRAIN_EXIT_END = 0.94;
const FLIP_START = 0.08;
const FLIP_END = 0.8;

export type CaseEnhancementTargets = {
  readonly view: HTMLElement;
  readonly ambientCanvas: HTMLCanvasElement;
  readonly drainCanvas: HTMLCanvasElement;
  readonly paperEdges: readonly HTMLCanvasElement[];
  readonly mediaRoot: HTMLElement;
  readonly mediaCaption: HTMLElement;
  readonly title: HTMLHeadingElement;
  readonly finePointer: MediaQueryList;
};

export type CaseEnhancementViewport = {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly exclusion: DOMRectReadOnly | null;
};

export type CaseEnhancementOpenContext = {
  readonly project: PortfolioProject;
  readonly origin: Readonly<{ x: number; y: number }> | null;
  readonly darkOrigin: boolean;
  readonly titlePath: Readonly<{
    readonly from: Readonly<{ x: number; y: number }>;
    readonly to: Readonly<{ x: number; y: number }>;
  }>;
  readonly viewport: CaseEnhancementViewport;
  readonly scrollTop: number;
};

export type CaseEnhancementDiagnostics = {
  readonly progress: number;
  coverageAt(x: number, y: number): number;
  alphaAt(x: number, y: number): number;
};

export type CaseEnhancement = {
  open(context: CaseEnhancementOpenContext): void;
  resize(viewport: CaseEnhancementViewport): void;
  setScrollTop(scrollTop: number): void;
  setTransitionProgress(progress: number): void;
  inspect(): CaseEnhancementDiagnostics;
  close(): void;
  setReduced(value: boolean): void;
  dispose(): void;
};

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
  const ambient = new CaseAmbient(targets.ambientCanvas);
  const narrow = window.matchMedia("(max-width: 52rem)");
  let context: CaseEnhancementOpenContext | null = null;
  let progress = 0;
  let scrollTop = 0;
  let reduced = false;
  let disposed = false;
  let media: MediaDevelopHandle | null = null;
  let mediaObserver: IntersectionObserver | null = null;
  let mediaLens: HTMLSpanElement | null = null;
  const mediaListeners: Array<readonly [HTMLElement, string, EventListener]> = [];

  const releaseMedia = (): void => {
    mediaObserver?.disconnect();
    mediaObserver = null;
    for (const [node, event, listener] of mediaListeners) node.removeEventListener(event, listener);
    mediaListeners.length = 0;
    media?.destroy();
    media = null;
    mediaLens?.remove();
    mediaLens = null;
  };

  const mountMedia = (): void => {
    releaseMedia();
    const frame = targets.mediaRoot.querySelector<HTMLElement>("[data-media-develop]");
    const source = frame?.querySelector("video, img");
    if (frame === null || frame === undefined || !(source instanceof HTMLVideoElement || source instanceof HTMLImageElement)) return;
    try {
      media = attachMediaDevelop(frame, source, {
        theme: "black",
        reducedMotion: reduced || !targets.finePointer.matches,
      });
    } catch {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting) || media === null) return;
      const wasPaused = source instanceof HTMLVideoElement && source.paused;
      media.develop();
      if (wasPaused) source.pause();
      observer.disconnect();
      if (mediaObserver === observer) mediaObserver = null;
    }, { threshold: 0.55 });
    observer.observe(frame);
    mediaObserver = observer;

    if (!targets.finePointer.matches) return;
    const move: EventListener = (event) => {
      if (!(event instanceof PointerEvent) || event.pointerType === "touch" || media === null) return;
      const bounds = frame.getBoundingClientRect();
      media.setLens(event.clientX - bounds.left, event.clientY - bounds.top);
    };
    const leave: EventListener = () => media?.clearLens();
    frame.addEventListener("pointermove", move);
    frame.addEventListener("pointerleave", leave);
    mediaListeners.push([frame, "pointermove", move], [frame, "pointerleave", leave]);
    if (!reduced) {
      const lens = document.createElement("span");
      lens.className = "case-view__media-lens";
      lens.setAttribute("aria-hidden", "true");
      lens.textContent = "/ lens";
      mediaLens = lens;
      targets.mediaCaption.append(lens);
    }
  };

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
      edge.style.height = `${PAPER_EDGE_HEIGHT}px`;
      const bounds = edge.getBoundingClientRect();
      paintPaperEdge(
        edge,
        bounds.width > 0 ? bounds.width : next.width,
        next.dpr,
        edge.dataset.casePaperEdge === "top" ? "down" : "up",
      );
    }
    render();
  };

  return {
    open(next) {
      if (disposed) return;
      context = next;
      scrollTop = next.scrollTop;
      drain.setDarkOrigin(next.darkOrigin);
      if (next.origin !== null) drain.setOrigin(next.origin.x, next.origin.y);
      resize(next.viewport);
      ambient.setScrollTop(scrollTop);
      if (targets.finePointer.matches && !narrow.matches) ambient.start(reduced);
      mountMedia();
      render();
    },
    resize,
    setScrollTop(next) {
      scrollTop = next;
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
      releaseMedia();
      drain.clear();
      targets.title.style.removeProperty("color");
      targets.view.style.removeProperty("--case-ambient");
      context = null;
    },
    setReduced(next) {
      if (reduced === next) return;
      reduced = next;
      if (next) {
        ambient.stop();
        const video = targets.mediaRoot.querySelector("video");
        if (video instanceof HTMLVideoElement) video.pause();
      } else if (context !== null && targets.finePointer.matches && !narrow.matches) {
        ambient.start(false);
      }
      if (context !== null) mountMedia();
    },
    dispose() {
      if (disposed) return;
      releaseMedia();
      ambient.dispose();
      drain.dispose();
      targets.title.style.removeProperty("color");
      targets.view.style.removeProperty("--case-ambient");
      context = null;
      disposed = true;
    },
  };
}
