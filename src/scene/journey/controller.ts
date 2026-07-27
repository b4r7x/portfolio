import { clamp, damp, smooth } from "../scalar-math";
import {
  type JourneyPinWindow,
  type JourneyRideGuard,
  resetJourneyCopyMotion,
  resolveJourneyCopyMotion,
  resolveJourneyPageMotion,
  setJourneyLiveGuards,
  setJourneyPageWindows,
  setJourneyPinWindows,
  setJourneyRideGuards,
} from "./copy-motion";
import { measureWorkStage, syncWorkBandTop, workBeatStart } from "../../shared/work-stage";

export type JourneyViewport = {
  readonly scrollY: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly maximumScroll: number;
  readonly mobile: boolean;
};
export type JourneyUpdate = {
  readonly scrollPosition: number;
  // Mobile touch is native (Lenis syncTouch: false) while scrollPosition is
  // the damped scene chase: sticky copy geometry moves with the finger, so
  // ink and beat holds keyed to the damped value ride at full ink through a
  // fling and slam late (2026-07-27). DOM-facing channels read this native
  // scroll instead; the damped value keeps owning the morphs. Omitted (unit
  // tests, desktop wheel where Lenis smooths the scroll itself), both agree.
  readonly copyScrollPosition?: number;
  // Frame clock for the cascade chase; falls back to performance.now().
  readonly nowMs?: number;
  readonly introReveal: number;
  readonly mobile: boolean;
  readonly reducedMotion: boolean;
};
export type JourneyFrame = Readonly<{
  statePosition: number;
  // Native-derived twin of statePosition: every consumer of the shared copy
  // latches (DOM styles here, the Troika mask via frame publication) must
  // resolve with THIS value — mixing the two positions on one latch key
  // flips it back and forth every frame while the damped chase lags.
  copyPosition: number;
  copySettling: boolean;
  beatHolds: Readonly<{ about: number; instrument: number; work: number }>;
}>;
type JourneyControllerOptions = { readonly nodes: readonly HTMLElement[] };
export type JourneyControllerHandle = {
  measure(viewport: JourneyViewport): void;
  update(input: JourneyUpdate): JourneyFrame;
  reset(): void;
  dispose(): void;
};

const PIN_EDGE = 72;
const HYSTERESIS = 24;
const LOW_INSET = 176;
// Contact copy waits out the first 45% of its runway travel: engage lands
// after the mobile deer onset (approach 0.32, ending/glyph-deer.ts
// endingReassemble) and once the reactor erosion is mostly done
// (contactResolve completes at approach 0.62, experience/ending-choreography.ts)
// — "Still here?" must never print over the still-solid trefoil. The contact
// runway CSS sizes row 1 against this constant.
const CONTACT_COPY_HOLD = 0.45;
const HOLD_RUNWAY = 200;
// Machine clearance must be decoupled from the copy print (2026-07-27: "the
// text pushes the 3d element"): the seat glide runs entirely inside the
// copy-free approach — fully seated HOLD_SEAT_LEAD before the copy engages,
// held through the fade, released over HOLD_SEAT_RUNWAY_OUT afterwards. The copy
// then prints over a machine that is already still.
const HOLD_SEAT_RUNWAY = 440;
// The weight must outlive the copy by a wide margin: the release itself is
// handed to the between-beat state mix in ThreadPlacement (2026-07-27, "the
// ribbon holds its place while the text leaves"), so this runway only has to
// keep the hold saturated until the morph takes over.
const HOLD_SEAT_RUNWAY_OUT = 1_600;
const HOLD_SEAT_LEAD = 120;
const HOLD_SEAT_TAIL = 80;
// Position envelope for the ride guard, sized so the fade normally completes
// while parked; the live displacement factor (copy-motion) is the backstop
// when the predicted boundary drifts. Proportional on short runways — a
// fixed span ate a third of the trimmed hero travel.
const RIDE_GUARD_SPAN = 160;
const RIDE_GUARD_TRAVEL_SHARE = 0.25;
// Full ink dies within this many px of real sticky displacement.
const RIDE_FADE_PX = 32;
const PIN_SELECTOR = ":scope > .work-intro__copy, :scope > .chapter-copy--profile, :scope > .chapter-copy--instrument, :scope > .chapter-copy--hero, :scope > .contact-runway > .chapter-copy--contact";
// Mobile rows reveal as a masked line stagger: each row rises from behind its
// own bottom edge on entry and leaves behind its top edge on exit — clip-path
// plus an eased rise, no wrapper markup. Each row owns CASCADE_SPAN of the
// gate's progress, the rest staggers across the remaining rows; the gate
// keeps correctness (latches, guards) while the rows carry the choreography.
// Desktop keeps the plain block grammar.
const CASCADE_SPAN = 0.55;
const CASCADE_RISE_EM = 0.6;
// The 150ms gate latch is a correctness clock, not a reveal tempo — driven
// raw it popped the whole block in a blink (2026-07-27). On mobile the
// visible ink chases the latched target on its own wall clock instead:
// a stately rise, a quicker exit, and the live ride guard stays a hard
// clamp so the slower exit can never trail into a ride.
const CASCADE_IN_LAMBDA = 4;
const CASCADE_OUT_LAMBDA = 9;

