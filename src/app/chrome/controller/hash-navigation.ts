import { isUnmodifiedPrimaryClick } from "../../../shared/case-route";
import { interruptEngineFlight, scrollToPosition } from "../../../shared/page-scroll";
import { fragmentLanding } from "./journey-state";

type DisposableHandle = { dispose(): void };

type HashNavigationTargets = {
  readonly root: HTMLElement;
  readonly main: HTMLElement;
  readonly skipLink: HTMLAnchorElement;
};

export type HashNavigationHandle = DisposableHandle & {
  remeasureLanding(): void;
};

export function startHashNavigation(
  targets: HashNavigationTargets,
): HashNavigationHandle {
  const { root, main, skipLink } = targets;
  let focusFrame: number | null = null;
  let focusToken = 0;
  let focusScrollBehavior: string | null = null;
  const cancelFocusFrame = (): void => {
    if (focusFrame !== null) cancelAnimationFrame(focusFrame);
    focusFrame = null;
    focusToken += 1;
  };
  const restoreFocusScrollBehavior = (): void => {
    if (focusScrollBehavior === null) return;
    if (focusScrollBehavior === "") root.style.removeProperty("scroll-behavior");
    else root.style.setProperty("scroll-behavior", focusScrollBehavior);
    focusScrollBehavior = null;
  };

  const onSkipLinkClick = (event: MouseEvent): void => {
    // A modified or non-primary activation is native new-tab/window territory;
    // leave the source tab's scroll and focus untouched.
    if (!isUnmodifiedPrimaryClick(event)) return;
    // Native hash navigation, but instant — a smooth flight is hostile to
    // keyboard users mid-jump. A running Lenis flight would overwrite the
    // jump on its next frame, so abandon it before the default action; the
    // inline override is the same trick as restoreLocation.
    interruptEngineFlight();
    if (focusFrame !== null) cancelAnimationFrame(focusFrame);
    restoreFocusScrollBehavior();
    const token = ++focusToken;
    focusScrollBehavior = root.style.getPropertyValue("scroll-behavior");
    root.style.setProperty("scroll-behavior", "auto");
    focusFrame = requestAnimationFrame(() => {
      if (token !== focusToken) return;
      focusFrame = null;
      const previous = focusScrollBehavior;
      focusScrollBehavior = null;
      if (previous === "") root.style.removeProperty("scroll-behavior");
      else if (previous !== null) root.style.setProperty("scroll-behavior", previous);
      main.focus({ preventScroll: true });
    });
  };
  skipLink.addEventListener("click", onSkipLinkClick);

  // Hash flights travel through the scroll engine (CSS smooth is suppressed
  // while Lenis animates); the skip-link keeps its native instant jump — a
  // long smooth flight is hostile to keyboard users.
  const onDocumentClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (anchor === null || anchor.classList.contains("skip-link")) return;
    const hash = anchor.getAttribute("href") ?? "";
    const destination = document.getElementById(hash.slice(1));
    if (destination === null) return;
    event.preventDefault();
    scrollToPosition(fragmentLanding(destination) ?? destination);
    history.pushState(null, "", hash);
  };
  document.addEventListener("click", onDocumentClick);

  const onPopState = (): void => {
    if (root.dataset.caseOpen === "true") return;
    const hash = window.location.hash;
    if (hash.length <= 1) return;
    const destination = document.getElementById(hash.slice(1));
    if (destination === null) return;
    // Same dial as the click path: fragmentLanding resolves every addressable
    // destination, and null (an unknown id, a section without a travelling
    // pin) falls back to the destination itself. Early return on null left
    // Back on the previous scroll (URL/viewport disagree).
    interruptEngineFlight();
    scrollToPosition(fragmentLanding(destination) ?? destination, { immediate: true });
  };
  window.addEventListener("popstate", onPopState);

  // External /#work and /#project-* landings (deep links, modifier clicks)
  // arrive via the browser's native fragment jump, which rests the pinned beat
  // mid-print at the section edge — and does so against whatever layout the
  // page happened to have, several viewport heights before the pinned work
  // stage exists. The landing phase therefore owns the scroll position from
  // boot until the reader's first real gesture: it re-dials on every scroll,
  // on the chrome's resize seam, and frame by frame until a dial takes.
  const hashLanding = window.location.hash.length > 1 ? new AbortController() : null;
  // The browser has already applied any restored scroll by the time the chrome
  // constructs, so a page resting off the top here is the page the reader left
  // and only the destination's own raw edge — the fragment jump, parked on it —
  // earns a correction. Opening at the top means nothing was restored: every
  // scroll from here is the browser's jump or the intro settling, and the
  // destination's LIVE geometry is the only landing that can be right. The raw
  // edge cannot carry that alone: a grid-stacked project article's edge is the
  // whole stage's top, nowhere near where the jump parked.
  const restoredScroll = window.scrollY !== 0;
  let landingFrame: number | null = null;
  // The intro holds the document unscrollable until it settles and the scroll
  // engine caches the document height behind its own 250ms debounce, so the
  // first honest landing after the journey lays out routinely clamps short —
  // with no further scroll event left to recover it. Re-apply the SAME
  // measurement until it takes: re-measuring per frame would be a forced layout
  // at 60Hz, and the measurement only moves when something resizes, which is
  // where the chrome re-dials.
  const holdLanding = (landing: number): void => {
    // A fresher measurement owns the chain; a pending retry still carries the
    // one it was scheduled with.
    if (landingFrame !== null) cancelAnimationFrame(landingFrame);
    landingFrame = null;
    scrollToPosition(landing, { immediate: true });
    if (Math.abs(window.scrollY - landing) <= 1) return;
    landingFrame = requestAnimationFrame(() => {
      landingFrame = null;
      if (hashLanding === null || hashLanding.signal.aborted) return;
      holdLanding(landing);
    });
  };
  const correctHashLanding = (): void => {
    const destination = document.getElementById(window.location.hash.slice(1));
    if (destination === null || root.dataset.caseOpen === "true") return;
    const landing = fragmentLanding(destination);
    if (landing === null) return;
    if (restoredScroll) {
      const style = getComputedStyle(destination);
      // A fixed destination (the ending) has no in-flow edge to be parked on,
      // so a restored scroll always wins there.
      if (style.position === "fixed") return;
      const edge = destination.getBoundingClientRect().top
        - (Number.parseFloat(style.scrollMarginTop) || 0);
      if (Math.abs(edge) > 24) return;
    }
    holdLanding(landing);
  };
  if (hashLanding !== null) {
    // A destination the jump never moves to emits no scroll event either, so
    // the landing is dialled on this frame as well as on that signal.
    correctHashLanding();
    window.addEventListener("scroll", correctHashLanding, {
      passive: true,
      signal: hashLanding.signal,
    });
    for (const gesture of ["wheel", "touchstart", "keydown", "pointerdown"] as const) {
      window.addEventListener(gesture, () => hashLanding.abort(), {
        once: true,
        capture: true,
        signal: hashLanding.signal,
      });
    }
  }

  return {
    // The layout the landing was measured against changes without a scroll:
    // data-experience-ready grows the work stage and the scene announces it as
    // a resize, which is where the chrome remeasures everything else too.
    remeasureLanding: () => {
      if (hashLanding === null || hashLanding.signal.aborted) return;
      correctHashLanding();
    },
    dispose: () => {
      hashLanding?.abort();
      if (landingFrame !== null) cancelAnimationFrame(landingFrame);
      landingFrame = null;
      cancelFocusFrame();
      restoreFocusScrollBehavior();
      document.removeEventListener("click", onDocumentClick);
      window.removeEventListener("popstate", onPopState);
      skipLink.removeEventListener("click", onSkipLinkClick);
    },
  };
}
