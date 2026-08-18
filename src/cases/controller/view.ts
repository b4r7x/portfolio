import { completeCaseCleanup } from "./construction";

const CASE_REVEAL_SELECTOR = ".case-view__reveal:not([data-case-close])";
export const CASE_CONTROLLER_OWNER = Symbol.for("b4r7x.case-controller-owner");

// ONE decomposition of the reveal set for every arrival choreography (the
// open and the handoff settlement must print the same way): the hero blocks
// carry the print-readout roll, the meta belongs to the pass ticker/decode
// alone (a reveal tween re-hid it mid-pass once), and the fold takes the
// register cut.
export function splitCaseRevealNodes(
  elements: CaseViewElements,
): { heroPrintNodes: HTMLElement[]; foldRevealNodes: HTMLElement[] } {
  const heroPrintNodes = [elements.intro, elements.why, elements.facts]
    .filter((node) => !node.hidden);
  const revealNodes = Array.from(
    elements.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR),
  );
  return {
    heroPrintNodes,
    foldRevealNodes: revealNodes.filter(
      (node) => !heroPrintNodes.includes(node) && node !== elements.meta,
    ),
  };
}

export function requiredElement<T extends HTMLElement>(
  document: Document,
  id: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Missing element: #${id}`);
  return element;
}

export function requiredDescendant<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing element: ${selector}`);
  return element;
}

export type BackgroundInertState = {
  readonly main: boolean;
  readonly footer: boolean;
  readonly header: boolean;
  readonly skipLink: boolean;
};

export type CaseViewElements = {
  readonly view: HTMLElement;
  readonly drainCanvas: HTMLCanvasElement;
  readonly paperEdges: HTMLCanvasElement[];
  readonly ambientCanvas: HTMLCanvasElement;
  readonly hero: HTMLElement;
  readonly figFrame: HTMLElement;
  readonly content: HTMLElement;
  readonly closeButton: HTMLButtonElement;
  readonly title: HTMLHeadingElement;
  readonly meta: HTMLElement;
  readonly intro: HTMLElement;
  readonly why: HTMLElement;
  readonly facts: HTMLElement;
  readonly mediaStage: HTMLElement;
  readonly mediaTitle: HTMLElement;
  readonly mediaCaption: HTMLElement;
  readonly figCaption: HTMLElement;
  readonly orient: HTMLElement;
  readonly rail: HTMLElement;
  readonly railTrack: HTMLElement;
  readonly railTicks: HTMLElement;
  readonly railBar: HTMLElement;
  readonly registrySection: HTMLElement;
  readonly systemSection: HTMLElement;
  readonly systemTitle: HTMLHeadingElement;
  readonly decisionsTitle: HTMLHeadingElement;
  readonly decisions: HTMLElement;
  readonly limits: HTMLElement;
  readonly actions: HTMLElement;
  readonly pageMain: HTMLElement;
  readonly pageFooter: HTMLElement;
  readonly pageHeader: HTMLElement;
  readonly skipLink: HTMLElement;
  readonly handoffRoot: HTMLElement;
  readonly handoffStatus: HTMLElement;
  readonly endingDiff: HTMLElement | null;
};

export function applyBackgroundInert(
  elements: Pick<CaseViewElements, "pageMain" | "pageFooter" | "pageHeader" | "skipLink" | "endingDiff">,
  inert: boolean,
  state: BackgroundInertState | null,
): BackgroundInertState | null {
  if (inert) {
    const next = state ?? {
      main: elements.pageMain.inert,
      footer: elements.pageFooter.inert,
      header: elements.pageHeader.inert,
      skipLink: elements.skipLink.inert,
    };
    elements.pageMain.inert = true;
    elements.pageFooter.inert = true;
    elements.pageHeader.inert = true;
    elements.skipLink.inert = true;
    elements.pageFooter.style.visibility = "hidden";
    elements.endingDiff?.style.setProperty("visibility", "hidden");
    return next;
  }
  if (state === null) return null;
  completeCaseCleanup([
    () => { elements.pageMain.inert = state.main; },
    () => { elements.pageFooter.inert = state.footer; },
    () => { elements.pageHeader.inert = state.header; },
    () => { elements.skipLink.inert = state.skipLink; },
    () => { elements.pageFooter.style.removeProperty("visibility"); },
    () => { elements.endingDiff?.style.removeProperty("visibility"); },
  ]);
  return null;
}
