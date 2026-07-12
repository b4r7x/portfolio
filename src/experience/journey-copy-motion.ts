import { clamp, smooth } from "./math";

const FULL_OPACITY_DISTANCE = 0.16;
const HIDDEN_DISTANCE = 0.44;
const EXIT_DISTANCE_PX = 24;

export type JourneyCopyMotion = {
  readonly opacity: number;
  readonly offsetY: number;
};

export function resolveJourneyCopyMotion(
  position: number,
  journeyIndex: number,
): JourneyCopyMotion {
  const signedDistance = position - journeyIndex;
  const fade = clamp(
    (Math.abs(signedDistance) - FULL_OPACITY_DISTANCE)
      / (HIDDEN_DISTANCE - FULL_OPACITY_DISTANCE),
  );
  const opacity = 1 - smooth(fade);
  const direction = signedDistance < 0 ? 1 : -1;
  return {
    opacity,
    offsetY: direction * (1 - opacity) * EXIT_DISTANCE_PX,
  };
}
