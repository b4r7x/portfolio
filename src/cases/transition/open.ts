import { type BladePhase, coverBlades, hideOnCompleted, holdPoint, releaseBlades } from "./blades";
import { createShutterWipe, createTitleFlight, LANDING_INK } from "./flight";
import { printHeroBlocks, revealFold } from "./press";
import type { CaseTransitionRequest, CaseTransitionResult } from "./request";
import type { ShutterFieldHandle } from "./shutter";

const OPEN_DURATION = 1.25;
const ENTRY_DURATION = 1.1;
// The cut cover: glyph-edged blades slam over the landing, the page inversion
// crosses behind the fully-closed hold (CUT→RELEASE), and the blades release
// through to the far side onto the already-dark case. No inversion flash.
const SLAM_COVER: BladePhase = { at: 0.04, travel: 0.14, stagger: 0.035, ease: "steps(4)" };
const CUT = 0.34;
const RELEASE = 0.42;
const SLAM_RELEASE: BladePhase = { ...SLAM_COVER, at: RELEASE };
// Real title flight (2026-08-06): the clicked card's name physically travels
// into the hero slot ABOVE the shutter blades — the flying plate over the
// press — so landing→case continuity is never occluded by the cover. It
// departs almost immediately and rides one gentle inOut for nearly the whole
// open (the earlier expo curve held still for ~0.3s and then whipped — the
// user read that as no transition at all). CMY_CENTRE in controller/title.ts
// sits on the progress value at the landing instant (0.87 for this piecewise
// progress curve) — move them together.
const FLIGHT_START = 0.06;
const FLIGHT_DURATION = 0.7;
// Content arrival: each block lands IN PLACE as a hard cut (2026-08-06 —
// the user rejected every travelling reveal: the downward wipe, then the
// sweeping print-head line). The block simply IS there, and the only visible
// entrance mechanism is the CMY register pass (--press plate shadows)
// converging, nearest-the-frame first. The title FLIP stays the only thing
// that travels.
const EMIT_REGISTER = 0.38;
const EMIT_STEP = 0.04;

// The press readout the meta line ticks through before the real meta decodes.
// Narrow viewports and the deep-link entry compress the four plates into two
// passes; the final pass reports register after the title's snap has settled.
const PASSES = [
  { at: 0.36, label: "pass 1/4 · C" },
  { at: 0.48, label: "pass 2/4 · M" },
  { at: 0.6, label: "pass 3/4 · Y" },
  { at: 0.72, label: "pass 4/4 · K · reg ok" },
];
const PASSES_NARROW = [
  { at: 0.4, label: "pass 1/2 · CM" },
  { at: 0.64, label: "pass 2/2 · YK · reg ok" },
];
const PASSES_ENTRY = [
  { at: 0.5, label: "pass 1/2 · CM" },
  { at: 0.7, label: "pass 2/2 · YK · reg ok" },
];

export type OpenTransitionRuntime = {
  readonly remember: (nodes: readonly (HTMLElement | null)[]) => void;
  readonly run: (
    terminal: number,
    build: (current: gsap.core.Timeline, duration: number, currentToken: number) => void,
    duration: number,
  ) => Promise<CaseTransitionResult>;
  readonly publish: (value: number) => void;
  setLandingTarget(title: HTMLHeadingElement): void;
};

// The fig frame is empty until the machine docks after the open, so during
// the title flight it prints a locking crosshair in the site's registration
// grammar — the instrument is acquiring, not idle.
function createFigLock(figFrame: HTMLElement): HTMLElement {
  for (const stale of figFrame.querySelectorAll("[data-case-fig-lock]")) stale.remove();
  const element = document.createElement("div");
  element.dataset.caseFigLock = "true";
  element.setAttribute("aria-hidden", "true");
  element.className = "case-view__fig-lock";
  const horizontal = document.createElement("div");
  horizontal.className = "case-view__fig-lock-rule case-view__fig-lock-rule--h";
  const vertical = document.createElement("div");
  vertical.className = "case-view__fig-lock-rule case-view__fig-lock-rule--v";
  const caption = document.createElement("p");
  caption.className = "case-view__fig-lock-caption";
  caption.textContent = "FIG. 01 — LOCKING";
  element.append(horizontal, vertical, caption);
  figFrame.append(element);
  return element;
}

