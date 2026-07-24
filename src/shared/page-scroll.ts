import Lenis from "lenis";

// Single owner of the Lenis instance so scene/experience.ts,
// app/chrome/controller.ts and cases/controller.ts share it without circular
// imports. Lenis animates the
// REAL window scroll position (it intercepts wheel, then writes the native
// scrollTop each frame), so every consumer stays a pure function of scroll.

declare global {
  interface Window {
    /** E2E pin helper — abandons an in-flight Lenis lerp. */
    __interruptPageScroll?: () => void;
  }
}

let lenis: Lenis | null = null;
let frame = 0;
const locks = new Set<symbol>();
let media: MediaQueryList | null = null;

export type PageScrollLock = { release(): void };

const tick = (time: number): void => {
  if (lenis === null) {
    frame = 0;
    return;
  }
  lenis.raf(time);
  frame = lenis.isScrolling === false ? 0 : requestAnimationFrame(tick);
};

// Demand-driven raf: the loop runs only while Lenis is animating, preserving
// the page's on-demand rendering. "virtual-scroll" fires synchronously on
// wheel input even from a fully idle page, so the first tick never drops.
const wake = (): void => {
  if (frame === 0 && lenis !== null) frame = requestAnimationFrame(tick);
};

function create(): void {
  lenis = new Lenis({
    autoRaf: false,
    smoothWheel: true,
    syncTouch: false,
    anchors: false,
    lerp: 0.1,
  });
  lenis.on("virtual-scroll", wake);
  if (locks.size > 0) lenis.stop();
}

function destroy(): void {
  cancelAnimationFrame(frame);
  frame = 0;
  lenis?.destroy();
  lenis = null;
}

// Mid-session preference flips destroy/recreate the instance; Lenis removes
// its html classes on destroy, so no smoothing of any kind remains.
const handleMotionChange = (event: MediaQueryListEvent): void => {
  if (event.matches) destroy();
  else create();
};

export function startScrollEngine(): void {
  if (media !== null) return;
  media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", handleMotionChange);
  if (!media.matches) create();
  // E2E helpers pin scroll via native scrollTo; expose the same interrupt
  // hash-navigation uses so in-flight Lenis lerps cannot overwrite the pin.
  window.__interruptPageScroll = interruptEngineFlight;
}

// The intro lock and an open case pause the engine: overflow:hidden blocks
// user scrolling but not programmatic writes, and Lenis scrolls
// programmatically. A stopped Lenis also preventDefaults wheel over the page
// while [data-lenis-prevent] scrollers keep their native wheel.
export function acquireScrollLock(): PageScrollLock {
  const token = Symbol("page-scroll-lock");
  locks.add(token);
  lenis?.stop();
  return {
    release(): void {
      if (!locks.delete(token) || locks.size > 0) return;
      lenis?.scrollTo(window.scrollY, { immediate: true, force: true });
      lenis?.start();
    },
  };
}

// True only while the wheel lerp animates — deliberately narrower than the
// spec's `isScrolling !== false` (2026-07-16). Native scrolls need no
// keep-alive (each one emits a real scroll event that wakes render), and the
// synthetic dispatchEvent(new Event("scroll")) sites (app/chrome/controller.ts index
// toggle, bootstrap.ts pageshow) pin isScrolling at 'native' until the next
// real scroll, which would hold the render loop permanently hot.
export function isEngineAnimating(): boolean {
  return lenis !== null && lenis.isScrolling === "smooth";
}

// Abandons an in-flight smooth animation and syncs to the real position.
// Lenis ignores native scrolls while animating and would overwrite them on
// its next frame; a native jump (the skip-link) must win over a flight.
// stop()+start() is the public route to Lenis's internal reset; a paused
// engine has no flight to abandon and must stay paused.
export function interruptEngineFlight(): void {
  if (lenis === null || lenis.isStopped) return;
  lenis.stop();
  lenis.start();
}

export function scrollToPosition(
  target: number | HTMLElement,
  options?: { readonly immediate?: boolean },
): void {
  if (lenis !== null && !lenis.isStopped) {
    lenis.scrollTo(target, options);
    wake();
    return;
  }
  // Reduced motion, WebGL fallback edge, intro lock, open case: native and
  // instant (CSS smooth is disabled under reduce and while Lenis runs).
  const top = typeof target === "number"
    ? target
    : window.scrollY + target.getBoundingClientRect().top;
  window.scrollTo({ top, behavior: "auto" });
}

export function disposeScrollEngine(): void {
  media?.removeEventListener("change", handleMotionChange);
  media = null;
  destroy();
  locks.clear();
  if (window.__interruptPageScroll === interruptEngineFlight) {
    delete window.__interruptPageScroll;
  }
}
