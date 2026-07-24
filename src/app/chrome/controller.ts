import { startCaseScroll } from './controller/case-scroll';
import { startEndingFooter } from './controller/ending-footer';
import { startHashNavigation } from './controller/hash-navigation';
import { startIndexMenu } from './controller/index-menu';
import { startJourneyState, validateJourneyNodes } from './controller/journey-state';
import { completeCleanup, type PrimaryFailure } from './cleanup';
import { isMaterialPreviewMode, type MaterialPreviewMode } from '../../shared/material-preview';

export type DisposableHandle = { dispose(): void };

type InlinePropertyBaseline = {
  readonly value: string;
  readonly priority: string;
};

function requiredElement<T extends Element>(
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing site chrome element: ${selector}`);
  return element;
}

function inlinePropertyBaseline(element: HTMLElement, property: string): InlinePropertyBaseline {
  return {
    value: element.style.getPropertyValue(property),
    priority: element.style.getPropertyPriority(property),
  };
}

function restoreInlineProperty(
  element: HTMLElement,
  property: string,
  baseline: InlinePropertyBaseline,
): void {
  if (baseline.value === "") element.style.removeProperty(property);
  else element.style.setProperty(property, baseline.value, baseline.priority);
}

function restoreAttribute(element: Element, name: string, value: string | null): void {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

export function startSiteChrome(): DisposableHandle {
  const root = document.documentElement;
  const section = requiredElement("[data-chrome-section]", HTMLElement);
  const mode = requiredElement("[data-chrome-mode]", HTMLElement);
  const index = requiredElement("#site-index", HTMLDetailsElement);
  const indexToggle = requiredElement("#site-index > summary", HTMLElement);
  const indexOverlay = requiredElement("[data-index-overlay]", HTMLElement);
  const indexNav = requiredElement(".site-index__nav", HTMLElement);
  const indexNow = requiredElement("[data-index-now]", HTMLElement);
  const indexNote = requiredElement("[data-index-note-line]", HTMLElement);
  const contact = requiredElement("#contact", HTMLElement);
  const contactCopy = requiredElement(".chapter-copy--contact", HTMLElement);
  const contactTitle = requiredElement("#contact-title", HTMLHeadingElement);
  const footer = requiredElement(".site-footer", HTMLElement);
  const skipLink = requiredElement(".skip-link", HTMLAnchorElement);
  const main = requiredElement("#content", HTMLElement);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const chromeBaseline = {
    rootEndingApplied: root.getAttribute("data-ending-applied"),
    rootEndingVisible: root.getAttribute("data-ending-visible"),
    rootChromeName: root.getAttribute("data-chrome-name"),
    rootEndingProgress: inlinePropertyBaseline(root, "--ending-progress"),
    rootFooterReveal: inlinePropertyBaseline(root, "--footer-reveal"),
    footerInert: footer.getAttribute("inert"),
    footerRevealed: footer.getAttribute("data-revealed"),
    footerProgress: footer.getAttribute("data-progress"),
    footerProgressStyle: inlinePropertyBaseline(footer, "--footer-progress"),
    sectionText: section.textContent,
    modeText: mode.textContent,
    indexNowText: indexNow.textContent,
    indexNoteText: indexNote.textContent,
  };
  const indexBaseline = {
    open: index.open,
    closing: index.dataset.closing,
    rootOpen: root.dataset.indexOpen,
    ariaExpanded: indexToggle.getAttribute("aria-expanded"),
  };
  const indexLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-index-target]"));
  const indexLinkBaselines = indexLinks.map((link) => link.getAttribute("aria-current"));
  const journeyNodes = Array.from(document.querySelectorAll<HTMLElement>("[data-journey]"));
  validateJourneyNodes(journeyNodes);

  let caseScroll: ReturnType<typeof startCaseScroll> | null = null;
  let journeyState: ReturnType<typeof startJourneyState> | null = null;
  let indexMenu: ReturnType<typeof startIndexMenu> | null = null;
  let endingFooter: ReturnType<typeof startEndingFooter> | null = null;
  let hashNavigation: ReturnType<typeof startHashNavigation> | null = null;
  let disposed = false;
  let materialModeOverride: MaterialPreviewMode | null = null;
  let frameRequest: number | null = null;
  let footerResize: ResizeObserver | null = null;
  const canvas = document.querySelector("#experience-canvas");

  const update = (): void => {
    frameRequest = null;
    journeyState?.updateFromScroll(materialModeOverride);
    endingFooter?.updateFromScroll();
    journeyState?.updateRootRail();
  };

  const requestUpdate = (): void => {
    if (frameRequest !== null) return;
    frameRequest = requestAnimationFrame(update);
  };

  const onFooterResize = (): void => {
    const measured = Math.round(footer.getBoundingClientRect().height);
    root.style.setProperty("--footer-reveal", `${measured}px`);
    journeyState?.remeasureAnchors();
    requestUpdate();
  };

  const onResize = (): void => {
    journeyState?.remeasureAnchors();
    if (root.dataset.caseOpen === "true") {
      caseScroll?.syncCaseTicks();
      caseScroll?.updateCaseRail();
      caseScroll?.syncStripRails();
    }
    endingFooter?.resizeGlyphTitle();
    requestUpdate();
  };
  const onMaterialPreview = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return;
    const detail: unknown = event.detail;
    if (detail !== null && !isMaterialPreviewMode(detail)) return;
    materialModeOverride = detail;
    requestUpdate();
  };
  const onContextLost = (): void => endingFooter?.onContextLost();
  const dispose = (primaryFailure?: PrimaryFailure): void => {
    if (disposed) {
      if (primaryFailure !== undefined) throw primaryFailure.error;
      return;
    }
    disposed = true;
    completeCleanup([
      () => {
        if (canvas instanceof HTMLCanvasElement) {
          canvas.removeEventListener("webglcontextlost", onContextLost);
        }
      },
      () => window.removeEventListener("b4r7x:material-preview", onMaterialPreview),
      () => reducedMotion.removeEventListener("change", requestUpdate),
      () => window.removeEventListener("resize", onResize),
      () => window.removeEventListener("scroll", requestUpdate),
      () => {
        if (footerResize !== null) footerResize.disconnect();
      },
      () => {
        if (frameRequest !== null) cancelAnimationFrame(frameRequest);
        frameRequest = null;
      },
      () => {
        if (hashNavigation !== null) hashNavigation.dispose();
      },
      () => {
        if (endingFooter !== null) endingFooter.dispose();
      },
      () => {
        if (indexMenu !== null) indexMenu.dispose();
      },
      () => {
        if (journeyState !== null) journeyState.dispose();
      },
      () => {
        if (caseScroll !== null) caseScroll.dispose();
      },
      () => restoreAttribute(root, "data-chrome-name", chromeBaseline.rootChromeName),
      () => restoreInlineProperty(root, "--footer-reveal", chromeBaseline.rootFooterReveal),
      () => { section.textContent = chromeBaseline.sectionText; },
      () => { mode.textContent = chromeBaseline.modeText; },
      () => { indexNow.textContent = chromeBaseline.indexNowText; },
    ], primaryFailure);
  };

  try {
    caseScroll = startCaseScroll({
      root,
      onCaseOpenChange: () => indexMenu?.close(false),
    });
    journeyState = startJourneyState({
      root,
      section,
      mode,
      contact,
      indexLinks,
      indexNow,
      journeyNodes,
    });
    indexMenu = startIndexMenu({
      root,
      index,
      indexToggle,
      indexOverlay,
      indexNav,
      indexNote,
      reducedMotion,
      indexLinks,
      indexBaseline,
      indexLinkBaselines,
      indexNoteText: chromeBaseline.indexNoteText,
    });
    endingFooter = startEndingFooter({
      root,
      contact,
      contactCopy,
      contactTitle,
      footer,
      reducedMotion,
      chromeBaseline,
    });
    hashNavigation = startHashNavigation({
      root,
      main,
      skipLink,
    });
    footerResize = new ResizeObserver(onFooterResize);
    footerResize.observe(footer);
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", onResize);
    reducedMotion.addEventListener("change", requestUpdate);
    window.addEventListener("b4r7x:material-preview", onMaterialPreview);
    if (canvas instanceof HTMLCanvasElement) {
      canvas.addEventListener("webglcontextlost", onContextLost);
    }
    update();
    return { dispose: () => dispose() };
  } catch (error: unknown) {
    dispose({ error });
    throw error;
  }
}
