import { CASE_REVEAL_SELECTOR, type CaseViewElements } from "./view";
import type { CaseHandoffHandle } from "../handoff";
import type { CaseTransitionHandle } from "../transition";
import type { CaseMotionHandle } from "./motion";

type CaseHandoffSettlementOptions = {
  readonly elements: CaseViewElements;
  readonly handoff: CaseHandoffHandle;
  readonly transition: CaseTransitionHandle;
  readonly motion: CaseMotionHandle;
  readonly sourceTitleRect: DOMRectReadOnly | null;
  readonly isCurrent: () => boolean;
};

export async function settleCaseHandoff(
  options: CaseHandoffSettlementOptions,
): Promise<void> {
  const { elements, motion } = options;
  const revealNodes = Array.from(
    elements.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR),
  );
  motion.isHandoffSettling = true;
  const result = await options.transition.settleHandoff({
    sourceTitleRect: options.sourceTitleRect,
    initialBodyScroll: motion.bodyScroll,
    nodes: {
      content: elements.content,
      title: elements.title,
      revealNodes,
      chromeNodes: [elements.closeButton, elements.orient],
    },
    onBodyScroll: (value) => {
      motion.bodyScroll = value;
      motion.publish();
    },
  });
  motion.isHandoffSettling = false;
  if (result !== "completed" || !options.isCurrent()) return;
  options.handoff.reset();
  motion.publish();
}
