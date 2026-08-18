/// <reference types="gsap" />

export type CaseTransitionRequest = {
  readonly immediate: boolean;
  readonly entry: boolean;
  readonly sourceTitle: HTMLElement | null;
  // Measured by the controller with data-case-open OFF the root: the case-open
  // overflow:hidden unsticks every pinned landing body, so any read taken under
  // it is displaced by whole beats — and the page-bg read flips once the scene
  // runs the case dark, so the landing's paper/dark state is captured
  // alongside.
  readonly sourceTitleRect: DOMRectReadOnly | null;
  readonly darkLanding: boolean;
  readonly sourceMeta: HTMLElement | null;
  readonly nodes: CaseTransitionNodes;
  readonly onPrint: (node: HTMLElement) => void;
  readonly onDecodeMeta: () => void;
  readonly onRollSourceMeta: (node: HTMLElement) => void;
  // The orient readout stays the content controller's to write: the open
  // borrows it for the flight's pre-arm and gives it back at the landing,
  // rather than out-racing its observer frame by frame.
  readonly onHoldOrient: (index: string, label: string) => void;
  readonly onReleaseOrient: () => void;
  // Close only, fired inside the cut's fully-closed hold: the landing has to be
  // re-pinned and parked on its return anchor while the blades still cover it.
  // Null on the open — there is nothing to re-pin, the open APPLIES
  // data-case-open rather than releasing it.
  readonly onRestoreLanding: (() => void) | null;
};

export type CaseTransitionResult = "completed" | "cancelled";

export type CaseTransitionTargets = {
  readonly onProgress: (progress: number) => void;
};

export type CaseTransitionNodes = {
  readonly content: HTMLElement;
  readonly title: HTMLHeadingElement;
  readonly meta: HTMLElement;
  readonly orient: HTMLElement;
  // The rail's box, parked and faded as a whole on the no-flight open (its
  // blended layer prints a stray rule while empty — transition/open.ts).
  readonly rail: HTMLElement;
  // The rail's stop list is a child collection rebuilt per render; the open
  // staggers it in after the blades clear the rail column.
  readonly railTicks: HTMLElement;
  readonly figFrame: HTMLElement;
  readonly heroPrintNodes: readonly HTMLElement[];
  readonly foldRevealNodes: readonly HTMLElement[];
  readonly journeyCopyNodes: readonly HTMLElement[];
  readonly chromeNodes: readonly HTMLElement[];
};

export type CaseArrivalTransitionRequest = {
  // The blades cover the DEPARTED case; the arriving one may not exist on
  // screen before full cover, so the request carries the swap port fired
  // inside the fully-closed hold, the persistent shell nodes whose stale
  // transition state is stripped in the same covered beat, and the
  // body-scroll port that snaps the spent offset out behind the blades.
  // Nothing enters after the lift (user-directed 2026-08-08).
  readonly nodes: Readonly<{
    content: HTMLElement;
    title: HTMLHeadingElement;
    meta: HTMLElement;
    heroPrintNodes: readonly HTMLElement[];
    foldRevealNodes: readonly HTMLElement[];
    chromeNodes: readonly HTMLElement[];
  }>;
  // Fired inside the fully-closed hold: the entire swap to the arriving case —
  // DOM, machine, scroll, focus — may only exist behind the closed blades.
  readonly onSwap: () => void;
  readonly onBodyScroll: (value: number) => void;
  // The hero blocks print on arrival exactly as they do on the open — the one
  // reveal decomposition (controller/view.ts splitCaseRevealNodes) exists so
  // both cuts print the same way.
  readonly onPrint: (node: HTMLElement) => void;
};

export type CaseTransitionInspection = {
  readonly progress: number;
  readonly landingError: number;
  readonly timeline: gsap.core.Timeline | null;
};

export type CaseTransitionHandle = {
  open(request: CaseTransitionRequest): Promise<CaseTransitionResult>;
  close(request: CaseTransitionRequest): Promise<CaseTransitionResult>;
  settleHandoff(request: CaseArrivalTransitionRequest): Promise<CaseTransitionResult>;
  setReduced(value: boolean): void;
  inspect(): CaseTransitionInspection;
  cancel(): void;
  dispose(): void;
};
