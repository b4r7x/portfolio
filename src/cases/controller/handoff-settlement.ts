import { splitCaseRevealNodes, type CaseViewElements } from "./view";
import type { CaseTransitionHandle } from "../transition";
import type { CaseMotionHandle } from "./motion";
import type { CasePresentationHandle } from "./presentation";

type CaseHandoffSettlementOptions = {
  readonly elements: CaseViewElements;
  readonly transition: CaseTransitionHandle;
  readonly motion: CaseMotionHandle;
  readonly presentation: CasePresentationHandle;
  readonly isCurrent: () => boolean;
  readonly onSwap: () => void;
};

export async function settleCaseHandoff(
  options: CaseHandoffSettlementOptions,
): Promise<void> {
  const { elements, motion } = options;
  const { heroPrintNodes, foldRevealNodes } = splitCaseRevealNodes(elements);
  motion.isHandoffSettling = true;
  const result = await options.transition.settleHandoff({
    nodes: {
      content: elements.content,
      title: elements.title,
      meta: elements.meta,
      heroPrintNodes,
      foldRevealNodes,
      chromeNodes: [elements.closeButton, elements.orient, elements.railTrack, elements.railTicks],
    },
    onSwap: options.onSwap,
    onBodyScroll: (value) => {
      motion.bodyScroll = value;
      motion.publish();
    },
    onPrint: (node) => options.presentation.printReadout(node),
  });
  motion.isHandoffSettling = false;
  if (result !== "completed" || !options.isCurrent()) return;
  // The handoff reset belongs to the covered swap (performHandoffSwap), not
  // here: reset() bumps the module's async generation, and the settle's hold
  // hands the state back to idle EARLY — a next-case commit started during
  // the release would be silently aborted by a completion-time reset, eating
  // every rapid chain of handoffs (2026-08-08).
  motion.publish();
}
