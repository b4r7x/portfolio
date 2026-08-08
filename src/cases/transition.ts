import { gsap } from "gsap";
import { createArrivalHandler } from "./transition/arrival";
import { createCloseHandler } from "./transition/close";
import { titleBounds } from "./transition/flight";
import { createOpenHandler } from "./transition/open";
import { createShutterField } from "./transition/shutter";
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

// 2026-08-06 (the cut cover): the swap is hidden because a frame RENDERS
// inside the fully-closed hold — 0.32→0.42s on the open, 0.40→0.46s on the
// close and the handoff arrival — not because the inversion is fast. GSAP integrates wall-clock time
// and only smooths a frame gap past its 500ms default, so one main-thread
// stall (font swap, GLB decode, media attach) advances the timeline by the
// whole gap and can present the page inversion on a half-covered frame. Clamp
// the ticker so no rendered frame advances any timeline by more than a 20fps
// frame: below 20fps the cut plays slower, but it can never skip the hold it
// exists to hide the swap behind.
// The clamp is HELD ONLY FOR THE RUN, never armed at construction: lagSmoothing
// is global gsap state, so a permanent clamp charges every other timeline on the
// site the same tax. Under the WebGL storm the landing intro renders well below
// 20fps, and a resident clamp stretched its 6.5s run past 40s of wall clock —
// the hero never reached its print beat.
const MAX_FRAME_LAG = 50;
const STALLED_FRAME_LAG = 16;
// GSAP's own defaults, restored the moment the cut lets go of the ticker.
const DEFAULT_FRAME_LAG = 500;
const DEFAULT_STALLED_FRAME_LAG = 33;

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
  const shutters = createShutterField();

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

  const releaseTicker = (): void => {
    gsap.ticker.lagSmoothing(DEFAULT_FRAME_LAG, DEFAULT_STALLED_FRAME_LAG);
  };

  const finish = (currentToken: number, result: CaseTransitionResult): void => {
    if (active?.token !== currentToken) return;
    const current = active;
    active = null;
    timeline = null;
    releaseTicker();
    current.resolve(result);
  };

  // The title clone lives above the cover on its own (flight.ts createTitleFlight)
  // and is parked deliberately between the reverse flight's landing and the
  // controller's close completion. Killing a parent timeline does NOT fire a
  // child tween's onInterrupt, so an abandoned transition — cancelled inside
  // that park window, or disposed mid-flight — would strand a fixed-position
  // ghost of the name over the page. Every abandonment funnels through here.
  const sweepTitleFlights = (): void => {
    for (const clone of document.querySelectorAll("[data-case-title-flight]")) clone.remove();
  };

  const cancel = (): void => {
    token += 1;
    timeline?.kill();
    timeline = null;
    releaseTicker();
    shutters.hide();
    sweepTitleFlights();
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
      gsap.ticker.lagSmoothing(MAX_FRAME_LAG, STALLED_FRAME_LAG);
      const current = gsap.timeline({
        defaults: { overwrite: "auto" },
        onComplete: () => finish(currentToken, "completed"),
      });
      timeline = current;
      build(current, reduced ? 0 : duration, currentToken);
    });
  };

  const runtime = {
    progress: () => progress,
    remember,
    run,
    publish,
    setLandingTarget(title: HTMLHeadingElement): void {
      landingTitle = title;
      landingTarget = titleBounds(title);
    },
  };

  const open = createOpenHandler(runtime, shutters);
  const close = createCloseHandler(runtime, shutters);
  const settleHandoff = createArrivalHandler(runtime, shutters);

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
      releaseTicker();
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
      shutters.dispose();
      landingTitle = null;
      landingTarget = null;
    },
  };
}
