import type { CaseContentHandle } from "../content/controller";
import type { CaseHandoffHandle } from "../handoff";
import type { CaseMediaHandle } from "../media";
import type { CaseTransitionHandle } from "../transition";
import type { CaseEnhancementLifecycleHandle } from "./enhancement-lifecycle";
import { measureEnhancementViewport } from "./enhancement";
import type { CaseMotionHandle } from "./motion";
import type { CasePresentationHandle } from "./presentation";

export type CaseRuntimeHandle = {
  handleReducedMotionChange(): void;
  handleViewScroll(): void;
  handleTransitionUpdate(): void;
  handleResize(): void;
};

type CaseRuntimeOptions = {
  readonly view: HTMLElement;
  readonly hero: HTMLElement;
  readonly figFrame: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  readonly transition: CaseTransitionHandle;
  readonly content: CaseContentHandle;
  readonly media: CaseMediaHandle;
  readonly handoff: CaseHandoffHandle;
  readonly enhancement: CaseEnhancementLifecycleHandle;
  readonly presentation: CasePresentationHandle;
  readonly motion: CaseMotionHandle;
  readonly isCaseActive: () => boolean;
};

export function createCaseRuntime(options: CaseRuntimeOptions): CaseRuntimeHandle {
  return {
    handleReducedMotionChange(): void {
      const reduced = options.reducedMotion.matches;
      options.transition.setReduced(reduced);
      options.content.setReduced(reduced);
      options.media.setReduced(reduced);
      options.handoff.setReduced(reduced);
      options.enhancement.setReduced(reduced);
      if (reduced) options.presentation.stopTransientMotion();
      else if (options.isCaseActive()) options.media.start();
    },
    handleViewScroll(): void {
      // Both layout reads first, then both writes: the rail transforms the bar
      // inside content.handleScroll, so reading the hero after it would force a
      // synchronous relayout on every scroll event. The rail's write still
      // lands before the scene publish, so the chrome tracks in the frame the
      // scroll event was delivered in.
      const scrollTop = options.view.scrollTop;
      const heroHeight = options.hero.offsetHeight;
      options.content.handleScroll(scrollTop);
      options.motion.handleScroll(scrollTop, heroHeight);
    },
    handleTransitionUpdate(): void {
      options.motion.publish();
      options.enhancement.setTransitionProgress(options.motion.progress.value);
      options.presentation.setTransitionProgress(options.motion.progress.value);
    },
    handleResize(): void {
      if (options.view.hidden) return;
      options.enhancement.resize(measureEnhancementViewport(options.view, options.figFrame));
    },
  };
}
