import type { Vector2 } from "three";
import type { CaseMotion } from "../../../shared/case-motion";
import { clamp } from "../../scalar-math";
import { JOURNEY_STATE_COUNT } from "./state-catalog";

export type ThreadFrame = {
  readonly statePosition: number;
  readonly pointer: Vector2;
  readonly mobile: boolean;
  readonly time: number;
  // Pause-aware scene clock accumulated only while motion is enabled, so
  // thread phase stays continuous across reduced-motion/hidden/index gates.
  readonly motionTime: number;
  readonly motionEnabled: boolean;
  readonly caseView: CaseMotion;
  readonly beatHolds: {
    readonly about: number;
    readonly instrument: number;
    readonly work: number;
  };
};

export type ThreadUpdate = {
  readonly inversion: number;
  readonly animate: boolean;
};

export type ResolvedThreadFrame = {
  clampedPosition: number;
  journeyFrom: number;
  journeyTo: number;
  motionTime: number;
};

export function resolveThreadFrame(frame: ThreadFrame, result: ResolvedThreadFrame): void {
  const clampedPosition = clamp(frame.statePosition, 0, JOURNEY_STATE_COUNT - 1);
  const journeyFrom = Math.min(JOURNEY_STATE_COUNT - 1, Math.floor(clampedPosition));
  result.clampedPosition = clampedPosition;
  result.journeyFrom = journeyFrom;
  result.journeyTo = Math.min(JOURNEY_STATE_COUNT - 1, journeyFrom + 1);
  result.motionTime = frame.motionTime;
}
