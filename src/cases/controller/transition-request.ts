import type { CasePresentationHandle } from "./presentation";
import { splitCaseRevealNodes, type CaseViewElements } from "./view";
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
  readonly onRestoreLanding: (() => void) | null;
};

export function createCaseTransitionRequest(
  options: CaseTransitionRequestOptions,
): CaseTransitionRequest {
  const { elements } = options;
  const { heroPrintNodes, foldRevealNodes } = splitCaseRevealNodes(elements);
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
      // The readout stays its own node so the open can exclude it from the
      // chrome fade during a title flight — it has to stay legible for the
      // "fig. 01 / locking" pre-arm — while the track and the stop list arrive
      // late with the rest of the chrome rather than materialising over the
      // still-visible landing mid-slam.
      chromeNodes: [
        elements.closeButton,
        elements.orient,
        elements.railTrack,
        elements.railTicks,
      ],
      rail: elements.rail,
      railTicks: elements.railTicks,
    },
    onPrint: (node) => options.presentation.printReadout(node),
    onDecodeMeta: () => options.presentation.decodeMeta(),
    onRollSourceMeta: (node) => options.presentation.rollSourceMeta(node),
    onHoldOrient: (index, label) => options.content.holdOrient(index, label),
    onReleaseOrient: () => options.content.releaseOrient(),
    onRestoreLanding: options.onRestoreLanding,
  };
}
