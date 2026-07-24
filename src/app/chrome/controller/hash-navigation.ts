import { isUnmodifiedPrimaryClick } from "../../../shared/case-route";
import { interruptEngineFlight, scrollToPosition } from "../../../shared/page-scroll";
import { beatLanding } from "./journey-state";

type DisposableHandle = { dispose(): void };

type HashNavigationTargets = {
  readonly root: HTMLElement;
  readonly main: HTMLElement;
  readonly skipLink: HTMLAnchorElement;
};

export type HashNavigationHandle = DisposableHandle;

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
    scrollToPosition(beatLanding(destination) ?? destination);
    history.pushState(null, "", hash);
  };
  document.addEventListener("click", onDocumentClick);

  const onPopState = (): void => {
    if (root.dataset.caseOpen === "true") return;
    const hash = window.location.hash;
    if (hash.length <= 1) return;
    const destination = document.getElementById(hash.slice(1));
    if (destination === null) return;
    // Same dial as the click path: work-stage beats use beatLanding; chapter
    // fragments (#about, #contact, …) fall back to the section itself. Early
    // return on null left Back on the previous scroll (URL/viewport disagree).
    interruptEngineFlight();
    scrollToPosition(beatLanding(destination) ?? destination, { immediate: true });
  };
  window.addEventListener("popstate", onPopState);

  // External /#work and /#project-* landings (deep links, modifier clicks)
  // arrive via the browser's native fragment jump, which rests the pinned
  // beat mid-print at the section edge. The browser performs (and re-anchors)
  // that jump at its own pace through the intro's layout changes; every jump
  // emits a scroll event that parks the viewport exactly at the raw edge, so
  // re-dial to the beat on that signal. Reload scroll restoration lands away
  // from the edge and stays untouched; the first real user gesture ends the
  // landing phase.
  const hashLanding = window.location.hash.length > 1 ? new AbortController() : null;
  if (hashLanding !== null) {
    const correctHashLanding = (): void => {
      const destination = document.getElementById(window.location.hash.slice(1));
      if (destination === null || root.dataset.caseOpen === "true") return;
      const landing = beatLanding(destination);
      if (landing === null) return;
      const edge = destination.getBoundingClientRect().top
        - (Number.parseFloat(getComputedStyle(destination).scrollMarginTop) || 0);
      if (Math.abs(edge) > 24) return;
      scrollToPosition(landing, { immediate: true });
    };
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
    dispose: () => {
      hashLanding?.abort();
      cancelFocusFrame();
      restoreFocusScrollBehavior();
      document.removeEventListener("click", onDocumentClick);
      window.removeEventListener("popstate", onPopState);
      skipLink.removeEventListener("click", onSkipLinkClick);
    },
  };
}