// Print order for the content arrival: nearest the fig frame prints first —
// the press lays the case down from where the plate docked.
function emitDelays(
  nodes: readonly HTMLElement[],
  frame: DOMRectReadOnly,
): Map<HTMLElement, number> {
  const originX = frame.left + frame.width / 2;
  const originY = frame.top + frame.height / 2;
  const delays = new Map<HTMLElement, number>();
  nodes
    .map((node) => {
      const bounds = node.getBoundingClientRect();
      return {
        node,
        distance: Math.hypot(
          bounds.left + bounds.width / 2 - originX,
          bounds.top + bounds.height / 2 - originY,
        ),
      };
    })
    .sort((a, b) => a.distance - b.distance)
    .forEach(({ node }, rank) => delays.set(node, rank * EMIT_STEP));
  return delays;
}

function delayOf(delays: Map<HTMLElement, number>, target: unknown): number {
  return (target instanceof HTMLElement ? delays.get(target) : undefined) ?? 0;
}

export function createOpenHandler(
  runtime: OpenTransitionRuntime,
  shutters: ShutterFieldHandle,
) {
  return (request: CaseTransitionRequest): Promise<CaseTransitionResult> => {
    // The fixed route rail's BOX, not just its track/tick children: the box
    // difference-blends (shell/rail.css), so it owns a composited layer even
    // while every child is parked invisible — and an EMPTY blended layer is
    // exactly the state whose top-edge bound real compositors print as a 1px
    // rule across the gutter beside the eyebrow (the F5 stray-line repro,
    // 2026-08-17; rail.css's own margin-block note describes the same
    // artifact). On the no-flight paths the box itself is parked and fades in
    // with the chrome, so the layer does not exist until it has content. The
    // flight path keeps the box up — its orient child carries the
    // "fig. 01 / locking" pre-arm — and only strips a stale park.
    runtime.remember([
      request.sourceTitle,
      request.sourceMeta,
      request.nodes.content,
      request.nodes.title,
      request.nodes.meta,
      request.nodes.orient,
      request.nodes.rail,
      ...request.nodes.heroPrintNodes,
      ...request.nodes.foldRevealNodes,
      ...request.nodes.journeyCopyNodes,
      ...request.nodes.chromeNodes,
    ]);
    runtime.setLandingTarget(request.nodes.title);
    const sourceRect = request.sourceTitleRect;
    request.sourceTitle?.style.setProperty("visibility", "hidden");
    if (request.sourceMeta !== null) request.onRollSourceMeta(request.sourceMeta);

    const openDuration = request.immediate ? 0 : request.entry ? ENTRY_DURATION : OPEN_DURATION;
    const settled = runtime.run(1, (current, duration) => {
      const { nodes } = request;
      runtime.publish(0);

      // Reduced motion: the single registered state, written as zero-duration
      // set tweens — a setReduced collapse jumps the timeline to progress(1)
      // and kills it in the same tick, and a rendered tween is the only thing
      // that jump guarantees. No cover on this path.
      if (duration === 0) {
        current
          .to({ value: 0 }, {
            value: 1,
            duration: 0,
            ease: "none",
            onComplete: () => runtime.publish(1),
          }, 0)
          .set(nodes.content, { clearProps: "opacity" }, 0)
          .set(nodes.title, { clearProps: "opacity,transform,visibility" }, 0)
          .set([nodes.meta, ...nodes.heroPrintNodes], { "--press": 0 }, 0)
          .set([nodes.meta, ...nodes.heroPrintNodes], { clearProps: "opacity,visibility" }, 0)
          .set(nodes.foldRevealNodes, { "--press": 0 }, 0)
          .set(nodes.foldRevealNodes, { clearProps: "opacity,visibility,transform,clipPath" }, 0)
          .set(nodes.journeyCopyNodes, { clearProps: "filter,visibility" }, 0)
          .set([...nodes.chromeNodes, nodes.rail], { clearProps: "opacity,visibility" }, 0);
        return;
      }

      const flight = !request.entry && sourceRect !== null
        ? createTitleFlight(sourceRect, nodes.title)
        : null;
      const emit = emitDelays(nodes.foldRevealNodes, nodes.figFrame.getBoundingClientRect());
      const emitAt = duration * (request.entry ? 0.58 : 0.5);
      const chromeAt = duration * 0.55;
      const printAt = duration * 0.58;
      const decodeAt = duration * (request.entry ? 0.92 : 0.84);
      const chromeFade = flight === null
        ? [...nodes.chromeNodes, nodes.rail]
        : nodes.chromeNodes.filter((node) => node !== nodes.orient);
      const field = shutters.mount(request.darkLanding ? "dark" : "light");

      // Every entrance's start state lands at build time, in the same task
      // that flipped the case visible. A timeline .set at t 0 does NOT do
      // that — it renders on gsap's next tick, one browser paint later — and
      // that one-frame hole painted the whole settled case naked on a stalled
      // cold load (F5, 2026-08-17: giant unresolved-container title, chrome
      // and copy all visible before the choreography's first frame). Hence
      // immediateRender: true on every t 0 park, and lazy: false wherever a
      // fromTo carries a park — from-states are lazy by default and a lazy
      // render is exactly one paint late.
      current
        .set(nodes.content, { opacity: 0, immediateRender: true }, 0)
        .set(nodes.foldRevealNodes, { autoAlpha: 0, "--press": 1, immediateRender: true }, 0)
        .set(
          [nodes.meta, ...nodes.heroPrintNodes],
          { autoAlpha: 0, "--press": 1, immediateRender: true },
          0,
        );

      if (request.entry) {
        // Deep-link leader: the blades hold closed while the ground runs in
        // behind them, the leader readout ticking on the cover; the reveal is
        // the same staggered cut the click-open releases with.
        const ground = duration * 0.38;
        current
          .to({ value: 0 }, {
            value: 1,
            duration,
            ease: "power2.out",
            onUpdate() {
              runtime.publish(this.targets()[0]?.value ?? 1);
            },
            onComplete: () => runtime.publish(1),
          }, 0)
          .call(() => shutters.setReadout("leader 01/02"), [], 0)
          .call(() => shutters.setReadout("leader 02/02"), [], ground * 0.55)
          .call(() => shutters.setReadout(null), [], duration * 0.46);
        field.panels.forEach(({ node }) => {
          current.set(node, { [field.axis]: 0, immediateRender: true }, 0);
        });
        releaseBlades(current, field, { ...SLAM_RELEASE, at: ground });
        current.set(nodes.content, { clearProps: "opacity" }, ground);
      } else {
        // Piecewise flight: the scene's page inversion flips while progress
        // crosses ~0.25–0.4, so that band is forced into the fully-closed
        // hold (CUT→RELEASE). The slam plays over the still-paper landing,
        // the flip happens behind ink, and the release opens onto a page that
        // is already black while the machine glides into its dock.
        const flightValue = { value: 0 };
        const publishFlight = function (this: gsap.core.Tween): void {
          runtime.publish(this.targets<{ value: number }>()[0]?.value ?? 1);
        };
        current
          .to(flightValue, { value: 0.18, duration: CUT, ease: "none", onUpdate: publishFlight }, 0)
          .to(flightValue, { value: 0.62, duration: RELEASE - CUT, ease: "none", onUpdate: publishFlight }, CUT)
          .to(flightValue, {
            value: 1,
            duration: duration - RELEASE,
            ease: "power1.out",
            onUpdate: publishFlight,
            onComplete: () => runtime.publish(1),
          }, RELEASE);
        coverBlades(current, field, SLAM_COVER);
        current
          // The landing stays as-is beneath the slam (data-case-open's CSS
          // hides it; the inline grant keeps it painted until covered).
          .set(nodes.journeyCopyNodes, { visibility: "visible", immediateRender: true }, 0)
          .set(nodes.content, { clearProps: "opacity" }, CUT)
          .set(nodes.journeyCopyNodes, { clearProps: "visibility" }, CUT);
        releaseBlades(current, field, SLAM_RELEASE);
      }

      current
        .fromTo(chromeFade, { autoAlpha: 0 }, {
          autoAlpha: 1,
          duration: duration * 0.3,
          ease: "power2.out",
          immediateRender: true,
          lazy: false,
        }, chromeAt)
        // The orient is cleared here even on the flight path (it fades on its
        // own tween there); the rail box only ever carries a park on the
        // no-flight paths, where chromeFade includes it.
        .set(
          [...nodes.chromeNodes, ...(flight === null ? [nodes.rail] : [])],
          { clearProps: "opacity,visibility" },
          duration,
        );

      // The stops print top to bottom as the rail column clears — the last
      // blade is gone at 0.70s of the 1.25s open, the throw starts at 0.75s.
      // By ink alone (2026-08-18 ink-only reveals: no slide-in text
      // anywhere): the stops are mono text, so no sideways travel.
      const railStops = Array.from(nodes.railTicks.children);
      current
        .fromTo(railStops, { autoAlpha: 0 }, {
          autoAlpha: 1,
          duration: duration * 0.2,
          ease: "power2.out",
          stagger: duration * 0.028,
          immediateRender: true,
          lazy: false,
        }, chromeAt + duration * 0.05)
        .set(railStops, { clearProps: "opacity,visibility" }, duration);

      // Title arrival. With a source card: the real FLIP flight above the
      // blades, landing into the CMY register snap. Without one (deep link,
      // orphaned popstate): a short rise into the same snap.
      if (flight === null) {
        // In place, like the content: no rise — the register snap and decode
        // are the arrival. Restored to the pre-redesign whole-name fade
        // (2026-08-17): the per-glyph blur run it replaces held the white ink
        // back past the CMY bell, so the entry showed three naked ghost plates
        // of the name with no title under them, then a blur smear. One ink,
        // materialising under the register snap, is the approved read.
        current.set(nodes.rail, { autoAlpha: 0, immediateRender: true }, 0);
        current.fromTo(nodes.title, {
          opacity: 0,
        }, {
          opacity: 1,
          duration: duration * 0.45,
          ease: "power2.out",
          immediateRender: true,
          lazy: false,
        }, duration * (request.entry ? 0.42 : 0.3));
        if (request.entry) {
          const figLock = createFigLock(nodes.figFrame);
          current
            .fromTo(figLock, { autoAlpha: 0 }, {
              autoAlpha: 1,
              duration: 0.2,
              ease: "power2.out",
              immediateRender: true,
              onInterrupt: () => figLock.remove(),
            }, duration * 0.45)
            .to(figLock, {
              autoAlpha: 0,
              duration: 0.3,
              ease: "power2.in",
              onInterrupt: () => figLock.remove(),
            }, duration * 0.82)
            .call(() => figLock.remove(), [], duration);
        }
      } else {
        // The readout stays its owner's: the content controller holds the
        // pre-arm for the whole flight and restores whatever its observer
        // resolved underneath, so nothing here writes those nodes.
        request.onHoldOrient("fig. 01", "locking");
        // Base = the PAGE ground's contrast: the landing's ink (or white on a
        // dark beat) at takeoff, flipped to the case white behind the fully-
        // closed hold once the inversion has crossed. The wipe overlays print
        // the blade ground's contrast wherever a blade actually covers the
        // glyphs, frame by frame — the blades' tweens sit earlier in this
        // timeline, so each tick the wipe reads their already-rendered rects.
        flight.element.style.color = request.darkLanding ? "#fff" : LANDING_INK;
        const wipe = createShutterWipe(flight.element, field.panels, request.darkLanding);
        const holdAt = holdPoint(field, SLAM_COVER);
        if (!request.darkLanding) {
          current.set(flight.element, { color: "#fff" }, holdAt);
        }
        const figLock = createFigLock(nodes.figFrame);
        // A cancelled no-flight open can leave the rail box parked at alpha 0;
        // this path never parks it (its orient child carries the pre-arm), so
        // the stale park is stripped where the no-flight path would re-park.
        current
          .set(nodes.rail, { clearProps: "opacity,visibility", immediateRender: true }, 0)
          .set(nodes.title, { opacity: 0, immediateRender: true }, 0)
          .fromTo(figLock, { autoAlpha: 0 }, {
            autoAlpha: 1,
            duration: 0.2,
            ease: "power2.out",
            immediateRender: true,
            lazy: false,
            onInterrupt: () => figLock.remove(),
          }, FLIGHT_START)
          .to(figLock, {
            autoAlpha: 0,
            duration: 0.28,
            ease: "power2.in",
            onInterrupt: () => figLock.remove(),
          }, FLIGHT_START + FLIGHT_DURATION + 0.08)
          .call(() => figLock.remove(), [], duration)
          .fromTo(nodes.orient, { autoAlpha: 0 }, {
            autoAlpha: 1,
            duration: 0.2,
            ease: "power2.out",
            immediateRender: true,
            lazy: false,
          }, FLIGHT_START)
          .fromTo(flight.element, { ...flight.from }, {
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            duration: FLIGHT_DURATION,
            ease: "power3.inOut",
            onUpdate: wipe.update,
            onInterrupt: () => flight.element.remove(),
          }, FLIGHT_START)
          // The landing swap rides zero-duration tweens, not only the call:
          // a setReduced collapse jumps to progress(1) and kills the timeline
          // in the same tick, so the visible state must not hang on callback
          // ordering surviving that jump. The call clears the spent clone and
          // hands the readout back to its owner.
          .set(nodes.title, { opacity: 1 }, FLIGHT_START + FLIGHT_DURATION)
          .set(flight.element, { autoAlpha: 0 }, FLIGHT_START + FLIGHT_DURATION)
          .call(() => {
            flight.element.remove();
            request.onReleaseOrient();
          }, [], FLIGHT_START + FLIGHT_DURATION);
      }

      // Content arrival: in place — the block cuts in whole and its register
      // pass collapses. No positional travel, no sweeping edge.
      revealFold(current, nodes.foldRevealNodes, {
        at: emitAt,
        register: EMIT_REGISTER,
        delayOf: (_index, target) => delayOf(emit, target),
      });

      // One narration line: the meta ticks the plate passes, then decodes to
      // the real case meta after the press reports register.
      const metaFinal = nodes.meta.textContent ?? "";
      // A cancelled open must not strand a pass label as the meta's
      // textContent — the next same-project open would capture it as final —
      // nor leave the readout held on a flight that never landed, nor park
      // the figLock crosshair in the frame (its own tween onInterrupts never
      // fire on a parent kill). Killing this timeline fires its own
      // onInterrupt (not its children's), so this is the one seam that
      // covers every abandonment.
      current.eventCallback("onInterrupt", () => {
        nodes.meta.textContent = metaFinal;
        request.onReleaseOrient();
        for (const stale of nodes.figFrame.querySelectorAll("[data-case-fig-lock]")) stale.remove();
      });
      const narrow = window.matchMedia("(max-width: 52rem)").matches;
      const passes = request.entry ? PASSES_ENTRY : narrow ? PASSES_NARROW : PASSES;
      for (const pass of passes) {
        current
          .set(nodes.meta, { autoAlpha: 1 }, duration * pass.at)
          .call(() => {
            nodes.meta.textContent = pass.label;
          }, [], duration * pass.at);
      }
      printHeroBlocks(current, nodes.heroPrintNodes, {
        at: printAt,
        step: 0.09,
        register: 0.45,
        onPrint: request.onPrint,
      });
      current
        .set(nodes.meta, { autoAlpha: 1 }, decodeAt)
        .call(() => {
          nodes.meta.textContent = metaFinal;
          request.onDecodeMeta();
        }, [], decodeAt);
    }, openDuration);
    return hideOnCompleted(settled, shutters);
  };
}