export function createJourneyController(options: JourneyControllerOptions): JourneyControllerHandle {
  const copies = options.nodes.map((node) => {
    const copy = node.matches("[data-journey-copy]")
      ? node
      : node.querySelector<HTMLElement>("[data-journey-copy]");
    if (copy === null) throw new Error("Every journey moment needs one copy element.");
    return copy;
  });
  const profileCopy = copies.find((copy) => copy.classList.contains("chapter-copy--profile"));
  const statement = profileCopy?.querySelector<HTMLElement>(".profile-statement") ?? null;
  const record = profileCopy?.querySelector<HTMLElement>(".profile-record") ?? null;
  const cascadeRows = (gate: HTMLElement): HTMLElement[] => {
    const source = gate.querySelector<HTMLElement>(":scope > .hero-copy") ?? gate;
    const rows: HTMLElement[] = [];
    // Row containers flatten into their rows; the stage div is an invisible
    // measurement layer and the readout runs its own glyph scrub.
    const expand = (parent: HTMLElement): void => {
      for (const child of parent.children) {
        if (!(child instanceof HTMLElement)) continue;
        if (child.classList.contains("project__stage") || child.dataset.workReadout !== undefined) continue;
        if (
          child.classList.contains("profile-facts")
          || child.classList.contains("project__preview-facts")
          || child.classList.contains("work-directory")
          || child.classList.contains("project__open")
        ) {
          expand(child);
          continue;
        }
        rows.push(child);
      }
    };
    expand(source);
    return rows;
  };
  const cascades = new Map<HTMLElement, HTMLElement[]>();
  for (const copy of copies) {
    if (
      copy.classList.contains("chapter-copy--hero")
      || copy.classList.contains("chapter-copy--instrument")
      || copy.classList.contains("chapter-copy--contact")
      || copy.classList.contains("work-intro__copy")
      || copy.classList.contains("project__body")
    ) cascades.set(copy, cascadeRows(copy));
  }
  if (statement !== null) cascades.set(statement, cascadeRows(statement));
  if (record !== null) cascades.set(record, cascadeRows(record));
  const clearCascadeStyles = (): void => {
    for (const rows of cascades.values()) {
      for (const row of rows) {
        row.style.removeProperty("opacity");
        row.style.removeProperty("transform");
        row.style.removeProperty("clip-path");
      }
    }
  };
  let cascadeStylesLive = false;
  const applyCascade = (gate: HTMLElement, progress: number, direction: number): void => {
    const rows = cascades.get(gate);
    if (rows === undefined || rows.length === 0) return;
    cascadeStylesLive = true;
    const stagger = rows.length > 1 ? (1 - CASCADE_SPAN) / (rows.length - 1) : 0;
    rows.forEach((row, index) => {
      const ink = clamp((progress - index * stagger) / CASCADE_SPAN);
      // Settled rows carry NO clip: display glyphs overshoot their border
      // box (large-type descenders), and inset(0) shaved them.
      if (ink >= 1) {
        row.style.opacity = "";
        row.style.transform = "";
        row.style.clipPath = "";
        return;
      }
      // Ease-out rise: fast start, soft landing — the masked-reveal read.
      const eased = 1 - (1 - ink) ** 3;
      const hidden = ((1 - eased) * 100).toFixed(2);
      // Entering from below: clipped at the bottom edge, rising into it.
      // Leaving upward: clipped at the top edge, sinking out behind it.
      // The non-animated edges bleed outward so overshooting glyphs stay
      // whole mid-reveal.
      row.style.clipPath = direction >= 0
        ? `inset(-0.35em -0.35em ${hidden}% -0.35em)`
        : `inset(${hidden}% -0.35em -0.35em -0.35em)`;
      row.style.transform = `translate3d(0, ${(direction * (1 - eased) * CASCADE_RISE_EM).toFixed(3)}em, 0)`;
      row.style.opacity = Math.min(1, ink * 1.35).toFixed(3);
    });
  };
  const profileIndex = profileCopy === undefined ? -1 : copies.indexOf(profileCopy);
  const anchors: number[] = [];
  const holds = new Map<"about" | "instrument" | "work", {
    rampInStart: number;
    engageLow: number;
    releaseHigh: number;
    rampOutEnd: number;
  }>();
  const frame = {
    statePosition: 0,
    copyPosition: 0,
    copySettling: false,
    beatHolds: { about: 0, instrument: 0, work: 0 },
  };
  // Sticky bodies whose live displacement gates their ink (see the live
  // guard rationale in copy-motion.ts); refilled on every measure.
  const pinnedBodies = new Map<number, {
    body: HTMLElement;
    stickyTop: number;
    lastOffsetY: number;
  }>();
  const liveGuards = new Map<number, number>();
  // Visible ink per cascaded gate, chasing the latched target on the wall
  // clock (CASCADE_IN/OUT_LAMBDA) under the live-guard clamp.
  const chase = new Map<HTMLElement, number>();
  let lastChaseNow: number | null = null;
  let pageWindowsActive = false;
  let disposed = false;

  const positionAt = (scrollY: number, index: number): number => {
    const anchor = anchors[index] ?? 0;
    if (scrollY < anchor) {
      const previous = anchors[index - 1] ?? anchor;
      return index - clamp((anchor - scrollY) / Math.max(1, anchor - previous));
    }
    const next = anchors[index + 1] ?? anchor;
    return index + clamp((scrollY - anchor) / Math.max(1, next - anchor));
  };
  const registerHold = (
    key: "about" | "instrument" | "work",
    low: number,
    high: number,
    index: number,
    rampIn = HOLD_RUNWAY,
    rampOut = HOLD_RUNWAY,
  ): void => {
    holds.set(key, {
      rampInStart: positionAt(low - rampIn, index),
      engageLow: positionAt(low, index),
      releaseHigh: positionAt(high, index),
      rampOutEnd: positionAt(high + rampOut, index),
    });
  };
  const holdWeight = (key: "about" | "instrument" | "work", position: number): number => {
    const window = holds.get(key);
    if (window === undefined) return 0;
    const up = smooth(clamp((position - window.rampInStart) / Math.max(1e-4, window.engageLow - window.rampInStart)));
    const down = 1 - smooth(clamp((position - window.releaseHigh) / Math.max(1e-4, window.rampOutEnd - window.releaseHigh)));
    return Math.min(up, down);
  };
  const clearStyles = (): void => {
    for (const element of [...copies, ...(statement !== null && record !== null ? [statement, record] : [])]) {
      element.style.removeProperty("opacity");
      element.style.removeProperty("transform");
      element.style.removeProperty("will-change");
      element.style.removeProperty("pointer-events");
    }
    clearCascadeStyles();
    cascadeStylesLive = false;
  };

  return {
    measure(viewport): void {
      if (disposed) return;
      const workStage = measureWorkStage();
      anchors.length = 0;
      options.nodes.forEach((node, index) => {
        if (index === 0) anchors.push(0);
        else if (index === options.nodes.length - 1) anchors.push(viewport.maximumScroll);
        else {
          const beat = workStage?.articles.indexOf(node) ?? -1;
          if (workStage !== null && beat !== -1) {
            anchors.push(clamp(workBeatStart(workStage, beat + 0.5), 0, viewport.maximumScroll));
          } else {
            const bounds = node.getBoundingClientRect();
            const fraction = viewport.mobile && node.id === "about" ? 0.66 : 0.5;
            anchors.push(clamp(viewport.scrollY + bounds.top + bounds.height * fraction - viewport.viewportHeight / 2, 0, viewport.maximumScroll));
          }
        }
      });
      const pinWindows = new Map<number, JourneyPinWindow>();
      const pageWindows = new Map<string, JourneyPinWindow>();
      const rideGuards = new Map<number, JourneyRideGuard>();
      holds.clear();
      pinnedBodies.clear();
      options.nodes.forEach((node, index) => {
        if (workStage?.articles.includes(node) === true) return;
        const body = node.querySelector<HTMLElement>(PIN_SELECTOR);
        if (body === null) return;
        const style = getComputedStyle(body);
        if (style.position !== "sticky") return;
        // The sticky copy travels within its containing block, not the section:
        // the contact copy pins inside .contact-runway (row 1), while every other
        // beat's copy is a direct child, so the parent IS the section.
        const container = body.parentElement ?? node;
        const containerStyle = getComputedStyle(container);
        const containerPaddingTop = Number.parseFloat(containerStyle.paddingTop) || 0;
        // Sticky travel ends at the container's CONTENT box, not its border
        // box: offsetHeight overshot the unpark boundary by the paddings
        // (~116px on the about beat), so every release threshold fired while
        // the body was already riding (2026-07-27).
        const travel = container.clientHeight
          - containerPaddingTop
          - (Number.parseFloat(containerStyle.paddingBottom) || 0)
          - body.offsetHeight;
        if (travel <= (PIN_EDGE + HYSTERESIS) * 2) return;
        // The flow top reads from the NON-sticky container: a stuck body's own
        // offsetTop includes its current sticky displacement (the Chrome
        // behavior), so any measure() taken mid-pin — mobile URL-bar resize,
        // bfcache restore, a post-ready resize under restored scroll — would
        // corrupt every window and hold derived from it. Every measured body
        // is the first in-flow child at its container's content top.
        const pinStart = viewport.scrollY
          + container.getBoundingClientRect().top
          + containerPaddingTop
          - (Number.parseFloat(style.top) || 0);
        const inset = PIN_EDGE + HYSTERESIS;
        // Mobile profile morph hold trimmed 0.4 -> 0.34 (2026-07-27): the
        // copy-free deer->organism stretch after the hero read as dead
        // scroll; 0.34 still finishes the morph before the statement inks.
        const lowInset = body.classList.contains("chapter-copy--profile")
          ? style.display === "grid" ? Math.max(inset, travel * 0.34) : inset
          : body.classList.contains("chapter-copy--hero")
            ? 0
            : body.classList.contains("chapter-copy--contact")
              ? viewport.mobile ? Math.max(inset, travel * CONTACT_COPY_HOLD) : LOW_INSET
              : LOW_INSET;
        pinWindows.set(index, {
          releaseLow: positionAt(pinStart + lowInset - HYSTERESIS, index),
          engageLow: positionAt(pinStart + lowInset, index),
          engageHigh: positionAt(pinStart + travel - inset, index),
          releaseHigh: positionAt(pinStart + travel - PIN_EDGE, index),
        });
        // Ink may never leave the park (rationale in copy-motion.ts beside
        // setJourneyRideGuards): the envelope fades across the tail of the
        // predicted travel, the live factor below covers prediction drift.
        const guardSpan = Math.min(
          RIDE_GUARD_SPAN,
          Math.max(PIN_EDGE, travel * RIDE_GUARD_TRAVEL_SHARE),
        );
        rideGuards.set(index, {
          from: positionAt(pinStart + travel - guardSpan, index),
          to: positionAt(pinStart + travel, index),
        });
        pinnedBodies.set(index, {
          body,
          stickyTop: Number.parseFloat(style.top) || 0,
          lastOffsetY: 0,
        });
        if (body.classList.contains("chapter-copy--profile")) {
          registerHold(
            "about",
            pinStart + lowInset - HOLD_SEAT_LEAD,
            pinStart + travel - PIN_EDGE + HOLD_SEAT_TAIL,
            index,
            HOLD_SEAT_RUNWAY,
            HOLD_SEAT_RUNWAY_OUT,
          );
        }
        if (body.classList.contains("chapter-copy--instrument")) {
          registerHold(
            "instrument",
            pinStart + lowInset - HOLD_SEAT_LEAD,
            pinStart + travel - PIN_EDGE + HOLD_SEAT_TAIL,
            index,
            HOLD_SEAT_RUNWAY,
            HOLD_SEAT_RUNWAY_OUT,
          );
        }
        if (index === profileIndex && style.display === "grid") {
          pageWindows.set(`${index}:statement`, {
            releaseLow: positionAt(pinStart + lowInset - HYSTERESIS, index),
            engageLow: positionAt(pinStart + lowInset, index),
            engageHigh: positionAt(pinStart + travel * 0.68 - HYSTERESIS, index),
            releaseHigh: positionAt(pinStart + travel * 0.68, index),
          });
          pageWindows.set(`${index}:record`, {
            releaseLow: positionAt(pinStart + travel * 0.74 - HYSTERESIS, index),
            engageLow: positionAt(pinStart + travel * 0.74, index),
            engageHigh: positionAt(pinStart + travel - inset, index),
            releaseHigh: positionAt(pinStart + travel - PIN_EDGE, index),
          });
        }
      });
      if (workStage !== null) {
        const releaseInset = workStage.slice * 0.18;
        const engageInset = releaseInset + HYSTERESIS;
        workStage.articles.forEach((article, beat) => {
          const index = options.nodes.indexOf(article);
          if (index < 0) return;
          const start = workBeatStart(workStage, beat);
          pinWindows.set(index, {
            releaseLow: positionAt(start + releaseInset, index),
            engageLow: positionAt(start + engageInset, index),
            engageHigh: positionAt(start + workStage.slice - engageInset, index),
            releaseHigh: positionAt(start + workStage.slice - releaseInset, index),
          });
          if (beat === 0) registerHold("work", start + engageInset, start + workStage.slice - releaseInset, index);
        });
      }
      setJourneyPinWindows(pinWindows);
      setJourneyPageWindows(pageWindows);
      setJourneyRideGuards(rideGuards);
      pageWindowsActive = pageWindows.size > 0;
      syncWorkBandTop(workStage);
    },
    update(input): JourneyFrame {
      const positionOf = (scrollPosition: number): number => {
        let progress = 0;
        for (let index = 1; index < anchors.length; index += 1) {
          if (scrollPosition > anchors[index]) continue;
          progress = (index - 1 + clamp((scrollPosition - anchors[index - 1]) / Math.max(1, anchors[index] - anchors[index - 1]))) / (anchors.length - 1);
          break;
        }
        if (scrollPosition >= (anchors.at(-1) ?? 0)) progress = 1;
        const raw = progress * (options.nodes.length - 1);
        return input.reducedMotion ? Math.round(raw) : raw;
      };
      const position = positionOf(input.scrollPosition);
      const copyPosition = input.copyScrollPosition === undefined
        ? position
        : positionOf(input.copyScrollPosition);
      const interactiveIndex = Math.round(copyPosition);
      let settling = false;
      if (input.reducedMotion) {
        liveGuards.clear();
        setJourneyLiveGuards(liveGuards);
        clearStyles();
      } else {
        // Live displacement factors must land before any motion resolves —
        // the mask resolves the same latches later in this frame. The rect
        // includes our own exit-nudge transform; subtract last frame's write
        // so a mid-print nudge does not read as displacement.
        for (const [index, meta] of pinnedBodies) {
          const drift = Math.abs(
            meta.body.getBoundingClientRect().top - meta.stickyTop - meta.lastOffsetY,
          );
          liveGuards.set(index, 1 - clamp(drift / RIDE_FADE_PX));
        }
        setJourneyLiveGuards(liveGuards);
      }
      const chaseNow = input.nowMs ?? performance.now();
      const chaseDelta = lastChaseNow === null
        ? 0
        : Math.min(0.05, Math.max(0, (chaseNow - lastChaseNow) / 1000));
      lastChaseNow = chaseNow;
      // Crossing to the desktop profile strands the mobile cascade's inline
      // row styles (opacity 0 / clip) with no writer left — the copy looked
      // erased after a desktop->mobile->desktop round trip (2026-07-27).
      if (!input.mobile && cascadeStylesLive) {
        clearCascadeStyles();
        cascadeStylesLive = false;
        chase.clear();
      }
      const easeInk = (gate: HTMLElement, target: number, guard: number): number => {
        const previous = chase.get(gate) ?? target;
        const next = chaseDelta === 0
          ? target
          : target > previous
            ? damp(previous, target, CASCADE_IN_LAMBDA, chaseDelta)
            : damp(previous, target, CASCADE_OUT_LAMBDA, chaseDelta);
        const applied = Math.min(next, guard);
        chase.set(gate, applied);
        return applied;
      };
      if (!input.reducedMotion) copies.forEach((copy, index) => {
        const motion = resolveJourneyCopyMotion(copyPosition, index, index === copies.length - 1);
        const target = index === 0 ? motion.opacity * input.introReveal : motion.opacity;
        const cascaded = input.mobile && cascades.has(copy);
        const previous = chase.get(copy);
        const opacity = cascaded
          ? easeInk(copy, target, liveGuards.get(index) ?? 1)
          : target;
        settling ||= motion.settling || Math.abs(opacity - target) > 0.002;
        const meta = pinnedBodies.get(index);
        if (meta !== undefined) meta.lastOffsetY = cascaded ? 0 : motion.offsetY;
        copy.style.opacity = opacity.toFixed(3);
        // A cascaded gate stands still — the rows carry all motion; the
        // block-level exit nudge read as the whole section sliding up.
        copy.style.transform = cascaded
          ? "translate3d(0, 0px, 0)"
          : `translate3d(0, ${motion.offsetY.toFixed(2)}px, 0)`;
        if (cascaded) {
          applyCascade(copy, opacity, previous === undefined || target >= previous ? 1 : -1);
        }
        copy.style.willChange = opacity > 0.002 && opacity < 0.998 ? "transform, opacity" : "auto";
        const workOwnsPointer = options.nodes[index]?.matches(".work-intro, .project") === true;
        if (!workOwnsPointer) {
          copy.style.pointerEvents = index === interactiveIndex && opacity >= 0.08
            ? "auto"
            : "none";
        }
      });
      if (!input.reducedMotion && pageWindowsActive && statement !== null && record !== null) {
        for (const [page, element] of [["statement", statement], ["record", record]] as const) {
          const motion = resolveJourneyPageMotion(copyPosition, profileIndex, page);
          const cascaded = input.mobile && cascades.has(element);
          const previous = chase.get(element);
          const opacity = cascaded
            ? easeInk(element, motion.opacity, liveGuards.get(profileIndex) ?? 1)
            : motion.opacity;
          settling ||= motion.settling || Math.abs(opacity - motion.opacity) > 0.002;
          element.style.opacity = opacity.toFixed(3);
          element.style.transform = cascaded
            ? "translate3d(0, 0px, 0)"
            : `translate3d(0, ${motion.offsetY.toFixed(2)}px, 0)`;
          if (cascaded) {
            applyCascade(element, opacity, previous === undefined || motion.opacity >= previous ? 1 : -1);
          }
          element.style.willChange = opacity > 0.002 && opacity < 0.998 ? "transform, opacity" : "auto";
          element.style.pointerEvents = opacity < 0.08 ? "none" : "";
        }
      }
      frame.statePosition = position;
      frame.copyPosition = copyPosition;
      frame.copySettling = settling;
      // Beat holds clear the ribbon from under arriving copy, so they track
      // the same native position the copy inks with; ThreadPlacement eases
      // the applied push on the wall clock. The non-grid fallback has no
      // measured page windows; ramp the about hold over the same half-beat
      // window the rounded gate covered — a 0->1 step mid-scroll is a
      // visible discontinuity in the scene weights.
      frame.beatHolds.about = input.mobile
        ? pageWindowsActive
          ? holdWeight("about", copyPosition)
          : Math.min(smooth(clamp((copyPosition - 0.5) / 0.2)), 1 - smooth(clamp((copyPosition - 1.3) / 0.2)))
        : 0;
      frame.beatHolds.instrument = input.mobile ? holdWeight("instrument", copyPosition) : 0;
      frame.beatHolds.work = input.mobile ? holdWeight("work", copyPosition) : 0;
      return frame;
    },
    reset(): void {
      resetJourneyCopyMotion();
      clearStyles();
      anchors.length = 0;
      holds.clear();
      pinnedBodies.clear();
      liveGuards.clear();
      chase.clear();
      lastChaseNow = null;
      pageWindowsActive = false;
      frame.statePosition = 0;
      frame.copyPosition = 0;
      frame.copySettling = false;
      frame.beatHolds.about = 0;
      frame.beatHolds.instrument = 0;
      frame.beatHolds.work = 0;
      setJourneyPinWindows(new Map());
      setJourneyPageWindows(new Map());
      setJourneyRideGuards(new Map());
      setJourneyLiveGuards(new Map());
      syncWorkBandTop(null);
    },
    dispose(): void {
      if (disposed) return;
      this.reset();
      disposed = true;
    },
  };
}
