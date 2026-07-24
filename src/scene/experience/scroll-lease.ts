import { clamp, damp } from "../scalar-math";

export function followScrollTarget(
  position: number,
  target: number,
  smoothTouch: boolean,
  delta: number,
  teleportThreshold: number,
): number {
  const next = !smoothTouch || Math.abs(target - position) > teleportThreshold
    ? target
    : damp(position, target, 12, delta);
  return Math.abs(target - next) < 0.25 ? target : next;
}

export function scrollImpulseEnergy(
  scrollDelta: number,
  viewportHeight: number,
  currentEnergy: number,
): number {
  const impulse = Math.abs(scrollDelta);
  if (impulse > 0.1 && impulse < viewportHeight * 0.5) {
    return Math.max(currentEnergy, clamp(impulse / Math.max(1, viewportHeight) * 7));
  }
  return currentEnergy;
}

export function decayScrollEnergy(energy: number, delta: number): number {
  return energy * Math.exp(-delta * 7.5);
}
