import { PROJECTS } from "../../shared/projects";
import { clamp, smooth } from "../scalar-math";
import { STATIC_JOURNEY_STATE_COUNT } from "../thread/layout";

// Quantized scrub (2026-07-16): the old distance fade parked copy at ~55%
// gray ink whenever scroll rested mid-band (jury evidence, 72/74-settled-*).
// Copy visibility is now binary with hysteresis: a band engages once the
// anchor distance drops under ENGAGE, releases once it rises past RELEASE,
// and every crossing tweens the group fully in or out over SETTLE_MS. The
// tween is a pure function of the latched crossing state — reversing scroll
// across the opposite threshold re-latches from the currently displayed
// value, so no wall-clock accumulation survives a reversal and there is
// never a pop.
const ENGAGE_DISTANCE = 0.38;
const RELEASE_DISTANCE = 0.44;
// The final moment (contact) is anchored at max scroll by main.ts
// measureJourney and never scrolls past its own anchor, so under the
// standard window it would only engage with the heading pushed to the top of
// the viewport. Its wider window reaches full ink while the heading is still
// framed, yet stays inside the staged copy-free beat: the preceding moment
// releases 0.56 units before the anchor, so contact engages (0.5 units out)
// only after the previous copy is gone.
const FINAL_ENGAGE_DISTANCE = 0.5;
const FINAL_RELEASE_DISTANCE = 0.56;
// Project moments are pinned beats (N5, 2026-07-16 night): the copy is
// position:sticky inside its ~124svh (desktop) / ~150svh (mobile) section, so
// it must only be visible while the sticky travel holds it stationary.
// These distances approximate the pin range and are only the fallback when
// no measured pin window is registered (see setJourneyPinWindows below).
// Outside the window the machine metamorphosis owns the viewport.
const PROJECT_ENGAGE_DISTANCE = 0.22;
const PROJECT_RELEASE_DISTANCE = 0.28;
const PROJECT_ENGAGE_DISTANCE_MOBILE = 0.15;
const PROJECT_RELEASE_DISTANCE_MOBILE = 0.2;
const PROJECT_BAND_END = STATIC_JOURNEY_STATE_COUNT + PROJECTS.length;
const SETTLE_MS = 150;
const EXIT_DISTANCE_PX = 24;
// Registered pin windows fade a full-viewport composition that stands still
// (2026-07-18, upward-exit fix): a 24px directional shift on a pinned block
// reads as a jump ("nie lubimy skakania"), so its exit keeps a smaller nudge
// — enough to cue direction, not enough to look like the block moved. The
// anchor-fallback (unpinned) paths keep the full 24px.
const PIN_EXIT_DISTANCE_PX = 10;

// 52rem mirrors the stylesheet breakpoint where the pin geometry changes.
// Lazy + guarded: this module's math also runs under node (unit tests).
let mobileProfile: MediaQueryList | null | undefined;

function isMobileProfile(): boolean {
  if (mobileProfile === undefined) {
    mobileProfile = typeof window === "undefined"
      ? null
      : window.matchMedia("(max-width: 52rem)");
  }
  return mobileProfile?.matches ?? false;
}

type JourneyCopyMotion = {
  readonly opacity: number;
  readonly offsetY: number;
  // True until the latched settle rests at its target. The tween is
  // wall-clock, so a caller that stops rendering the frame a crossing
  // happens (a programmatic jump that lands in one frame) would freeze the
  // copy at its pre-flip value — keep pumping frames while this is set.
  readonly settling: boolean;
};

// Pinned beats (the work index and the project moments) may only resolve
// while their sticky body stands still — a fade that fires outside the pin
// rides up with the page instead of appearing in place. The anchor-distance
// constants above only approximate the pin (section heights, copy heights
// and viewports all move it), so main.ts measures the real pin travel and
// registers per-index windows in journey-position units, inset so the settle
// completes on a stationary composition. Engaged bounds sit inside released
// bounds: the gap is the hysteresis band. Without a registered window (unit
// tests, missing markup) the distance constants above still apply.
export type JourneyPinWindow = {
  readonly releaseLow: number;
  readonly engageLow: number;
  readonly engageHigh: number;
  readonly releaseHigh: number;
};

let pinWindows: ReadonlyMap<number, JourneyPinWindow> = new Map();

export function setJourneyPinWindows(
  windows: ReadonlyMap<number, JourneyPinWindow>,
): void {
  pinWindows = windows;
}

// The latch fade is wall-clock (SETTLE_MS), so at speed its tail can outlive
// the sticky park and ride up with the released body (2026-07-27: copy must
// stand and only vanish upward, never scroll). The guard is a scroll-pure
// envelope zeroing ink across the last stretch of pin travel — applied HERE
// so both latch consumers (DOM styles and the Troika mask) read the same
// zero; guarding only one of them lets the other paint riding text.
export type JourneyRideGuard = { readonly from: number; readonly to: number };

let rideGuards: ReadonlyMap<number, JourneyRideGuard> = new Map();

export function setJourneyRideGuards(
  guards: ReadonlyMap<number, JourneyRideGuard>,
): void {
  rideGuards = guards;
}

// Predicted ride boundaries drift (sticky unpark lands ~100px off the
// offsetHeight arithmetic on the profile grid), so the position envelope
// alone let ink ride on wheel flicks. The controller measures the LIVE
// sticky displacement every frame and publishes a hard 0..1 factor per
// index — the backstop that makes "ink never leaves the park" true even
// when the predicted geometry is wrong.
let liveGuards: ReadonlyMap<number, number> = new Map();

export function setJourneyLiveGuards(guards: ReadonlyMap<number, number>): void {
  liveGuards = guards;
}

