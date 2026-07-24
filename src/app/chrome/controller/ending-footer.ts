import { createDecode } from "../../../shared/text-motion";
import { createContactGlyphTitle } from "../contact-title";
import { createStatusDecode } from "../status-decode";
import { clampProgress } from "./progress";

type DisposableHandle = { dispose(): void };

function isEndingProgressEvent(
  event: Event,
): event is CustomEvent<Readonly<{ readonly progress: number }>> {
  if (!(event instanceof CustomEvent)) return false;
  const detail = event.detail;
  return typeof detail === "object"
    && detail !== null
    && "progress" in detail
    && typeof detail.progress === "number";
}

type InlinePropertyBaseline = {
  readonly value: string;
  readonly priority: string;
};

type EndingFooterTargets = {
  readonly root: HTMLElement;
  readonly contact: HTMLElement;
  readonly contactCopy: HTMLElement;
  readonly contactTitle: HTMLHeadingElement;
  readonly footer: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  readonly chromeBaseline: {
    readonly rootEndingApplied: string | null;
    readonly rootEndingVisible: string | null;
    readonly rootEndingProgress: InlinePropertyBaseline;
    readonly footerInert: string | null;
    readonly footerRevealed: string | null;
    readonly footerProgress: string | null;
    readonly footerProgressStyle: InlinePropertyBaseline;
  };
};

export type EndingFooterHandle = DisposableHandle & {
  updateFromScroll(): void;
  onContextLost(): void;
  resizeGlyphTitle(): void;
};

