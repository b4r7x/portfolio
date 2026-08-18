/// <reference types="gsap" />

import { coverBlades, hideOnCompleted, holdPoint, releaseBlades, SMOOTH_COVER, SMOOTH_RELEASE } from "./blades";
import { printHeroBlocks, revealFold } from "./press";
import type { CaseArrivalTransitionRequest, CaseTransitionResult } from "./request";
import type { ShutterFieldHandle } from "./shutter";

// The settle is a pure cut riding the close's smooth blade motion
// (user-directed 2026-08-08, fourth round): the blades cover the DEPARTED
// case, the entire swap to the arriving one — DOM, machine, scroll, focus —
// fires inside the fully-closed hold through onSwap (the close's
// onRestoreLanding seam), and the lift is the first sight of the finished
// page. Nothing of the destination may exist on screen before full cover, so
// no floor, and every start state the reveal needs is written INSIDE the hold
// rather than ahead of it: the outgoing page itself is the ground the blades
// close over. Both grounds are case pages, so the field always mounts
// INVERTED (paper blades over black) — the dark-landing color of the same cut.

// 0.82 → 0.96: the BLADE phases are untouched (SMOOTH_COVER at 0.02,
// SMOOTH_RELEASE at 0.46 — the same physical gesture the close authored), the
// timeline simply runs longer after the last blade has left, which is where the
// arriving copy's register pass converges. The mock's letterbox entrance opens
// its copy reveal one beat into the retraction and lands both together
// (comp4-b-project.html L666-669); nothing of the destination still appears
// before full cover.
const ARRIVAL_DURATION = 0.96;
// SMOOTH_RELEASE.at + one beat.
const REVEAL_AT = 0.47;
// DOM-order print, capped: the mock stages by document order (sec.__lines,
// L1097) and only the first few nodes are on screen at scrollTop 0.
const EMIT_STEP = 0.03;
const EMIT_CAP = 5;
const REGISTER = 0.28;
const PRINT_LEAD = 0.05;
const PRINT_STEP = 0.07;
// The name fades in whole across the retraction — the same one-ink read the
// open's no-flight entrance restored (2026-08-17): the per-glyph blur run this
// replaces showed the CMY ghosts with no white title under them and read as a
// glitch, not a register pass.
const TITLE_REVEAL_SPAN = 0.4;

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
          .set(request.nodes.chromeNodes, { clearProps: "opacity,visibility" }, 0)
          .set(request.nodes.title, { clearProps: "opacity,visibility" }, 0);
        return;
      }
      const field = shutters.mount("dark");
      const holdAt = holdPoint(field, SMOOTH_COVER);

      coverBlades(current, field, SMOOTH_COVER);
      // The swap lives here and only here: the blades covered the departed
      // case, so the arriving DOM, machine, scroll and focus land in this
      // beat. The title's own residue is the swap's to clear: its
      // clean-before-focus ordering is load-bearing there.
      current
        // Every start state is written while the blades are fully closed. The
        // title's park is OPACITY ALONE, never autoAlpha: the swap focuses the
        // heading inside this same hold, and an element at visibility:hidden
        // refuses focus silently (the 2026-08-06 reopen lesson) — which
        // strands the dialog's focus contract on <body>. renderTitle is a
        // textContent write, so the inline park survives the swap.
        .set(
          [...request.nodes.foldRevealNodes, ...request.nodes.heroPrintNodes],
          { autoAlpha: 0, "--press": 1 },
          holdAt,
        )
        .call(request.onSwap, undefined, holdAt)
        .set(request.nodes.title, { opacity: 0 }, holdAt)
        .call(() => request.onBodyScroll(0), undefined, holdAt)
        .set(request.nodes.content, { clearProps: "opacity" }, holdAt)
        // The meta belongs to the decode alone, exactly as on the open.
        .set(request.nodes.meta, { clearProps: "opacity,visibility", "--press": 0 }, holdAt)
        .set(request.nodes.chromeNodes, { clearProps: "opacity,visibility" }, holdAt);

      // The reveal rides the retraction, not the hold.
      revealFold(current, request.nodes.foldRevealNodes, {
        at: REVEAL_AT,
        register: REGISTER,
        delayOf: (index) => Math.min(index, EMIT_CAP) * EMIT_STEP,
      });
      current.fromTo(request.nodes.title, { opacity: 0 }, {
        opacity: 1,
        duration: TITLE_REVEAL_SPAN,
        ease: "power2.out",
        immediateRender: false,
      }, REVEAL_AT);
      printHeroBlocks(current, request.nodes.heroPrintNodes, {
        at: REVEAL_AT + PRINT_LEAD,
        step: PRINT_STEP,
        register: REGISTER,
        onPrint: request.onPrint,
      });

      // The hero print blocks cannot be settled through the tween system:
      // printReadout aims a tween of its own at each of them with
      // overwrite:true, which kills every other tween on that target — a
      // clearProps set included. Removing the properties directly is the same
      // settle, out of that tween's reach.
      const releaseInline = (nodes: readonly HTMLElement[]): void => {
        for (const node of nodes) {
          node.style.removeProperty("opacity");
          node.style.removeProperty("visibility");
          node.style.removeProperty("--press");
        }
      };
      current
        .set(
          [request.nodes.title, ...request.nodes.foldRevealNodes],
          { clearProps: "opacity,visibility,--press" },
          duration,
        )
        .call(() => releaseInline(request.nodes.heroPrintNodes), undefined, duration);

      // Killing this timeline does not fire its children's onInterrupt, so a
      // cancelled arrival (double next-case, Escape mid-cut) funnels its
      // parked state through here — the same seam the open keeps at open.ts.
      // It clears exactly what the terminal beat clears: a cut cancelled
      // between the closed hold and the reveal would otherwise leave every
      // fold and hero block stranded at autoAlpha 0.
      current.eventCallback("onInterrupt", () => {
        releaseInline([
          request.nodes.title,
          ...request.nodes.foldRevealNodes,
          ...request.nodes.heroPrintNodes,
        ]);
      });

      releaseBlades(current, field, SMOOTH_RELEASE);
    }, ARRIVAL_DURATION);
    return hideOnCompleted(settled, shutters);
  };
}
