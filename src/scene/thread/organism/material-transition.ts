import { clamp, smooth } from "../../scalar-math";

export function lerp(from: number, to: number, mix: number): number {
  return from + (to - from) * mix;
}

export function stage(start: number, end: number, value: number): number {
  return smooth(clamp((value - start) / Math.max(0.000_1, end - start)));
}

export function pulse(
  enterStart: number,
  enterEnd: number,
  exitStart: number,
  exitEnd: number,
  value: number,
): number {
  return stage(enterStart, enterEnd, value) * (1 - stage(exitStart, exitEnd, value));
}
