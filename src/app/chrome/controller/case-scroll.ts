import { createScrollRail } from "../scroll-rail";
import { clampProgress } from "./progress";

type DisposableHandle = { dispose(): void };

function requiredElement<T extends Element>(
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing site chrome element: ${selector}`);
  return element;
}

type CaseScrollTargets = {
  readonly root: HTMLElement;
  readonly onCaseOpenChange: () => void;
};

export type CaseScrollHandle = DisposableHandle & {
  syncCaseTicks(): void;
  updateCaseRail(): void;
  syncStripRails(): void;
};

export function startCaseScroll(targets: CaseScrollTargets): CaseScrollHandle {
  const { root, onCaseOpenChange } = targets;
  const caseView = requiredElement("#case-view", HTMLElement);
  const caseContent = requiredElement(".case-view__content", HTMLElement);
  const strips = [
    requiredElement("#case-steps", HTMLElement),
    requiredElement("#case-registry-list", HTMLElement),
  ];
  let caseRail: ReturnType<typeof createScrollRail> | null = null;
  let caseListenerAttached = false;
  let caseResize: ResizeObserver | null = null;
  const stripOwners: Array<{
    readonly strip: HTMLElement;
    readonly sync: () => void;
    readonly observer: MutationObserver;
    readonly baseline: { readonly atStart: string | null; readonly atEnd: string | null };
  }> = [];
  let rootMutation: MutationObserver | null = null;
  let disposed = false;

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    if (rootMutation !== null) rootMutation.disconnect();
    for (const owner of stripOwners.reverse()) {
      owner.observer.disconnect();
      owner.strip.removeEventListener("scroll", owner.sync);
      if (owner.baseline.atStart === null) owner.strip.removeAttribute("data-at-start");
      else owner.strip.setAttribute("data-at-start", owner.baseline.atStart);
      if (owner.baseline.atEnd === null) owner.strip.removeAttribute("data-at-end");
      else owner.strip.setAttribute("data-at-end", owner.baseline.atEnd);
    }
    if (caseResize !== null) caseResize.disconnect();
    if (caseListenerAttached) caseView.removeEventListener("scroll", onCaseScroll);
    if (caseRail !== null) caseRail.dispose();
  };

  const onCaseScroll = (): void => caseRail?.update();
  // Ticks at the case's section offsets; offsetTop is transform-immune, so
  // the open transition's reveal translates never skew the measurement.
  const syncCaseTicks = (): void => {
    const limit = Math.max(1, caseView.scrollHeight - caseView.clientHeight);
    const sections = Array.from(
      caseView.querySelectorAll<HTMLElement>("[data-case-section]"),
    ).filter((section) => !section.hidden);
    caseRail?.setTicks(
      sections.map((section) => clampProgress((caseContent.offsetTop + section.offsetTop) / limit)),
    );
  };
  const syncStripRails = (): void => stripOwners.forEach(({ sync }) => sync());
  try {
    caseRail = createScrollRail(caseView, "case", {
      getScroll: () => caseView.scrollTop,
      getLimit: () => caseView.scrollHeight - caseView.clientHeight,
      getHeight: () => caseView.clientHeight,
      setScroll: (top) => {
        caseView.scrollTop = top;
      },
    });
    caseListenerAttached = true;
    caseView.addEventListener("scroll", onCaseScroll, { passive: true });
    caseResize = new ResizeObserver(() => {
      if (root.dataset.caseOpen !== "true") return;
      syncCaseTicks();
      caseRail?.update();
    });
    caseResize.observe(caseContent);

    for (const strip of strips) {
      const baseline = {
        atStart: strip.getAttribute("data-at-start"),
        atEnd: strip.getAttribute("data-at-end"),
      };
      const sync = (): void => {
        const limit = strip.scrollWidth - strip.clientWidth;
        strip.dataset.atStart = String(strip.scrollLeft <= 1);
        strip.dataset.atEnd = String(strip.scrollLeft >= limit - 1);
      };
      const observer = new MutationObserver(sync);
      stripOwners.push({ strip, sync, observer, baseline });
      strip.addEventListener("scroll", sync, { passive: true });
      observer.observe(strip, { childList: true });
      sync();
    }

    // data-case-open round-trips on every mid-case anchor rebase: the cases
    // controller lifts it to measure the unpinned landing and restores it
    // within one synchronous block, so a batch arriving here can carry a
    // delete and its restore whose net effect is identity. The attribute
    // reads "true" either way — only the value the batch started from tells
    // a real open apart from the rebase.
    rootMutation = new MutationObserver((records) => {
      if (root.dataset.caseOpen !== "true") return;
      if (records[0].oldValue === root.getAttribute("data-case-open")) return;
      onCaseOpenChange();
      syncCaseTicks();
      caseRail?.update();
      syncStripRails();
    });
    rootMutation.observe(root, {
      attributes: true,
      attributeFilter: ["data-case-open"],
      attributeOldValue: true,
    });

    return {
      syncCaseTicks,
      updateCaseRail: () => caseRail?.update(),
      syncStripRails,
      dispose,
    };
  } catch (error: unknown) {
    dispose();
    throw error;
  }
}
