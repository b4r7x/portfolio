import { bindGlyphRoll, createDecode, type GlyphRollHandle } from "../../../shared/text-motion";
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
  const { root, contactCopy, contactTitle, footer, reducedMotion, chromeBaseline } = targets;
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
  const actionLabelSpans = Array.from(document.querySelectorAll<HTMLElement>(
    ".site-footer__actions a > span:first-child",
  ));
  let glyphTitle: ReturnType<typeof createContactGlyphTitle> | null = null;
  let copyInk: MutationObserver | null = null;
  let statusDecode: ReturnType<typeof createStatusDecode> | null = null;
  let identityDecode: ReturnType<typeof createDecode> | null = null;
  // The action rows' mono labels typeset by decode on the reveal edge
  // (2026-08-18 ink-only reveals: chrome mono text resolves by decode,
  // never as a bare fade). Each label's window stretches past its row's CSS
  // fade delay (the 0.20/0.26/0.32s ladder in app/footer.css) so the scramble
  // is still resolving as the row's opacity arrives instead of settling
  // invisibly before it. The anchor's aria-label is pinned to the resting text
  // so the scramble never flaps the accessible name. Decode is text-only: the
  // mono glyph set never moves the row boxes the ending band is measured
  // against.
  //
  // The same spans carry the hover glyph roll, and both write textContent from
  // their own rAF clocks — one owner at a time (2026-08-18): the roll is bound
  // only once the reveal decode has settled and unbound before the next reveal
  // re-runs it, so the two draws can never interleave on one label. While the
  // footer is hidden the label has no roll to bind, and inert keeps hover away.
  let actionLabels: readonly {
    readonly element: HTMLElement;
    readonly text: string;
    readonly control: HTMLAnchorElement | null;
    readonly installedLabel: boolean;
    readonly decode: ReturnType<typeof createDecode>;
    roll: GlyphRollHandle | null;
  }[] = [];
  let disposed = false;
  let endingSigned = false;
  let endingVisible = false;
  // The title decodes when it becomes visible, not when its chapter enters
  // (2026-08-18). The scene owns the copy's ink — its inline opacity on the
  // copy (desktop block, mobile gate) and on the h2 (mobile row cascade) — and
  // holds it at 0 for the whole chapter entrance, so an entrance keyed on the
  // section rect alone played to an invisible copy. The style-attribute
  // observer sees every ink write without polling; the copy rect keeps the
  // decode off a copy that is inked by the stylesheet but still below the
  // fold (WebGL fallback, reduced motion, where the scene writes no ink).
  let titleInView = false;
  const inlineInk = (target: HTMLElement): number => {
    const value = target.style.getPropertyValue("opacity");
    return value === "" ? 1 : Number.parseFloat(value) || 0;
  };
  const syncTitle = (): void => {
    const inked = inlineInk(contactCopy) * inlineInk(contactTitle) > 0.02;
    glyphTitle?.setEntered(titleInView && inked, reducedMotion.matches);
  };
  const revealActionLabels = (): void => {
    for (const label of actionLabels) {
      label.roll?.dispose();
      label.roll = null;
      label.decode.decodeTo(label.text, () => {
        label.roll = bindGlyphRoll(label.element, reducedMotion);
      });
    }
  };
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
    const contactCopyBounds = contactCopy.getBoundingClientRect();
    const contactCopyHasExited = contactCopyBounds.bottom <= 0;
    const contactCopyHasReentered = contactCopyBounds.bottom > window.innerHeight * 0.08;
    if (!endingVisible && contactCopyHasExited) {
      endingVisible = true;
      root.dataset.endingVisible = "true";
      revealActionLabels();
    } else if (endingVisible && contactCopyHasReentered) {
      endingVisible = false;
      delete root.dataset.endingVisible;
      for (const label of actionLabels) label.decode.stop();
    }
    titleInView = contactCopyBounds.top < window.innerHeight;
    syncTitle();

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
    for (const label of actionLabels) {
      label.decode.stop();
      label.roll?.dispose();
      label.roll = null;
      if (label.installedLabel && label.control?.getAttribute("aria-label") === label.text) {
        label.control.removeAttribute("aria-label");
      }
    }
    if (identityDecode !== null) identityDecode.stop();
    if (statusDecode !== null) statusDecode.dispose();
    if (copyInk !== null) copyInk.disconnect();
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
    copyInk = new MutationObserver(syncTitle);
    copyInk.observe(contactCopy, { attributes: true, attributeFilter: ["style"] });
    copyInk.observe(contactTitle, { attributes: true, attributeFilter: ["style"] });
    statusDecode = createStatusDecode(footerStatus, reducedMotion);
    identitySpan.setAttribute("aria-label", identityText);
    identityDecode = createDecode(identitySpan, reducedMotion);
    actionLabels = actionLabelSpans.map((element, row) => {
      const text = element.textContent ?? "";
      const control = element.closest("a");
      let installedLabel = false;
      if (control !== null && !control.hasAttribute("aria-label")) {
        control.setAttribute("aria-label", text);
        installedLabel = true;
      }
      return {
        element,
        text,
        control,
        installedLabel,
        decode: createDecode(element, reducedMotion, { windowMs: 550 + row * 60 }),
        roll: null,
      };
    });
    window.addEventListener("b4r7x:ending-progress", onEndingProgress);

    return {
      updateFromScroll,
      onContextLost: () => glyphTitle?.setEntered(true, true),
      resizeGlyphTitle: () => glyphTitle?.resize(),
      dispose,
    };
  } catch (error: unknown) {
    dispose();
    throw error;
  }
}
