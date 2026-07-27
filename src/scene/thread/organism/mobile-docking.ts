import type { ResolvedThreadFrame, ThreadFrame } from "./frame-resolution";
import { VISUAL_LAYOUT } from "./state-catalog";
import { measureWorkStage } from "../../../shared/work-stage";

export type MobileDockingState = {
  profileCopy: HTMLElement | null;
  instrumentCopy: HTMLElement | null;
  workDirectory: HTMLElement | null;
  caseFrame: HTMLElement | null;
  journeyStages: readonly HTMLElement[] | null;
  hasSettledWorkStage: boolean | null;
  revision: MobileDockingRevision | null;
};

// The geometry inputs a docking measurement depends on. While every field is
// unchanged the previously measured layout is still valid, so ambient-only
// frames reuse it instead of rereading DOM rects.
type MobileDockingRevision = {
  mobile: boolean;
  caseOpen: boolean;
  caseProjectIndex: number;
  caseProgress: number;
  caseBodyScroll: number;
  journeyFrom: number;
  journeyTo: number;
  viewportHeight: number;
  scrollY: number;
  aboutHold: number;
  instrumentHold: number;
  workHold: number;
};

export type MobileDockingLayout = {
  profileBottom: number | null;
  instrumentBottom: number | null;
  workDirectoryBottom: number | null;
  viewportHeight: number;
  caseFrame: DOMRect | null;
  journeyFromState: number;
  journeyFromFrame: DOMRect | null;
  journeyFromOffset: number;
  journeyToState: number;
  journeyToFrame: DOMRect | null;
  journeyToOffset: number;
  hasSettledWorkStage: boolean;
};

function measurableBottom(element: HTMLElement | null): number | null {
  if (element === null) return null;
  const rect = element.getBoundingClientRect();
  return rect.height > 8 ? rect.bottom : null;
}

export function measureMobileDocking(
  frame: ThreadFrame,
  resolvedFrame: ResolvedThreadFrame,
  state: MobileDockingState,
  result: MobileDockingLayout,
): void {
  const caseView = frame.caseView;
  const caseOpen = caseView.kind === "case";
  const caseProjectIndex = caseView.kind === "case" ? caseView.projectIndex : -1;
  const caseProgress = caseView.kind === "case" ? caseView.progress : 0;
  const caseBodyScroll = caseView.kind === "case" ? caseView.bodyScroll : 0;
  const viewportHeight = Math.max(1, window.innerHeight);
  const scrollY = window.scrollY;
  // A live handoff animates geometry between two projects, so it always
  // measures per frame instead of participating in the revision cache.
  const handoffActive = caseView.kind === "case" && caseView.handoff !== null;
  const revision = state.revision;
  if (
    !handoffActive
    && revision !== null
    && revision.mobile === frame.mobile
    && revision.caseOpen === caseOpen
    && revision.caseProjectIndex === caseProjectIndex
    && revision.caseProgress === caseProgress
    && revision.caseBodyScroll === caseBodyScroll
    && revision.journeyFrom === resolvedFrame.journeyFrom
    && revision.journeyTo === resolvedFrame.journeyTo
    && revision.viewportHeight === viewportHeight
    && revision.scrollY === scrollY
    && revision.aboutHold === frame.beatHolds.about
    && revision.instrumentHold === frame.beatHolds.instrument
    && revision.workHold === frame.beatHolds.work
  ) {
    return;
  }
  state.revision = handoffActive ? null : {
    mobile: frame.mobile,
    caseOpen,
    caseProjectIndex,
    caseProgress,
    caseBodyScroll,
    journeyFrom: resolvedFrame.journeyFrom,
    journeyTo: resolvedFrame.journeyTo,
    viewportHeight,
    scrollY,
    aboutHold: frame.beatHolds.about,
    instrumentHold: frame.beatHolds.instrument,
    workHold: frame.beatHolds.work,
  };
  result.viewportHeight = viewportHeight;
  result.profileBottom = null;
  result.instrumentBottom = null;
  result.workDirectoryBottom = null;
  result.caseFrame = null;
  result.journeyFromState = resolvedFrame.journeyFrom;
  result.journeyFromFrame = null;
  result.journeyFromOffset = 0;
  result.journeyToState = resolvedFrame.journeyTo;
  result.journeyToFrame = null;
  result.journeyToOffset = 0;
  result.hasSettledWorkStage = false;
  if (frame.caseView.kind === "case") {
    state.caseFrame ??= document.querySelector<HTMLElement>(".case-view__fig-frame");
    const rect = state.caseFrame?.getBoundingClientRect();
    if (rect !== undefined && rect.width >= 8 && rect.height >= 8) result.caseFrame = rect;
  }
  if (!frame.mobile) return;
  state.hasSettledWorkStage ??= measureWorkStage() !== null;
  result.hasSettledWorkStage = state.hasSettledWorkStage;
  // The journey keeps being measured while a case is open (2026-07-27,
  // reversing an early return here): the case-open flight departs from the
  // band pose the beat was resting in, and it spends its first CASE_SETTLE
  // holding that pose. Dropping these rects at the first case frame left
  // ThreadPoseResolver.journeyMobilePose with no band to fit, so the machine
  // fell back to its raw catalog pose and teleported on the opening frame.
  // Case-open only hides the journey with visibility, so every rect below is
  // still real geometry; the copy clearances stay live for the same reason
  // and go inert on their own once the travel weights reach the case state.
  state.journeyStages ??= Array.from(document.querySelectorAll<HTMLElement>(".project__stage"));
  const fromProjectIndex = VISUAL_LAYOUT.projectIndex(resolvedFrame.journeyFrom);
  if (fromProjectIndex !== null) {
    const stage = state.journeyStages[fromProjectIndex];
    if (stage !== undefined) {
      result.journeyFromFrame = stage.getBoundingClientRect();
      result.journeyFromOffset = stage.offsetTop;
    }
  }
  const toProjectIndex = VISUAL_LAYOUT.projectIndex(resolvedFrame.journeyTo);
  if (toProjectIndex !== null) {
    const stage = state.journeyStages[toProjectIndex];
    if (stage !== undefined) {
      if (toProjectIndex === fromProjectIndex) {
        result.journeyToFrame = result.journeyFromFrame;
        result.journeyToOffset = result.journeyFromOffset;
      } else {
        result.journeyToFrame = stage.getBoundingClientRect();
        result.journeyToOffset = stage.offsetTop;
      }
    }
  }
  if (frame.beatHolds.about > 0.001) {
    state.profileCopy ??= document.querySelector<HTMLElement>(".chapter-copy--profile");
    result.profileBottom = measurableBottom(state.profileCopy);
  }
  if (frame.beatHolds.instrument > 0.001) {
    state.instrumentCopy ??= document.querySelector<HTMLElement>(".chapter-copy--instrument");
    result.instrumentBottom = measurableBottom(state.instrumentCopy);
  }
  if (frame.beatHolds.work > 0.001) {
    state.workDirectory ??= document.querySelector<HTMLElement>("#work-directory");
    result.workDirectoryBottom = measurableBottom(state.workDirectory);
  }
}

export function invalidateMobileDocking(state: MobileDockingState): void {
  state.profileCopy = null;
  state.instrumentCopy = null;
  state.workDirectory = null;
  state.caseFrame = null;
  state.journeyStages = null;
  state.hasSettledWorkStage = null;
  state.revision = null;
}