// Pages: the mobile about hold prints two alternating compositions
// (statement, then record) inside one pinned body. Each page gets its own
// sub-window of the pin travel, keyed "index:page", and resolves through
// the same latch machinery UNDER the journey-level gate — the page opacity
// multiplies the body opacity in main.ts and webgl-copy.ts. No registered
// window means pass-through: desktop, fallback and the pre-ready boot read
// every page at full ink.
// The about hold has exactly two pages. A page key is validated at the DOM
// boundary (parseJourneyPage); unknown markup falls through to full ink rather
// than silently gating the mask on a window that can never exist.
export type JourneyPage = "statement" | "record";

export function parseJourneyPage(value: string | null | undefined): JourneyPage | null {
  return value === "statement" || value === "record" ? value : null;
}

let pageWindows: ReadonlyMap<string, JourneyPinWindow> = new Map();

export function setJourneyPageWindows(
  windows: ReadonlyMap<string, JourneyPinWindow>,
): void {
  pageWindows = windows;
}

type BandLatch = {
  engaged: boolean;
  changedAt: number;
  fromOpacity: number;
};

// The DOM copy (main.ts) and the Troika mask (webgl-copy.ts) resolve the
// same indices with different final-window flags, so latches key on both —
// otherwise the two callers would flip one latch back and forth every frame
// wherever the windows disagree.
const latches = new Map<string, BandLatch>();

export function resetJourneyCopyMotion(): void {
  latches.clear();
}

function latchedOpacity(latch: BandLatch, now: number): number {
  const target = latch.engaged ? 1 : 0;
  const progress = smooth(clamp((now - latch.changedAt) / SETTLE_MS));
  return latch.fromOpacity + (target - latch.fromOpacity) * progress;
}

export function resolveJourneyCopyMotion(
  position: number,
  journeyIndex: number,
  isFinal = false,
  now = performance.now(),
): JourneyCopyMotion {
  const signedDistance = position - journeyIndex;
  const distance = Math.abs(signedDistance);
  const pin = pinWindows.get(journeyIndex);
  let withinEngage: boolean;
  let withinRelease: boolean;
  if (pin !== undefined) {
    withinEngage = position >= pin.engageLow && position <= pin.engageHigh;
    withinRelease = position >= pin.releaseLow && position <= pin.releaseHigh;
  } else {
    const isProject = journeyIndex >= STATIC_JOURNEY_STATE_COUNT
      && journeyIndex < PROJECT_BAND_END;
    let engage = isFinal ? FINAL_ENGAGE_DISTANCE : ENGAGE_DISTANCE;
    let release = isFinal ? FINAL_RELEASE_DISTANCE : RELEASE_DISTANCE;
    if (isProject) {
      const mobile = isMobileProfile();
      engage = mobile ? PROJECT_ENGAGE_DISTANCE_MOBILE : PROJECT_ENGAGE_DISTANCE;
      release = mobile ? PROJECT_RELEASE_DISTANCE_MOBILE : PROJECT_RELEASE_DISTANCE;
    }
    withinEngage = distance <= engage;
    withinRelease = distance <= release;
  }
  const key = `${journeyIndex}${isFinal ? "F" : ""}`;
  const exitDistance = pin !== undefined ? PIN_EXIT_DISTANCE_PX : EXIT_DISTANCE_PX;
  const motion = resolveLatchedMotion(key, withinEngage, withinRelease, signedDistance, now, exitDistance);
  const guard = rideGuards.get(journeyIndex);
  const envelope = guard === undefined
    ? 1
    : 1 - smooth(clamp((position - guard.from) / Math.max(1e-4, guard.to - guard.from)));
  const factor = envelope * (liveGuards.get(journeyIndex) ?? 1);
  return factor >= 1 ? motion : { ...motion, opacity: motion.opacity * factor };
}

export function resolveJourneyPageMotion(
  position: number,
  journeyIndex: number,
  page: JourneyPage,
  now = performance.now(),
): JourneyCopyMotion {
  const key = `${journeyIndex}:${page}`;
  const pin = pageWindows.get(key);
  if (pin === undefined) return { opacity: 1, offsetY: 0, settling: false };
  const withinEngage = position >= pin.engageLow && position <= pin.engageHigh;
  const withinRelease = position >= pin.releaseLow && position <= pin.releaseHigh;
  // Pages are pin-window semantics too, so they carry the smaller pinned nudge.
  return resolveLatchedMotion(
    key, withinEngage, withinRelease, position - journeyIndex, now, PIN_EXIT_DISTANCE_PX,
  );
}

// The ":" in page keys can never collide with the journey keys (`N`/`NF`),
// so both resolvers share one latch map and one reset.
function resolveLatchedMotion(
  key: string,
  withinEngage: boolean,
  withinRelease: boolean,
  signedDistance: number,
  now: number,
  exitDistance: number,
): JourneyCopyMotion {
  let latch = latches.get(key);
  if (latch === undefined) {
    const engaged = withinEngage;
    latch = { engaged, changedAt: -Infinity, fromOpacity: engaged ? 1 : 0 };
    latches.set(key, latch);
  }
  if (latch.engaged ? !withinRelease : withinEngage) {
    latch.fromOpacity = latchedOpacity(latch, now);
    latch.engaged = !latch.engaged;
    latch.changedAt = now;
  }
  const opacity = latchedOpacity(latch, now);
  const direction = signedDistance < 0 ? 1 : -1;
  return {
    opacity,
    offsetY: direction * (1 - opacity) * exitDistance,
    settling: latch.engaged ? opacity < 0.999 : opacity > 0.001,
  };
}
