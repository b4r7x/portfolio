/// <reference types="gsap" />

export type CaseTransitionRequest = {
  readonly immediate: boolean;
  readonly entry: boolean;
  readonly sourceTitle: HTMLElement | null;
  // Measured by the controller BEFORE data-case-open lands: the case-open
  // overflow:hidden unsticks every pinned landing body, so any later
  // viewport-relative read of landing content is displaced by whole beats —
  // and the page-bg read flips once the scene runs the case dark, so the
  // landing's paper/dark state is captured alongside.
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
  readonly figFrame: HTMLElement;
  readonly heroPrintNodes: readonly HTMLElement[];
  readonly foldRevealNodes: readonly HTMLElement[];
  readonly journeyCopyNodes: readonly HTMLElement[];
  readonly chromeNodes: readonly HTMLElement[];
};

export type CaseArrivalTransitionRequest = {
  readonly sourceTitleRect: DOMRectReadOnly | null;
  readonly initialBodyScroll: number;
  readonly nodes: Readonly<{
    content: HTMLElement;
    title: HTMLHeadingElement;
    revealNodes: readonly HTMLElement[];
    chromeNodes: readonly HTMLElement[];
  }>;
  readonly onBodyScroll: (value: number) => void;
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
