import { clamp, smooth } from "./math";

const FULL_OPACITY_DISTANCE = 0.16;
const HIDDEN_DISTANCE = 0.44;
// The final journey moment (contact) is anchored at max scroll by
// main.ts measureJourney, so under the standard fade its copy only reaches full
// opacity once the heading has been pushed to the top of the viewport — at the
// natural resting/reading position (heading centered) it renders grey. Measured
// 2026-07-13 on the live branch: container opacity 0.27 with the heading at 53vh,
// only reaching 1.0 once the heading sat at 16vh. The final moment never scrolls
// past its own anchor, so it never needs to fade back out; widen its resolve
// window so it reaches full contrast while the heading is still framed and holds
// it to the bottom. FINAL_HIDDEN_DISTANCE stays inside the staged copy-free beat:
// the preceding moment is already invisible 0.56 units before the anchor, so
// contact only begins appearing (0.52 units out) after the previous copy is gone.
const FINAL_FULL_OPACITY_DISTANCE = 0.36;
const FINAL_HIDDEN_DISTANCE = 0.52;
const EXIT_DISTANCE_PX = 24;

export type JourneyCopyMotion = {
  readonly opacity: number;
  readonly offsetY: number;
};

export function resolveJourneyCopyMotion(
  position: number,
  journeyIndex: number,
  isFinal = false,
): JourneyCopyMotion {
  const signedDistance = position - journeyIndex;
  const fullDistance = isFinal ? FINAL_FULL_OPACITY_DISTANCE : FULL_OPACITY_DISTANCE;
  const hiddenDistance = isFinal ? FINAL_HIDDEN_DISTANCE : HIDDEN_DISTANCE;
  const fade = clamp(
    (Math.abs(signedDistance) - fullDistance) / (hiddenDistance - fullDistance),
  );
  const opacity = 1 - smooth(fade);
  const direction = signedDistance < 0 ? 1 : -1;
  return {
    opacity,
    offsetY: direction * (1 - opacity) * EXIT_DISTANCE_PX,
  };
}
