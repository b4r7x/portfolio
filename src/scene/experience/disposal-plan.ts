import { completeCleanup } from "../construction";

type Disposable = {
  dispose(): void;
};

type Killable = {
  kill(): void;
};

type ExperienceDisposalPlanOptions = {
  readonly loaderTween: Killable | null;
  readonly frameRequest: number | null;
  readonly ambientTimer: number | null;
  readonly endingController: Disposable;
  readonly events: Disposable;
  readonly diagnostics: Disposable;
  readonly introController: Disposable;
  readonly journeyController: Disposable;
  readonly disposeWebGLCopy: () => void;
  readonly restoreWebGLCopyMarkers: () => void;
  readonly clearWebGLCopyReady: () => void;
  readonly context: Disposable;
};

export function completeExperienceDisposal(options: ExperienceDisposalPlanOptions): void {
  completeCleanup([
    () => options.loaderTween?.kill(),
    () => {
      if (options.frameRequest !== null) cancelAnimationFrame(options.frameRequest);
    },
    () => {
      if (options.ambientTimer !== null) window.clearTimeout(options.ambientTimer);
    },
    () => options.endingController.dispose(),
    () => options.events.dispose(),
    () => options.diagnostics.dispose(),
    () => options.introController.dispose(),
    () => options.journeyController.dispose(),
    options.disposeWebGLCopy,
    options.restoreWebGLCopyMarkers,
    options.clearWebGLCopyReady,
    () => options.context.dispose(),
  ]);
}