export function startEndingFooter(targets: EndingFooterTargets): EndingFooterHandle {
  const { root, contact, contactCopy, contactTitle, footer, reducedMotion, chromeBaseline } = targets;
  const footerStatus = document.querySelector<HTMLElement>("[data-footer-status]");
  if (footerStatus === null) throw new Error("Missing site chrome element: [data-footer-status]");
  const identityLine = document.querySelector<HTMLElement>(".site-footer__identity");
  if (identityLine === null) throw new Error("Missing site chrome element: .site-footer__identity");
  const identitySpan = identityLine.querySelector<HTMLElement>("span:last-child");
  if (identitySpan === null) {
    throw new Error("Missing site chrome element: .site-footer__identity > span:last-child");
  }
  const identityText = identitySpan.textContent ?? "";
  const identityBaseline = {
    label: identitySpan.getAttribute("aria-label"),
    text: identitySpan.textContent,
    signed: identityLine.getAttribute("data-signed"),
  };
  let glyphTitle: ReturnType<typeof createContactGlyphTitle> | null = null;
  let statusDecode: ReturnType<typeof createStatusDecode> | null = null;
  let identityDecode: ReturnType<typeof createDecode> | null = null;
  let disposed = false;
  let endingSigned = false;
  let endingVisible = false;
  // The trailer signs off on the apply edge: the identity line re-typesets to
  // the same bytes, then data-signed lets CSS blink the block cursor twice.
  // statusDecode's hysteresis owns both edges, so the sign-off never flaps.
  const syncStatus = (progress: number): void => {
    const applied = statusDecode?.update(progress) ?? false;
    if (applied !== endingSigned) {
      endingSigned = applied;
      if (applied) {
        identityDecode?.decodeTo(identityText, () => {
          identityLine.dataset.signed = "true";
        });
      } else {
        identityDecode?.stop();
        delete identityLine.dataset.signed;
      }
    }
    root.dataset.endingApplied = String(applied);
  };
  const onEndingProgress = (event: Event): void => {
    if (!isEndingProgressEvent(event)) return;
    syncStatus(event.detail.progress);
  };
  const updateFromScroll = (): void => {
    const contactBounds = contact.getBoundingClientRect();
    const contactProgress = clampProgress(
      (window.innerHeight - contactBounds.top) / Math.max(1, window.innerHeight * 0.95),
    );
    const contactCopyBounds = contactCopy.getBoundingClientRect();
    const contactCopyHasExited = contactCopyBounds.bottom <= 0;
    const contactCopyHasReentered = contactCopyBounds.bottom > window.innerHeight * 0.08;
    if (!endingVisible && contactCopyHasExited) {
      endingVisible = true;
      root.dataset.endingVisible = "true";
    } else if (endingVisible && contactCopyHasReentered) {
      endingVisible = false;
      delete root.dataset.endingVisible;
    }
    glyphTitle?.setProgress(contactProgress * 1.08, reducedMotion.matches);

    const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const reveal = Math.max(1, footer.offsetHeight);
    const footerProgress = clampProgress((window.scrollY - (maximum - reveal)) / reveal);
    footer.inert = root.dataset.caseOpen === "true" || !endingVisible;
    footer.dataset.revealed = String(footerProgress > 0.02);
    footer.dataset.progress = footerProgress.toFixed(2);
    footer.style.setProperty("--footer-progress", footerProgress.toFixed(3));
    root.style.setProperty("--ending-progress", footerProgress.toFixed(3));
    const statusProgress = root.dataset.experienceReady === "fallback"
      ? footerProgress
      : Number.parseFloat(root.dataset.endingProgress ?? "0") || 0;
    syncStatus(statusProgress);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener("b4r7x:ending-progress", onEndingProgress);
    if (identityDecode !== null) identityDecode.stop();
    if (statusDecode !== null) statusDecode.dispose();
    if (glyphTitle !== null) glyphTitle.dispose();
    if (chromeBaseline.rootEndingApplied === null) root.removeAttribute("data-ending-applied");
    else root.setAttribute("data-ending-applied", chromeBaseline.rootEndingApplied);
    if (chromeBaseline.rootEndingVisible === null) root.removeAttribute("data-ending-visible");
    else root.setAttribute("data-ending-visible", chromeBaseline.rootEndingVisible);
    if (chromeBaseline.rootEndingProgress.value === "") root.style.removeProperty("--ending-progress");
    else {
      root.style.setProperty(
        "--ending-progress",
        chromeBaseline.rootEndingProgress.value,
        chromeBaseline.rootEndingProgress.priority,
      );
    }
    if (chromeBaseline.footerInert === null) footer.removeAttribute("inert");
    else footer.setAttribute("inert", chromeBaseline.footerInert);
    if (chromeBaseline.footerRevealed === null) footer.removeAttribute("data-revealed");
    else footer.setAttribute("data-revealed", chromeBaseline.footerRevealed);
    if (chromeBaseline.footerProgress === null) footer.removeAttribute("data-progress");
    else footer.setAttribute("data-progress", chromeBaseline.footerProgress);
    if (chromeBaseline.footerProgressStyle.value === "") footer.style.removeProperty("--footer-progress");
    else {
      footer.style.setProperty(
        "--footer-progress",
        chromeBaseline.footerProgressStyle.value,
        chromeBaseline.footerProgressStyle.priority,
      );
    }
    if (identityBaseline.label === null) identitySpan.removeAttribute("aria-label");
    else identitySpan.setAttribute("aria-label", identityBaseline.label);
    if (identityBaseline.signed === null) identityLine.removeAttribute("data-signed");
    else identityLine.setAttribute("data-signed", identityBaseline.signed);
    identitySpan.textContent = identityBaseline.text;
  };

  try {
    glyphTitle = createContactGlyphTitle(contactTitle);
    glyphTitle.resize();
    statusDecode = createStatusDecode(footerStatus, reducedMotion);
    identitySpan.setAttribute("aria-label", identityText);
    identityDecode = createDecode(identitySpan, reducedMotion);
    window.addEventListener("b4r7x:ending-progress", onEndingProgress);

    return {
      updateFromScroll,
      onContextLost: () => glyphTitle?.setProgress(1, true),
      resizeGlyphTitle: () => glyphTitle?.resize(),
      dispose,
    };
  } catch (error: unknown) {
    dispose();
    throw error;
  }
}
