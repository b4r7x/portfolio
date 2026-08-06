import { createInkRamp, createTitleFlight } from "./flight";
import type { CaseTransitionRequest, CaseTransitionResult } from "./request";
import type { ShutterFieldHandle } from "./shutter";

// The close is the same cut run backwards, smoothed (2026-08-06): the
// glyph-edged blades cover the case on continuous inOut eases — no stepped
// slams on the way out — the page turns back to paper under the closed hold,
// and the blades lift onto the restored landing while the title flies back
// to its card ABOVE the cover.
const CLOSE_DURATION = 0.8;
const COVER = 0.28;
const COVER_STAGGER = 0.025;
const CUT = 0.38;
const RELEASE = 0.46;
const RELEASE_TRAVEL = 0.26;
const RELEASE_STAGGER = 0.022;
const FLIGHT_AT = 0.05;
const FLIGHT_DURATION = 0.72;

export type CloseTransitionRuntime = {
  readonly progress: () => number;
  readonly remember: (nodes: readonly (HTMLElement | null)[]) => void;
  readonly run: (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ) => Promise<CaseTransitionResult>;
  readonly publish: (value: number) => void;
};

export function createCloseHandler(
  runtime: CloseTransitionRuntime,
  shutters: ShutterFieldHandle,
) {
  return (request: CaseTransitionRequest): Promise<CaseTransitionResult> => {
    runtime.remember([
      request.sourceTitle,
      request.nodes.content,
      request.nodes.title,
      request.nodes.meta,
      ...request.nodes.heroPrintNodes,
      ...request.nodes.foldRevealNodes,
      ...request.nodes.journeyCopyNodes,
      ...request.nodes.chromeNodes,
    ]);
    const settled = runtime.run(0, (current, duration) => {
      const { nodes } = request;
      const sourceTitle = request.sourceTitle;

      // The hero print nodes and meta stay put on the zero-duration path —
      // a zero-duration open never hides them, so a zero-duration close must
      // not either, or reduced motion would reopen onto a blank hero.
      if (duration === 0) {
        current
          .to({ value: runtime.progress() }, {
            value: 0,
            duration: 0,
            ease: "none",
            onComplete: () => runtime.publish(0),
          }, 0)
          .to(nodes.title, { autoAlpha: 0, duration: 0 }, 0)
          .to(nodes.foldRevealNodes, { autoAlpha: 0, duration: 0 }, 0)
          .to(nodes.chromeNodes, { autoAlpha: 0, duration: 0 }, 0)
          .fromTo(nodes.journeyCopyNodes, {
            visibility: "visible",
            filter: "opacity(0)",
          }, {
            filter: "opacity(1)",
            duration: 0,
            immediateRender: true,
          }, 0);
        if (sourceTitle !== null) {
          current.set(sourceTitle, { clearProps: "visibility" }, 0);
        }
        return;
      }

      // Reverse FLIP to the card's RESTORED rect (request.sourceTitleRect,
      // measured at open before data-case-open unstuck the pinned landing):
      // the card sits displaced whole beats away DURING the close, so its
      // live rect is useless — scroll is locked, so the stored rect is where
      // restoration will put it back. Fly only when that rect is on screen
      // and the hero still names this case (a case→case handoff leaves the
      // original card behind a different name — that close fades instead).
      const sourceRect = request.sourceTitleRect;
      const onScreen = sourceRect !== null
        && sourceRect.width > 0 && sourceRect.height > 0
        && sourceRect.bottom > 0 && sourceRect.top < window.innerHeight;
      const nameMatches = sourceTitle?.textContent?.trim() === nodes.title.textContent?.trim();
      const flight = onScreen && nameMatches && sourceRect !== null
        ? createTitleFlight(sourceRect, nodes.title)
        : null;
      const field = shutters.mount(request.darkLanding ? "dark" : "light");

      // The page turns back to paper while the blades hold closed
      // (CUT→RELEASE): the inversion band (~0.25–0.4) crosses behind ink, and
      // the lift opens onto a landing that is already paper.
      const flightValue = { value: runtime.progress() };
      const publishFlight = function (this: gsap.core.Tween): void {
        runtime.publish(this.targets<{ value: number }>()[0]?.value ?? 0);
      };
      current
        .to(flightValue, { value: 0.45, duration: CUT, ease: "power1.inOut", onUpdate: publishFlight }, 0)
        .to(flightValue, { value: 0.2, duration: RELEASE - CUT, ease: "none", onUpdate: publishFlight }, CUT)
        .to(flightValue, {
          value: 0,
          duration: duration - RELEASE,
          ease: "power1.out",
          onUpdate: publishFlight,
          onComplete: () => runtime.publish(0),
        }, RELEASE);

      field.panels.forEach(({ node, enter }, index) => {
        current.fromTo(node, { [field.axis]: enter }, {
          [field.axis]: 0,
          duration: COVER,
          ease: "power2.inOut",
        }, 0.02 + index * COVER_STAGGER);
      });

      // Case copy leaves before the cover completes; the landing is restored
      // under the closed blades, so its return can never pop on screen.
      current
        .to(nodes.chromeNodes, {
          autoAlpha: 0,
          duration: duration * 0.3,
          ease: "power2.inOut",
        }, 0)
        .to([nodes.meta, ...nodes.heroPrintNodes], {
          autoAlpha: 0,
          duration: duration * 0.35,
          ease: "power2.inOut",
        }, 0)
        .to(nodes.foldRevealNodes, {
          autoAlpha: 0,
          duration: duration * 0.35,
          ease: "power2.inOut",
          stagger: 0.012,
        }, 0)
        .set(nodes.content, { opacity: 0 }, CUT)
        .set(nodes.journeyCopyNodes, { visibility: "visible" }, CUT)
        .fromTo(nodes.journeyCopyNodes, {
          filter: "opacity(0)",
        }, {
          filter: "opacity(1)",
          duration: 0.2,
          ease: "power2.inOut",
          immediateRender: true,
        }, CUT)
        .set(nodes.journeyCopyNodes, { clearProps: "filter" }, RELEASE + RELEASE_TRAVEL);

      field.release.forEach(({ node, enter }, index) => {
        current.to(node, {
          [field.axis]: -enter,
          duration: RELEASE_TRAVEL,
          ease: "power2.inOut",
        }, RELEASE + index * RELEASE_STAGGER);
      });

      // Either way the real card title stays hidden until the controller's
      // completion block: it restores the pinned landing (one un-stick snap),
      // removes the parked clone and unhides the card in the same tick.
      if (flight === null) {
        current.to(nodes.title, {
          autoAlpha: 0,
          duration: duration * 0.4,
          ease: "power2.inOut",
        }, 0);
      } else {
        const ink = createInkRamp(request.darkLanding);
        current
          // The clone paints from build, so the real title yields at once —
          // two coincident copies of the name double-strike the antialiasing.
          .set(nodes.title, { opacity: 0 }, 0)
          .fromTo(flight.element, { x: 0, y: 0, scaleX: 1, scaleY: 1 }, {
            ...flight.from,
            duration: FLIGHT_DURATION,
            ease: "power3.inOut",
            onUpdate(this: gsap.core.Tween) {
              // The ink windows are expressed against the blades, never as bare
              // clock literals: the plate reaches the cover's ground by the CUT
              // and swaps back across the RELEASE lift, so retuning the cut
              // carries the ink with it. Light ground: white while the blades
              // hold, the card's ink as the lift restores paper. Dark ground
              // (inverted paper blades): ink under the hold, back to the card's
              // white as the lift restores the dark landing.
              const at = FLIGHT_AT + this.time();
              flight.element.style.color = request.darkLanding
                ? ink(
                  (at - FLIGHT_AT) / (CUT - FLIGHT_AT),
                  (at - RELEASE) / RELEASE_TRAVEL,
                )
                : ink(1 - (at - CUT) / (RELEASE + RELEASE_TRAVEL - CUT));
            },
            onInterrupt: () => flight.element.remove(),
          }, FLIGHT_AT);
      }
    }, CLOSE_DURATION);
    // Spent blades leave on COMPLETED settlement only. A cancellation already
    // hid them synchronously inside cancel(), and by the time this microtask
    // flushes the replacement transition has mounted its own panels into the
    // same field — hiding here would strip the cover off the cut that
    // superseded this one (double-Esc, popstate reopen mid-close).
    return settled.then((result) => {
      if (result === "completed") shutters.hide();
      return result;
    });
  };
}
