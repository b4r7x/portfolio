/// <reference types="gsap" />

import type { CaseArrivalTransitionRequest, CaseTransitionResult } from "./request";
import type { ShutterFieldHandle } from "./shutter";

// The settle is a pure cut riding the close's smooth blade motion
// (user-directed 2026-08-08, fourth round): the blades cover the DEPARTED
// case, the entire swap to the arriving one — DOM, machine, scroll, focus —
// fires inside the fully-closed hold through onSwap (the close's
// onRestoreLanding seam), and the lift is the first sight of the finished
// page. Nothing of the destination may exist on screen before full cover,
// so no floor and no start states: the outgoing page itself is the ground
// the blades close over. Both grounds are case pages, so the field always
// mounts INVERTED (paper blades over black) — the dark-landing color of
// the same cut.
const ARRIVAL_DURATION = 0.82;
const COVER_AT = 0.02;
const COVER = 0.28;
const COVER_STAGGER = 0.025;
const RELEASE = 0.46;
const RELEASE_TRAVEL = 0.26;
const RELEASE_STAGGER = 0.022;

export type ArrivalTransitionRuntime = {
  readonly remember: (nodes: readonly (HTMLElement | null)[]) => void;
  readonly run: (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ) => Promise<CaseTransitionResult>;
};

export function createArrivalHandler(
  runtime: ArrivalTransitionRuntime,
  shutters: ShutterFieldHandle,
) {
  return (request: CaseArrivalTransitionRequest): Promise<CaseTransitionResult> => {
    runtime.remember([
      request.nodes.content,
      request.nodes.title,
      request.nodes.meta,
      ...request.nodes.heroPrintNodes,
      ...request.nodes.foldRevealNodes,
      ...request.nodes.chromeNodes,
    ]);
    const settled = runtime.run(1, (current, duration) => {
      // Reduced motion: the swap and the finalized shell as zero-duration
      // steps, no cover — the same single-registered-state contract the open
      // and the close honour on their duration-0 paths.
      if (duration === 0) {
        current
          .call(request.onSwap, undefined, 0)
          .call(() => request.onBodyScroll(0), undefined, 0)
          .set(request.nodes.content, { clearProps: "opacity" }, 0)
          .set(
            [...request.nodes.foldRevealNodes, ...request.nodes.heroPrintNodes, request.nodes.meta],
            { clearProps: "opacity,visibility", "--press": 0 },
            0,
          )
          .set(request.nodes.chromeNodes, { clearProps: "opacity,visibility" }, 0);
        return;
      }
      const field = shutters.mount("dark");
      // The full-cover hold: every blade landed, none lifting yet.
      const holdAt = COVER_AT + (field.panels.length - 1) * COVER_STAGGER + COVER;

      field.panels.forEach(({ node, enter }, index) => {
        current.fromTo(node, { [field.axis]: enter }, {
          [field.axis]: 0,
          duration: COVER,
          ease: "power2.inOut",
        }, COVER_AT + index * COVER_STAGGER);
      });
      // The swap lives here and only here: the blades covered the departed
      // case, so the arriving DOM, machine, scroll and focus land in this
      // beat. The shell sets strip whatever inline opacity/visibility/--press
      // state prior cuts left parked on the persistent nodes — the fresh
      // render arrives already clean, in the same covered beat. The title's
      // own residue is the swap's to clear: its clean-before-focus ordering
      // is load-bearing there.
      current
        .call(request.onSwap, undefined, holdAt)
        .call(() => request.onBodyScroll(0), undefined, holdAt)
        .set(request.nodes.content, { clearProps: "opacity" }, holdAt)
        .set(
          [...request.nodes.foldRevealNodes, ...request.nodes.heroPrintNodes, request.nodes.meta],
          { clearProps: "opacity,visibility", "--press": 0 },
          holdAt,
        )
        .set(request.nodes.chromeNodes, { clearProps: "opacity,visibility" }, holdAt);
      field.release.forEach(({ node, enter }, index) => {
        current.to(node, {
          [field.axis]: -enter,
          duration: RELEASE_TRAVEL,
          ease: "power2.inOut",
        }, RELEASE + index * RELEASE_STAGGER);
      });
    }, ARRIVAL_DURATION);
    // Spent blades leave on COMPLETED settlement only — a cancellation hid
    // them synchronously inside cancel(), and the replacement transition may
    // already own the field (same seam as the open and the close).
    return settled.then((result) => {
      if (result === "completed") shutters.hide();
      return result;
    });
  };
}
