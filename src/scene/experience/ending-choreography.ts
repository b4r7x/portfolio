import type { EndingControllerHandle } from "../ending/controller";
import type { GlyphBlockDeer } from "../ending/glyph-deer";
import { endingPoseSettle, endingReassemble } from "../ending/glyph-deer";
import type { ThreadOrganism } from "../thread/organism";
import { clamp, smooth } from "../scalar-math";

export type EndingChoreography = {
  approach: number;
  progress: number;
  needsFrame: boolean;
  reassemble: number;
  poseSettle: number;
};

export function resolveEndingChoreography(
  controller: EndingControllerHandle,
  glyphDeer: GlyphBlockDeer,
  organism: ThreadOrganism,
  timestamp: number,
  statePosition: number,
  endingStateStart: number,
  atDocumentEnd: boolean,
  enabled: boolean,
  mobile: boolean,
  result: EndingChoreography,
): void {
  const approach = clamp(statePosition - endingStateStart);
  const snapshot = controller.update({
    now: timestamp,
    atDocumentEnd,
    enabled,
    wolfAsset: glyphDeer.wolfAssetState,
  });
  organism.setContactResolve(smooth(approach / 0.62));
  result.approach = approach;
  result.progress = snapshot.progress;
  result.needsFrame = snapshot.needsFrame;
  result.reassemble = endingReassemble(approach, mobile);
  result.poseSettle = endingPoseSettle(approach);
}
