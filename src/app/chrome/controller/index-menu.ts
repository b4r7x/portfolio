import { isUnmodifiedPrimaryClick } from "../../../shared/case-route";
import { bindGlyphRoll } from "../../../shared/text-motion";
import { startMenuField } from "../menu-field";
import { createIndexReveal } from "../index-reveal";
import { completeCleanup, type PrimaryFailure } from "../cleanup";

type DisposableHandle = { dispose(): void };

type IndexMenuTargets = {
  readonly root: HTMLElement;
  readonly index: HTMLDetailsElement;
  readonly indexToggle: HTMLElement;
  readonly indexOverlay: HTMLElement;
  readonly indexNav: HTMLElement;
  readonly indexNote: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  readonly indexLinks: readonly HTMLAnchorElement[];
  readonly indexBaseline: {
    readonly open: boolean;
    readonly closing: string | undefined;
    readonly rootOpen: string | undefined;
    readonly ariaExpanded: string | null;
  };
  readonly indexLinkBaselines: readonly (string | null)[];
  readonly indexNoteText: string | null;
};

export type IndexMenuHandle = DisposableHandle & {
  close(restoreFocus: boolean): void;
};

export function startIndexMenu(targets: IndexMenuTargets): IndexMenuHandle {
  const {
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
    indexNoteText,
  } = targets;

  let menuField: ReturnType<typeof startMenuField> | null = null;
  let indexReveal: ReturnType<typeof createIndexReveal> | null = null;
  let closeTimeout: number | null = null;
  let pendingRestoreFocus = false;
  const glyphRolls: ReturnType<typeof bindGlyphRoll>[] = [];
  let disposed = false;

  const finishClose = (restoreFocus: boolean): void => {
    delete index.dataset.closing;
    delete root.dataset.indexClosing;
    index.open = false;
    if (restoreFocus) indexToggle.focus({ preventScroll: true });
  };

  // Closing collapses the overlay back toward the toggle before the details
  // element actually shuts; reduced motion skips straight to the shut state.
  const closeIndex = (restoreFocus: boolean): void => {
    if (!index.open || index.dataset.closing === "true") return;
    if (reducedMotion.matches) {
      finishClose(restoreFocus);
      return;
    }
    index.dataset.closing = "true";
    // The root mirror is the field canvas's only closing signal: menu-field
    // observes root attributes, and the de-materialization must start on the
    // same frame the refurl track does.
    root.dataset.indexClosing = "true";
    pendingRestoreFocus = restoreFocus;
    closeTimeout = window.setTimeout(() => {
      closeTimeout = null;
      finishClose(pendingRestoreFocus);
    }, 340);
  };

  // Enabling reduced motion during the animated close settles it at once, so the
  // opaque overlay never lingers over the destination until the timer expires.
  const onReducedMotionChange = (): void => {
    if (!reducedMotion.matches || closeTimeout === null) return;
    window.clearTimeout(closeTimeout);
    closeTimeout = null;
    finishClose(pendingRestoreFocus);
  };

  // The summary's native toggle would shut the details instantly; while open,
  // route it through the animated close instead.
  const onIndexToggleClick = (event: MouseEvent): void => {
    if (!index.open) return;
    event.preventDefault();
    closeIndex(false);
  };

  const onIndexKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !index.open) return;
    event.preventDefault();
    closeIndex(true);
  };
  const restingNote = (): string => {
    const current = indexLinks.find((link) => link.hasAttribute("aria-current")) ?? indexLinks[0];
    return current?.dataset.indexNote ?? "";
  };

  const onIndexToggle = (): void => {
    if (index.open) {
      root.dataset.indexOpen = "true";
      indexNote.textContent = restingNote();
      indexReveal?.play();
    } else {
      delete root.dataset.indexOpen;
      indexReveal?.stop();
    }
    dispatchEvent(new Event("scroll"));
  };
  const indexLinkOwners: Array<{
    readonly link: HTMLAnchorElement;
    readonly close: (event: MouseEvent) => void;
    readonly preview: () => void;
  }> = [];
  const attachIndexLink = (link: HTMLAnchorElement): void => {
    // A modified activation opens the fragment in another context; the source
    // tab keeps its open Index. Ordinary activation closes it with the page.
    const close = (event: MouseEvent): void => {
      if (!isUnmodifiedPrimaryClick(event)) return;
      closeIndex(false);
    };
    const preview = (): void => {
      indexNote.textContent = link.dataset.indexNote ?? "";
    };
    indexLinkOwners.push({ link, close, preview });
    link.addEventListener("click", close);
    link.addEventListener("pointerenter", preview);
    link.addEventListener("focus", preview);
  };
  const onIndexNavLeave = (): void => {
    indexNote.textContent = restingNote();
  };

  // The overlay fills the viewport, so "outside" clicks land on it; any
  // non-link press dismisses the index like the old outside-pointerdown did.
  const onIndexOverlayClick = (event: MouseEvent): void => {
    if (event.target instanceof Element && event.target.closest("a") === null) closeIndex(false);
  };
  const onIndexFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    if (!index.open || !(next instanceof Node) || index.contains(next)) return;
    closeIndex(false);
  };

  const onDocumentPointerDown = (event: PointerEvent): void => {
    const target = event.target;
    if (!(target instanceof Node) || index.contains(target)) return;
    closeIndex(false);
  };
  const clearPendingClose = (): void => {
    if (closeTimeout !== null) window.clearTimeout(closeTimeout);
    closeTimeout = null;
  };
  const dispose = (primaryFailure?: PrimaryFailure): void => {
    if (disposed) {
      if (primaryFailure !== undefined) throw primaryFailure.error;
      return;
    }
    disposed = true;
    completeCleanup([
      () => reducedMotion.removeEventListener("change", onReducedMotionChange),
      () => document.removeEventListener("pointerdown", onDocumentPointerDown),
      () => index.removeEventListener("focusout", onIndexFocusOut),
      () => indexOverlay.removeEventListener("click", onIndexOverlayClick),
      () => indexNav.removeEventListener("pointerleave", onIndexNavLeave),
      ...indexLinkOwners.reverse().flatMap((owner) => [
        () => owner.link.removeEventListener("focus", owner.preview),
        () => owner.link.removeEventListener("pointerenter", owner.preview),
        () => owner.link.removeEventListener("click", owner.close),
      ]),
      () => index.removeEventListener("toggle", onIndexToggle),
      () => index.removeEventListener("keydown", onIndexKeyDown),
      () => indexToggle.removeEventListener("click", onIndexToggleClick),
      clearPendingClose,
      ...glyphRolls.reverse().map((roll) => () => roll.dispose()),
      () => {
        if (indexReveal !== null) indexReveal.dispose();
      },
      () => {
        if (menuField !== null) menuField.dispose();
      },
      () => { index.open = indexBaseline.open; },
      () => {
        if (indexBaseline.closing === undefined) delete index.dataset.closing;
        else index.dataset.closing = indexBaseline.closing;
      },
      () => { delete root.dataset.indexClosing; },
      () => {
        if (indexBaseline.rootOpen === undefined) delete root.dataset.indexOpen;
        else root.dataset.indexOpen = indexBaseline.rootOpen;
      },
      () => {
        if (indexBaseline.ariaExpanded === null) indexToggle.removeAttribute("aria-expanded");
        else indexToggle.setAttribute("aria-expanded", indexBaseline.ariaExpanded);
      },
      () => { indexNote.textContent = indexNoteText; },
      ...indexLinks.map((link, linkIndex) => () => {
        const baseline = indexLinkBaselines[linkIndex] ?? null;
        if (baseline === null) link.removeAttribute("aria-current");
        else link.setAttribute("aria-current", baseline);
      }),
    ], primaryFailure);
  };

  try {
    menuField = startMenuField(indexOverlay);
    indexReveal = createIndexReveal(index, reducedMotion);
    // The footer action labels roll too, but ending-footer owns that binding:
    // their reveal decode writes the same textContent, and one owner sequences
    // the two draws (2026-08-18).
    for (const label of document.querySelectorAll<HTMLElement>(".site-index__nav a > span:last-child")) {
      glyphRolls.push(bindGlyphRoll(label, reducedMotion));
    }
    indexToggle.addEventListener("click", onIndexToggleClick);
    index.addEventListener("keydown", onIndexKeyDown);
    index.addEventListener("toggle", onIndexToggle);
    for (const link of indexLinks) attachIndexLink(link);
    indexNav.addEventListener("pointerleave", onIndexNavLeave);
    indexOverlay.addEventListener("click", onIndexOverlayClick);
    index.addEventListener("focusout", onIndexFocusOut);
    document.addEventListener("pointerdown", onDocumentPointerDown);
    reducedMotion.addEventListener("change", onReducedMotionChange);

    return {
      close: closeIndex,
      dispose: () => dispose(),
    };
  } catch (error: unknown) {
    dispose({ error });
    throw error;
  }
}
