import { clamp, smooth } from "./math";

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
const SETTLE_MS = 150;
const EXIT_DISTANCE_PX = 24;

export type JourneyCopyMotion = {
  readonly opacity: number;
  readonly offsetY: number;
};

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
  const engage = isFinal ? FINAL_ENGAGE_DISTANCE : ENGAGE_DISTANCE;
  const release = isFinal ? FINAL_RELEASE_DISTANCE : RELEASE_DISTANCE;
  const key = `${journeyIndex}${isFinal ? "F" : ""}`;
  let latch = latches.get(key);
  if (latch === undefined) {
    const engaged = distance <= engage;
    latch = { engaged, changedAt: -Infinity, fromOpacity: engaged ? 1 : 0 };
    latches.set(key, latch);
  }
  if (latch.engaged ? distance > release : distance < engage) {
    latch.fromOpacity = latchedOpacity(latch, now);
    latch.engaged = !latch.engaged;
    latch.changedAt = now;
  }
  const opacity = latchedOpacity(latch, now);
  const direction = signedDistance < 0 ? 1 : -1;
  return {
    opacity,
    offsetY: direction * (1 - opacity) * EXIT_DISTANCE_PX,
  };
}
