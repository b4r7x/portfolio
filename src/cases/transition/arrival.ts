/// <reference types="gsap" />

import type { CaseArrivalTransitionRequest, CaseTransitionResult } from "./request";
import { titleBounds } from "./open";

const ARRIVAL_DURATION = 0.9;

export type ArrivalTransitionRuntime = {
  readonly reduced: () => boolean;
  readonly remember: (nodes: readonly (HTMLElement | null)[]) => void;
  readonly run: (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ) => Promise<CaseTransitionResult>;
};

export function createArrivalHandler(runtime: ArrivalTransitionRuntime) {
  return (request: CaseArrivalTransitionRequest): Promise<CaseTransitionResult> => {
    runtime.remember([
      request.nodes.content,
      request.nodes.title,
      ...request.nodes.revealNodes,
      ...request.nodes.chromeNodes,
    ]);
    return runtime.run(1, (current, duration) => {
      const targetBounds = titleBounds(request.nodes.title);
      const sourceBounds = request.sourceTitleRect;
      const titleStart = sourceBounds !== null
        ? {
            x: sourceBounds.left - targetBounds.left,
            y: sourceBounds.top - targetBounds.top,
            scaleX: sourceBounds.width / Math.max(1, targetBounds.width),
            scaleY: sourceBounds.height / Math.max(1, targetBounds.height),
          }
        : { x: 0, y: 18, scaleX: 0.88, scaleY: 0.88 };
      const scroll = { value: request.initialBodyScroll };
      current
        .set(request.nodes.content, { clearProps: "opacity" }, 0)
        .fromTo(request.nodes.title, {
          ...titleStart,
          autoAlpha: 1,
          transformOrigin: "0 0",
        }, {
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          duration: duration * 0.72,
          ease: "expo.inOut",
        }, 0)
        .fromTo(request.nodes.revealNodes, { autoAlpha: 0, y: 24 }, {
          autoAlpha: 1,
          y: 0,
          duration: duration * 0.5,
          stagger: duration * 0.04,
          ease: "power3.out",
        }, duration * 0.2)
        .fromTo(request.nodes.chromeNodes, { autoAlpha: 0 }, {
          autoAlpha: 1,
          duration: duration * 0.3,
          ease: "power2.out",
          immediateRender: true,
        }, duration * 0.5)
        .set(request.nodes.chromeNodes, { clearProps: "opacity,visibility" }, duration)
        .to(scroll, {
          value: 0,
          duration,
          ease: "power3.inOut",
          onUpdate: () => request.onBodyScroll(scroll.value),
          onComplete: () => request.onBodyScroll(0),
        }, 0);
    }, ARRIVAL_DURATION);
  };
}
