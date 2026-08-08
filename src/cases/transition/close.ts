import { coverBlades, hideOnCompleted, holdPoint, releaseBlades, SMOOTH_COVER, SMOOTH_RELEASE } from "./blades";
import { createShutterWipe, createTitleFlight, LANDING_INK } from "./flight";
import type { CaseTransitionRequest, CaseTransitionResult } from "./request";
import type { ShutterFieldHandle } from "./shutter";

// The close is the same cut run backwards, smoothed (2026-08-06): the
// glyph-edged blades cover the case on continuous inOut eases — no stepped
// slams on the way out — the page turns back to paper under the closed hold,
// and the blades lift onto the restored landing while the title flies back
// to its card ABOVE the cover.
const CLOSE_DURATION = 0.8;
const CUT = 0.38;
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
        if (request.onRestoreLanding !== null) {
          current.call(request.onRestoreLanding, undefined, 0);
        }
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
      // read with data-case-open off the root): the card sits displaced whole
      // beats away DURING the close, so its live rect is useless — the stored
      // rect is the one it occupies at the return anchor with the landing
      // re-pinned, which is exactly what the restore below puts back under the
      // closed blades. Fly only when that rect is on screen and the card still
      // names this case; a case→case handoff re-anchors onto the ARRIVING
      // project's own card, so that close flies from that card rather than
      // from the one the run started on.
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
        .to(flightValue, { value: 0.2, duration: SMOOTH_RELEASE.at - CUT, ease: "none", onUpdate: publishFlight }, CUT)
        .to(flightValue, {
          value: 0,
          duration: duration - SMOOTH_RELEASE.at,
          ease: "power1.out",
          onUpdate: publishFlight,
          onComplete: () => runtime.publish(0),
        }, SMOOTH_RELEASE.at);

      coverBlades(current, field, SMOOTH_COVER);
      // The last blade to land, not the CUT: releasing data-case-open re-pins
      // the whole work stage, and that is a layout jump of whole beats — nothing
      // like the opacity swaps the cut hides. It has to happen after EVERY blade
      // has covered its column, or the sliver the last one has not reached yet
      // shows the landing snap.
      const holdAt = holdPoint(field, SMOOTH_COVER);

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
        }, 0);

      if (request.onRestoreLanding !== null) {
        current.call(request.onRestoreLanding, undefined, holdAt);
      }

      current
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
        .set(nodes.journeyCopyNodes, { clearProps: "filter" }, SMOOTH_RELEASE.at + SMOOTH_RELEASE.travel);

      releaseBlades(current, field, SMOOTH_RELEASE);

      // Either way the real card title stays hidden until the controller's
      // completion block, which removes the parked clone and unhides the card
      // in the same tick — the landing underneath is already back, re-pinned
      // under the fully-closed hold.
      if (flight === null) {
        current.to(nodes.title, {
          autoAlpha: 0,
          duration: duration * 0.4,
          ease: "power2.inOut",
        }, 0);
      } else {
        // A case→case handoff re-anchors onto a card this run never opened, so
        // unlike the open path its title was never hidden and would sit under
        // the arriving clone. runtime.remember() at the top already captured its
        // baseline, and the controller's completion block hands it back in the
        // same tick it removes the parked clone.
        sourceTitle?.style.setProperty("visibility", "hidden");
        // The plate's base color is the PAGE ground's contrast (white on the
        // dark case now, the landing's contrast after the restore); the wipe
        // overlays print the blade ground's contrast wherever a blade actually
        // covers the glyphs, frame by frame. The blades' tweens sit earlier in
        // this timeline, so each tick the wipe reads their already-rendered
        // rects.
        const wipe = createShutterWipe(flight.element, field.panels, request.darkLanding);
        current
          // The clone paints from build, so the real title yields at once —
          // two coincident copies of the name double-strike the antialiasing.
          .set(nodes.title, { opacity: 0 }, 0)
          .fromTo(flight.element, { x: 0, y: 0, scaleX: 1, scaleY: 1 }, {
            ...flight.from,
            duration: FLIGHT_DURATION,
            ease: "power3.inOut",
            onUpdate: wipe.update,
            onInterrupt: () => flight.element.remove(),
          }, FLIGHT_AT);
        if (!request.darkLanding) {
          // The page ground flips case-dark → paper behind the fully-closed
          // hold, so the base flips with it while every pixel of the plate is
          // behind the blades; a dark landing keeps white on both sides.
          current.set(flight.element, { color: LANDING_INK }, holdAt);
        }
        // The clone ends as the real title renders — white through difference
        // — because the card prints through the body's difference blend, and
        // any flat color pops against whatever the scene has behind it at the
        // swap (2026-08-08). A DARK landing needs the blend from the RELEASE,
        // not the park: its darkness is the scene's plate, which eases in
        // AFTER the blades lift, so the lift opens onto still-paper ground —
        // flat white tuned for the settled beat vanished on it for the whole
        // transit. Difference is the one ink that is locally right against
        // the paper blades, the paper transit, and the darkened plate alike,
        // and it takes over exactly what the wipe was printing (ink on the
        // paper blade), so the switch cannot show. The paper landing keeps
        // the flat ink to the park — its ground is the synchronous CSS paper,
        // and flat ink stays readable over the scene's glyph noise where a
        // blended plate camouflages.
        // will-change drops with the blend: a promoted layer forces WebKit to
        // blend against an isolated backdrop instead of the page — the known
        // inverted-flash class — and the in-repo difference precedent
        // (.scroll-rail) runs unpromoted.
        const blendAt = request.darkLanding ? SMOOTH_RELEASE.at : FLIGHT_AT + FLIGHT_DURATION;
        current
          .call(wipe.park, undefined, blendAt)
          .set(flight.element, { color: "#fff", mixBlendMode: "difference", willChange: "auto" }, blendAt);
      }
    }, CLOSE_DURATION);
    return hideOnCompleted(settled, shutters);
  };
}
