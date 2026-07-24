/// <reference types="gsap" />

export type CaseTransitionRequest = {
  readonly anchorRect: DOMRectReadOnly | null;
  readonly immediate: boolean;
  readonly sourceTitle: HTMLElement | null;
  readonly sourceMeta: HTMLElement | null;
  readonly nodes: CaseTransitionNodes;
  readonly onPrint: (node: HTMLElement) => void;
  readonly onDecodeMeta: () => void;
  readonly onRollSourceMeta: (node: HTMLElement) => void;
};

export type CaseTransitionResult = "completed" | "cancelled";

export type CaseTransitionTargets = {
  readonly onProgress: (progress: number) => void;
};

export type CaseTransitionNodes = {
  readonly title: HTMLHeadingElement;
  readonly meta: HTMLElement;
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
