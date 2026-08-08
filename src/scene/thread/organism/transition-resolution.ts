import type { PerspectiveCamera } from "three";
import { clamp, smooth } from "../../scalar-math";
import { machineForState } from "../machine-state";
import { STATES, VISUAL_LAYOUT } from "./state-catalog";
import { ThreadPoseResolver } from "./pose-resolver";
import { lerp } from "./material-transition";
import type {
  ResolvedThreadFrame,
  ThreadFrame,
} from "./frame-resolution";
import type { MobileDockingLayout } from "./mobile-docking";

export const CASE_SETTLE = 0.3;

// One state unit spans a whole journey beat, so this is sub-pixel: it exists to
// ignore float noise in the published position, not real movement.
const SEED_EPSILON = 1e-3;

type ThreadState = (typeof STATES)[number];

type ThreadTransition = {
  caseActive: boolean;
  caseProgress: number;
  travelMode: boolean;
  fromIndex: number;
  toIndex: number;
  rawMix: number;
  mix: number;
  from: ThreadState;
  to: ThreadState;
  fromX: number;
  fromY: number;
  fromScale: number;
  toX: number;
  toY: number;
  toScale: number;
  fromPosed: boolean;
  toPosed: boolean;
};

// The docking layout carries the two stages bracketing the scroll position,
// but a flight's from-state is not always the lower one: when the case travel
// takes over it departs from whichever beat the seed was dominant in. Resolve
// the band by state rather than by slot, or that beat reads as unmeasured and
// the pose falls back to the raw catalog state.
function journeyStage(
  docking: MobileDockingLayout,
  stateIndex: number,
): { frame: DOMRect | null; offset: number } | null {
  if (stateIndex === docking.journeyFromState) {
    return { frame: docking.journeyFromFrame, offset: docking.journeyFromOffset };
  }
  if (stateIndex === docking.journeyToState) {
    return { frame: docking.journeyToFrame, offset: docking.journeyToOffset };
  }
  return null;
}

export class ThreadTransitionResolver {
  private caseSeed: { from: number; to: number; rawMix: number; position: number } | null = null;
  private readonly poseResolver: ThreadPoseResolver;
  private readonly handoffPoseCarrier = { x: 0, y: 0, scale: 1 };
  private readonly casePoseCarrier = { x: 0, y: 0, scale: 1 };
  private readonly journeyFromCarrier = { x: 0, y: 0, scale: 1 };
  private readonly journeyToCarrier = { x: 0, y: 0, scale: 1 };
  private readonly transition: ThreadTransition = {
    caseActive: false,
    caseProgress: 0,
    travelMode: false,
    fromIndex: 0,
    toIndex: 0,
    rawMix: 0,
    mix: 0,
    from: STATES[0],
    to: STATES[0],
    fromX: 0,
    fromY: 0,
    fromScale: 1,
    toX: 0,
    toY: 0,
    toScale: 1,
    fromPosed: false,
    toPosed: false,
  };

  constructor(camera: PerspectiveCamera, strands: number, samples: number) {
    this.poseResolver = new ThreadPoseResolver(camera, strands, samples);
  }

