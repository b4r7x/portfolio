import type { PortfolioProject } from "../../shared/projects";
import type {
  CaseEnhancement,
  CaseEnhancementOpenContext,
  CaseEnhancementTargets,
  CaseEnhancementViewport,
} from "../enhancement/contract";
import { parsePaperEdgeDirection } from "../enhancement/contract";
import type { CaseViewElements } from "./view";

export type CaseEnhancementLifecycleHandle = {
  open(
    project: PortfolioProject,
    context: CaseEnhancementOpenContext,
    transactionToken: number,
  ): void;
  close(): void;
  read(): CaseEnhancement | null;
  resize(viewport: CaseEnhancementViewport): void;
  setReduced(value: boolean): void;
  setScrollTop(scrollTop: number): void;
  setTransitionProgress(progress: number): void;
  dispose(): void;
};

type CaseEnhancementLifecycleOptions = {
  readonly elements: CaseViewElements;
  readonly finePointer: MediaQueryList;
  readonly load: (targets: CaseEnhancementTargets) => Promise<CaseEnhancement>;
  readonly isCurrent: (project: PortfolioProject, transactionToken: number) => boolean;
  readonly readReduced: () => boolean;
  readonly readScrollTop: () => number;
  readonly readTransitionProgress: () => number;
};

export function createCaseEnhancementLifecycle(
  options: CaseEnhancementLifecycleOptions,
): CaseEnhancementLifecycleHandle {
  let enhancement: CaseEnhancement | null = null;
  let loadToken = 0;
  let disposed = false;
  let pendingViewport: CaseEnhancementViewport | null = null;
  let inFlight: Promise<CaseEnhancement> | null = null;
  const targets: CaseEnhancementTargets = {
    view: options.elements.view,
    ambientCanvas: options.elements.ambientCanvas,
    drainCanvas: options.elements.drainCanvas,
    paperEdges: options.elements.paperEdges.flatMap((canvas) => {
      const direction = parsePaperEdgeDirection(canvas.dataset.casePaperEdge);
      return direction === null ? [] : [{ canvas, direction }];
    }),
    mediaRoot: options.elements.mediaStage,
    mediaCaption: options.elements.mediaCaption,
    title: options.elements.title,
    finePointer: options.finePointer,
  };

  const replay = (
    target: CaseEnhancement,
    context: CaseEnhancementOpenContext,
  ): void => {
    target.setReduced(options.readReduced());
    // open() already sizes to context.viewport; only re-size when a newer
    // viewport arrived while the enhancement was still loading.
    target.open(context);
    if (pendingViewport !== null) {
      target.resize(pendingViewport);
      pendingViewport = null;
    }
    target.setScrollTop(options.readScrollTop());
    target.setTransitionProgress(options.readTransitionProgress());
  };

  const loadFor = async (
    project: PortfolioProject,
    context: CaseEnhancementOpenContext,
    transactionToken: number,
  ): Promise<void> => {
    if (enhancement !== null) {
      replay(enhancement, context);
      return;
    }
    pendingViewport = null;
    const currentLoadToken = ++loadToken;
    let loaded: CaseEnhancement;
    try {
      loaded = await (inFlight ??= options.load(targets)
        .then((instance) => {
          if (disposed) instance.dispose();
          return instance;
        })
        .finally(() => { inFlight = null; }));
    } catch {
      return;
    }
    if (disposed || currentLoadToken !== loadToken) return;
    if (!options.isCurrent(project, transactionToken)) {
      loaded.dispose();
      return;
    }
    // Commit only after a successful replay; a failed staged instance is
    // disposed so the next open retries a clean initialization.
    try {
      replay(loaded, context);
    } catch {
      loaded.dispose();
      return;
    }
    enhancement = loaded;
  };

  return {
    open(project, context, transactionToken): void {
      void loadFor(project, context, transactionToken);
    },
    close(): void {
      enhancement?.close();
    },
    read(): CaseEnhancement | null {
      return enhancement;
    },
    resize(viewport): void {
      if (enhancement === null) {
        pendingViewport = viewport;
        return;
      }
      enhancement.resize(viewport);
    },
    setReduced(value): void {
      enhancement?.setReduced(value);
    },
    setScrollTop(scrollTop): void {
      enhancement?.setScrollTop(scrollTop);
    },
    setTransitionProgress(progress): void {
      enhancement?.setTransitionProgress(progress);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      loadToken += 1;
      enhancement?.dispose();
      enhancement = null;
    },
  };
}
