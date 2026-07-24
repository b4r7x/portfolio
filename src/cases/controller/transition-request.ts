import type { CasePresentationHandle } from "./presentation";
import { CASE_REVEAL_SELECTOR, type CaseViewElements } from "./view";
import type { CaseTransitionRequest } from "../transition";

type CaseTransitionRequestOptions = {
  readonly elements: CaseViewElements;
  readonly presentation: CasePresentationHandle;
  readonly reducedMotion: boolean;
  readonly anchorRect: DOMRectReadOnly | null;
  readonly immediate: boolean;
  readonly sourceTitle: HTMLElement | null;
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
  const foldRevealNodes = revealNodes.filter((node) => !heroPrintNodes.includes(node));
  const journeyCopyNodes = Array.from(
    document.querySelectorAll<HTMLElement>("main [data-journey-copy]"),
  );
  const sourceMeta = options.trigger
    ?.querySelector<HTMLElement>(".project__meta") ?? null;
  return {
    anchorRect: options.anchorRect,
    immediate: options.immediate || options.reducedMotion,
    sourceTitle: options.sourceTitle,
    sourceMeta,
    nodes: {
      title: elements.title,
      meta: elements.meta,
      heroPrintNodes,
      foldRevealNodes,
      journeyCopyNodes,
      chromeNodes: [elements.closeButton, elements.orient],
    },
    onPrint: (node) => options.presentation.printReadout(node),
    onDecodeMeta: () => options.presentation.decodeMeta(),
    onRollSourceMeta: (node) => options.presentation.rollSourceMeta(node),
  };
}
