import type { CasePresentationHandle } from "./presentation";
import { CASE_REVEAL_SELECTOR, type CaseViewElements } from "./view";
import type { CaseContentHandle } from "../content/controller";
import type { CaseTransitionRequest } from "../transition";

type CaseTransitionRequestOptions = {
  readonly elements: CaseViewElements;
  readonly presentation: CasePresentationHandle;
  readonly content: CaseContentHandle;
  readonly reducedMotion: boolean;
  readonly immediate: boolean;
  readonly sourceTitle: HTMLElement | null;
  readonly sourceTitleRect: DOMRectReadOnly | null;
  readonly darkLanding: boolean;
  readonly trigger: HTMLAnchorElement | null;
};

export function createCaseTransitionRequest(
  options: CaseTransitionRequestOptions,
): CaseTransitionRequest {
  const { elements } = options;
  const heroPrintNodes = [elements.intro, elements.why, elements.facts]
    .filter((node) => !node.hidden);
  const revealNodes = Array.from(
    elements.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR),
  );
  // The meta is the press readout: its visibility belongs to the pass ticker
  // and decode calls alone. Inside the fold set the reveal tween re-hid it
  // mid-pass, dimming the PASS labels to illegibility.
  const foldRevealNodes = revealNodes.filter(
    (node) => !heroPrintNodes.includes(node) && node !== elements.meta,
  );
  const journeyCopyNodes = Array.from(
    document.querySelectorAll<HTMLElement>("main [data-journey-copy]"),
  );
  const sourceMeta = options.trigger
    ?.querySelector<HTMLElement>(".project__meta") ?? null;
  return {
    // Reduced motion is the only one-frame path now; a deep link gets the
    // designed compressed entry instead of the old instant landing.
    immediate: options.reducedMotion,
    entry: options.immediate && !options.reducedMotion,
    sourceTitle: options.sourceTitle,
    sourceTitleRect: options.sourceTitleRect,
    darkLanding: options.darkLanding,
    sourceMeta,
    nodes: {
      content: elements.content,
      title: elements.title,
      meta: elements.meta,
      orient: elements.orient,
      figFrame: elements.figFrame,
      heroPrintNodes,
      foldRevealNodes,
      journeyCopyNodes,
      chromeNodes: [elements.closeButton, elements.orient],
    },
    onPrint: (node) => options.presentation.printReadout(node),
    onDecodeMeta: () => options.presentation.decodeMeta(),
    onRollSourceMeta: (node) => options.presentation.rollSourceMeta(node),
    onHoldOrient: (index, label) => options.content.holdOrient(index, label),
    onReleaseOrient: () => options.content.releaseOrient(),
  };
}
