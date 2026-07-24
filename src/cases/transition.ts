import { gsap } from "gsap";
import { createArrivalHandler } from "./transition/arrival";
import { createCloseHandler } from "./transition/close";
import { createOpenHandler, titleBounds } from "./transition/open";
export type {
  CaseArrivalTransitionRequest,
  CaseTransitionHandle,
  CaseTransitionInspection,
  CaseTransitionNodes,
  CaseTransitionRequest,
  CaseTransitionResult,
  CaseTransitionTargets,
} from "./transition/request";
import type {
  CaseTransitionHandle,
  CaseTransitionResult,
  CaseTransitionTargets,
} from "./transition/request";

type ActiveTransition = {
  readonly token: number;
  readonly terminal: number;
  readonly resolve: (result: CaseTransitionResult) => void;
};

export function createCaseTransition(targets: CaseTransitionTargets): CaseTransitionHandle {
  let timeline: gsap.core.Timeline | null = null;
  let active: ActiveTransition | null = null;
  let token = 0;
  let reduced = false;
  let disposed = false;
  let progress = 0;
  let landingTarget: DOMRectReadOnly | null = null;
  let landingTitle: HTMLHeadingElement | null = null;
  const styleBaselines = new Map<HTMLElement, string | null>();

  const remember = (nodes: readonly (HTMLElement | null)[]): void => {
    for (const node of nodes) {
      if (node !== null && !styleBaselines.has(node)) {
        styleBaselines.set(node, node.getAttribute("style"));
      }
    }
  };

  const rollback = (): void => {
    cancel();
    for (const [node, style] of styleBaselines) {
      if (style === null) node.removeAttribute("style");
      else node.setAttribute("style", style);
    }
    styleBaselines.clear();
    publish(0);
  };

  const publish = (value: number): void => {
    progress = Math.min(1, Math.max(0, value));
    targets.onProgress(progress);
  };

  const finish = (currentToken: number, result: CaseTransitionResult): void => {
    if (active?.token !== currentToken) return;
    const current = active;
    active = null;
    timeline = null;
    current.resolve(result);
  };

  const cancel = (): void => {
    token += 1;
    timeline?.kill();
    timeline = null;
    const current = active;
    active = null;
    current?.resolve("cancelled");
  };

  const run = (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ): Promise<CaseTransitionResult> => {
    cancel();
    if (disposed) return Promise.resolve("cancelled");
    const currentToken = ++token;

    return new Promise((resolve) => {
      active = { token: currentToken, terminal, resolve };
      const current = gsap.timeline({
        defaults: { overwrite: "auto" },
        onComplete: () => finish(currentToken, "completed"),
      });
      timeline = current;
      build(current, reduced ? 0 : duration, currentToken);
    });
  };

  const runtime = {
    reduced: () => reduced,
    progress: () => progress,
    remember,
    run,
    publish,
    setLandingTarget(title: HTMLHeadingElement): void {
      landingTitle = title;
      landingTarget = titleBounds(title);
    },
  };

  const open = createOpenHandler(runtime);
  const close = createCloseHandler(runtime);
  const settleHandoff = createArrivalHandler(runtime);

  return {
    open,
    close,
    settleHandoff,
    setReduced(value) {
      reduced = value;
      if (!value || active === null) return;
      const current = active;
      timeline?.progress(1);
      timeline?.kill();
      timeline = null;
      publish(current.terminal);
      if (active?.token === current.token) {
        active = null;
        current.resolve("completed");
      }
    },
    inspect() {
      let landingError = 0;
      if (landingTarget !== null && landingTitle !== null) {
        const bounds = titleBounds(landingTitle);
        landingError = Math.hypot(
          bounds.left + bounds.width / 2 - (landingTarget.left + landingTarget.width / 2),
          bounds.top + bounds.height / 2 - (landingTarget.top + landingTarget.height / 2),
        );
      }
      return { progress, landingError, timeline };
    },
    cancel,
    dispose() {
      if (disposed) return;
      disposed = true;
      rollback();
      landingTitle = null;
      landingTarget = null;
    },
  };
}