  resolve(
    frame: ThreadFrame,
    resolvedFrame: ResolvedThreadFrame,
    docking: MobileDockingLayout,
  ): ThreadTransition {
    const {
      clampedPosition,
      journeyFrom,
      journeyTo,
    } = resolvedFrame;
    const caseActive = frame.caseView.kind === "case";
    const CASE_TRAVEL_END = 0.75;
    const caseProgress = caseActive ? clamp(frame.caseView.progress) : 0;
    const caseHandoff = caseActive ? frame.caseView.handoff : null;
    const handoffP = caseHandoff !== null ? clamp(caseHandoff.progress) : 0;
    const handoffLive = caseHandoff !== null && handoffP > 0;
    // The seed is where the case DEPARTED from, and the departure point moves:
    // a case→case handoff never leaves case-active, yet the controller re-parks
    // the page on the arriving project's beat, so a seed keyed only on "the
    // first case-active frame" spends the whole close converging on the beat
    // the run started at and discharges the difference — a whole band of pose
    // and the paper/ink inversion with it — in the single frame the index
    // resolution takes over. Key it on the position it was taken at instead;
    // an arrival in flight owns the blend, so defer the re-seed until it ends.
    // Re-seeding mid-case cannot show, but not because of the mix: every
    // position jump a case makes lands inside a cut's fully-closed hold
    // (close.ts restores the landing at its holdAt, the arrival swaps there
    // too), so the frame that discharges the seed difference is never
    // presented uncovered.
    const seedStale = this.caseSeed !== null
      && !handoffLive
      && Math.abs(clampedPosition - this.caseSeed.position) > SEED_EPSILON;
    if (!caseActive) {
      this.caseSeed = null;
    } else if (this.caseSeed === null || seedStale) {
      this.caseSeed = {
        from: journeyFrom,
        to: journeyTo,
        rawMix: clamp(clampedPosition - journeyFrom),
        position: clampedPosition,
      };
    }
    const seed = this.caseSeed;
    const seedDominant01 = seed !== null && seed.rawMix >= 0.5 ? 1 : 0;
    const travelMode = handoffLive
      || (caseActive && (seed === null || caseProgress >= CASE_SETTLE));
    const fromIndex = handoffLive && caseActive
      ? VISUAL_LAYOUT.caseState(frame.caseView.projectIndex)
      : caseActive && seed !== null
        ? travelMode
          ? (seedDominant01 === 1 ? seed.to : seed.from)
          : seed.from
        : journeyFrom;
    const toIndex = handoffLive
      ? VISUAL_LAYOUT.caseState(caseHandoff.toProjectIndex)
      : caseActive && seed !== null
        ? travelMode
          ? VISUAL_LAYOUT.caseState(frame.caseView.projectIndex)
          : seed.to
        : journeyTo;
    const rawMix = handoffLive
      ? handoffP
      : caseActive && seed !== null
        ? travelMode
          ? Math.min(1, (caseProgress - CASE_SETTLE) / (CASE_TRAVEL_END - CASE_SETTLE))
          : lerp(seed.rawMix, seedDominant01, caseProgress / CASE_SETTLE)
        : clampedPosition - journeyFrom;
    const mix = smooth(rawMix);
    const from = STATES[fromIndex];
    const to = STATES[toIndex];
    const caseStateIndex = caseActive
      ? VISUAL_LAYOUT.caseState(frame.caseView.projectIndex)
      : -1;
    const caseMachine = caseStateIndex >= 0 ? machineForState(caseStateIndex) : undefined;
    const casePose = caseActive && caseMachine !== undefined
      ? frame.mobile
        ? this.poseResolver.caseDockPose(
            caseMachine.kind,
            caseStateIndex,
            true,
            docking.caseFrame,
            this.casePoseCarrier,
          )
          ?? this.poseResolver.caseMobilePose(caseMachine.kind, caseStateIndex, this.casePoseCarrier)
        : this.poseResolver.caseDockPose(
            caseMachine.kind,
            caseStateIndex,
            false,
            docking.caseFrame,
            this.casePoseCarrier,
          )
      : null;
    const handoffStateIndex = handoffLive
      ? VISUAL_LAYOUT.caseState(caseHandoff.toProjectIndex)
      : -1;
    const handoffMachine = handoffStateIndex >= 0 ? machineForState(handoffStateIndex) : undefined;
    const handoffPose = handoffLive && handoffMachine !== undefined
      ? frame.mobile
        ? this.poseResolver.caseDockPose(
            handoffMachine.kind,
            handoffStateIndex,
            true,
            docking.caseFrame,
            this.handoffPoseCarrier,
          )
          ?? this.poseResolver.caseMobilePose(handoffMachine.kind, handoffStateIndex, this.handoffPoseCarrier)
        : this.poseResolver.caseDockPose(
            handoffMachine.kind,
            handoffStateIndex,
            false,
            docking.caseFrame,
            this.handoffPoseCarrier,
          )
      : null;
    const fromJourneyStage = frame.mobile ? journeyStage(docking, fromIndex) : null;
    const toJourneyStage = frame.mobile ? journeyStage(docking, toIndex) : null;
    const fromJourneyPose = frame.mobile && !(casePose !== null && fromIndex === caseStateIndex)
      ? this.poseResolver.journeyMobilePose(
          fromIndex,
          fromJourneyStage?.frame ?? null,
          fromJourneyStage?.offset ?? 0,
          docking.hasSettledWorkStage,
          this.journeyFromCarrier,
        )
      : null;
    const toJourneyPose = frame.mobile
      && !(handoffPose !== null && toIndex === handoffStateIndex)
      && !(casePose !== null && toIndex === caseStateIndex)
      ? this.poseResolver.journeyMobilePose(
          toIndex,
          toJourneyStage?.frame ?? null,
          toJourneyStage?.offset ?? 0,
          docking.hasSettledWorkStage,
          this.journeyToCarrier,
        )
      : null;
    const fromX = casePose !== null && fromIndex === caseStateIndex
      ? casePose.x
      : fromJourneyPose !== null ? fromJourneyPose.x : from.x;
    const fromY = casePose !== null && fromIndex === caseStateIndex
      ? casePose.y
      : fromJourneyPose !== null ? fromJourneyPose.y : from.y;
    const fromScale = casePose !== null && fromIndex === caseStateIndex
      ? casePose.scale
      : fromJourneyPose !== null ? fromJourneyPose.scale : from.scale;
    const toX = handoffPose !== null && toIndex === handoffStateIndex
      ? handoffPose.x
      : casePose !== null && toIndex === caseStateIndex
        ? casePose.x
        : toJourneyPose !== null ? toJourneyPose.x : to.x;
    const toY = handoffPose !== null && toIndex === handoffStateIndex
      ? handoffPose.y
      : casePose !== null && toIndex === caseStateIndex
        ? casePose.y
        : toJourneyPose !== null ? toJourneyPose.y : to.y;
    const toScale = handoffPose !== null && toIndex === handoffStateIndex
      ? handoffPose.scale
      : casePose !== null && toIndex === caseStateIndex
        ? casePose.scale
        : toJourneyPose !== null ? toJourneyPose.scale : to.scale;
    const fromPosed = frame.mobile && (
      (casePose !== null && fromIndex === caseStateIndex)
      || fromJourneyPose !== null
    );
    const toPosed = frame.mobile && (
      (handoffPose !== null && toIndex === handoffStateIndex)
      || (casePose !== null && toIndex === caseStateIndex)
      || toJourneyPose !== null
    );

    this.transition.caseActive = caseActive;
    this.transition.caseProgress = caseProgress;
    this.transition.travelMode = travelMode;
    this.transition.fromIndex = fromIndex;
    this.transition.toIndex = toIndex;
    this.transition.rawMix = rawMix;
    this.transition.mix = mix;
    this.transition.from = from;
    this.transition.to = to;
    this.transition.fromX = fromX;
    this.transition.fromY = fromY;
    this.transition.fromScale = fromScale;
    this.transition.toX = toX;
    this.transition.toY = toY;
    this.transition.toScale = toScale;
    this.transition.fromPosed = fromPosed;
    this.transition.toPosed = toPosed;
    return this.transition;
  }
}
