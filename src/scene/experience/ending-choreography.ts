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

// `enabled` already folds `caseDocked` in, so as adjacent positional booleans
// the two would transpose silently and surface only as a visual regression.
type FrameFlags = {
  readonly enabled: boolean;
  readonly caseDocked: boolean;
  readonly mobile: boolean;
};

export function resolveEndingChoreography(
  controller: EndingControllerHandle,
  glyphDeer: GlyphBlockDeer,
  organism: ThreadOrganism,
  timestamp: number,
  statePosition: number,
  endingStateStart: number,
  atDocumentEnd: boolean,
  { enabled, caseDocked, mobile }: FrameFlags,
  result: EndingChoreography,
): void {
  const approach = clamp(statePosition - endingStateStart);
  const snapshot = controller.update({
    now: timestamp,
    atDocumentEnd,
    enabled,
    wolfAsset: glyphDeer.wolfAssetState,
  });
  // The contact resolve is a LANDING composition beat — it retires the machine
  // as the journey lands on contact — and the landing behind an open case is
  // inert, parked wherever the entry left it. Reloading a ?project= URL parks
  // it by scroll anchoring: the deferred work-stage layout grows under the
  // restored offset and the browser re-anchors it to the document end, which
  // is where the late project beats sit (agent-skills, nuke-skills, sedno). The case
  // then docked its machine into a page whose journey read the contact beat
  // and the resolve erased it — fig. 01 stayed empty for the whole visit
  // (2026-08-17). The deer ending is already excluded from a docked case
  // through `enabled`; this is the same exclusion for the machine the case
  // owns.
  organism.setContactResolve(caseDocked ? 0 : smooth(approach / 0.62));
  result.approach = approach;
  result.progress = snapshot.progress;
  result.needsFrame = snapshot.needsFrame;
  result.reassemble = endingReassemble(approach, mobile);
  result.poseSettle = endingPoseSettle(approach);
}
