import type { MachineFlow, MachineSample } from "./contract";
import { hashUnit } from "../deterministic-hash";
import { parked } from "./sample-primitives";
import { LANE_MIN, LANE_SPAN, RETURN_MAX } from "./wire-scales";

export const TOKEN_CHARS = "+=<>/#:~";
export const LANE_Y = [1.58, 0.04, -1.5] as const;
export const LANE_LABELS = ["01/PLAN", "02/BUILD", "03/VALIDATE"] as const;
export const LANE_MAX = LANE_MIN + LANE_SPAN;
export const GATE_X = RETURN_MAX;
export const RETURN_Y = -2.42;

export function tokenX(lane: number, token: number): number {
  return LANE_MIN + 0.25 + hashUnit(lane * 31 + token, 41) * (LANE_SPAN - 0.5);
}

export function tokenSample(
  lane: number,
  token: number,
  inCluster: number,
  x: number,
  glyph: string,
  bold: number,
  flow: MachineFlow,
): MachineSample {
  const y = LANE_Y[lane] + (hashUnit(lane * 89 + token, 43) - 0.5) * 0.05;
  if (inCluster === 0) {
    return { x, y, z: 0, size: bold, shade: 1, flow, glyph: "☐" };
  }
  if (inCluster === 1) {
    return { x, y, z: 0.02, size: bold * 0.6, shade: 1, flow, glyph };
  }
  if (inCluster === 2) {
    return { x: x + 0.06, y: y - 0.06, z: -0.1, size: bold, shade: 0.3, flow, glyph: "☐" };
  }
  if (inCluster === 3) {
    return { x: x - 0.26, y, z: 0, size: 0.55, shade: 0.3, flow, glyph: "·" };
  }
  return { ...parked(x, y, 0), flow };
}

export function returnRailPoint(t: number): { x: number; y: number } {
  const drop = 0.6;
  const run = GATE_X - LANE_MIN;
  const rise = LANE_Y[0] - 0.3 - RETURN_Y;
  const total = drop + run + rise;
  const d = t * total;
  if (d < drop) return { x: GATE_X, y: LANE_Y[2] - 0.32 - d };
  if (d < drop + run) return { x: GATE_X - (d - drop), y: RETURN_Y };
  return { x: LANE_MIN, y: RETURN_Y + (d - drop - run) };
}
