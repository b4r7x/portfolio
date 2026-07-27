import type { CaseTransitionRequest, CaseTransitionResult } from "./request";

const CLOSE_DURATION = 0.92;

export type CloseTransitionRuntime = {
  readonly reduced: () => boolean;
  readonly progress: () => number;
  readonly remember: (nodes: readonly (HTMLElement | null)[]) => void;
  readonly run: (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ) => Promise<CaseTransitionResult>;
  readonly publish: (value: number) => void;
};

export function createCloseHandler(runtime: CloseTransitionRuntime) {
  return (request: CaseTransitionRequest): Promise<CaseTransitionResult> => {
    runtime.remember([
      request.sourceTitle,
      request.nodes.title,
      ...request.nodes.heroPrintNodes,
      ...request.nodes.foldRevealNodes,
      ...request.nodes.journeyCopyNodes,
      ...request.nodes.chromeNodes,
    ]);
    const reduced = runtime.reduced();
    return runtime.run(0, (current, duration) => {
      // The hero print nodes are the only case copy the close never took back
      // out: on a paper origin the drain's returning ground hid them, but a
      // dark origin lays down no ground, so they sat at full ink until the
      // view was hidden (2026-07-27: the tiny-spec close had no copy exit).
      // They leave on the fold's curve. Staged exactly as the open stages
      // them — a zero-duration open never hides them, so a zero-duration
      // close must not either, or reduced motion would reopen onto a blank
      // hero.
      const heroStaged = duration > 0 ? request.nodes.heroPrintNodes : [];
      if (heroStaged.length > 0) {
        current.to(heroStaged, {
          autoAlpha: 0,
          duration: duration * 0.3,
          ease: "power2.in",
        }, 0);
      }
      current
        .to({ value: runtime.progress() }, {
          value: 0,
          duration,
          ease: "none",
          onUpdate() {
            runtime.publish(this.targets()[0]?.value ?? 0);
          },
          onComplete: () => runtime.publish(0),
        }, 0)
        .to(request.nodes.foldRevealNodes, {
          autoAlpha: 0,
          y: reduced ? 0 : 14,
          duration: duration * 0.3,
          ease: "power2.in",
        }, 0)
        .to(request.nodes.title, {
          autoAlpha: 0,
          y: reduced ? 0 : 14,
          duration: duration * 0.35,
          ease: "power2.in",
        }, 0)
        .call(() => request.sourceTitle?.style.removeProperty("visibility"), [], duration * 0.4)
        .fromTo(request.nodes.journeyCopyNodes, {
          visibility: "visible",
          filter: "opacity(0)",
        }, {
          filter: "opacity(1)",
          duration: duration * 0.45,
          ease: "power2.out",
          immediateRender: true,
        }, duration * 0.5)
        .to(request.nodes.chromeNodes, {
          autoAlpha: 0,
          duration: duration * 0.22,
          ease: "power2.in",
        }, 0);
    }, CLOSE_DURATION);
  };
}
