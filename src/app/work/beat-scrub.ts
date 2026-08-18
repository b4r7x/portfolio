import {
  measureWorkStage,
  workBeatStart,
} from "../../shared/work-stage";

// remeasure() is the WebGL-fallback refresh path (app/work/controller.ts):
// the pinned grid drops without a resize, so re-reading the now-null geometry
// releases the inline pointer-events pinned on the non-active project bodies.
export type BeatScrubHandle = { remeasure(): void; dispose(): void };

type Beat = {
  readonly root: HTMLElement;
  start: number;
  span: number;
  value: number;
};

export function createBeatScrub(
  roots: readonly HTMLElement[],
  reducedMotion: MediaQueryList,
  // The work controller forwards the intro's beat to the directory's mono
  // decode (2026-08-18 ink-only reveals) — one scrub, one clock, no second
  // scroll listener re-deriving this geometry.
  onBeat?: (root: HTMLElement, value: number) => void,
): BeatScrubHandle {
  let beats: Beat[] = [];
  let frame = 0;
  let running = false;
  let disposed = false;
  let workGeometry: ReturnType<typeof measureWorkStage> = null;
  let bodies: (HTMLElement | null)[] = [];
  let pointerOwner = -1;

  const syncPointerOwnership = (): void => {
    // Pinned-stage CSS defaults every body to pointer-events: none. Only the
    // active beat may accept hits — otherwise the sticky work-intro directory
    // (same grid cell, same z-index) intercepts project case-trigger clicks.
    // Bodies are resolved once per measurement; ownership is rewritten on
    // initial setup, a geometry invalidation, a beat boundary, or when the
    // active body's inline grant was stripped externally (a case close
    // restores captured inline styles, wiping the grant on the same node).
    if (workGeometry === null) {
      if (pointerOwner === -1) return;
      for (const body of bodies) body?.style.removeProperty("pointer-events");
      pointerOwner = -1;
      return;
    }
    const activeBeat = Math.min(
      roots.length - 1,
      Math.max(0, Math.floor((window.scrollY - workGeometry.pinStart) / workGeometry.slice)),
    );
    if (activeBeat === pointerOwner
      && bodies[activeBeat]?.style.pointerEvents === "auto") return;
    pointerOwner = activeBeat;
    bodies.forEach((body, index) => {
      if (body !== null) body.style.pointerEvents = index === activeBeat ? "auto" : "none";
    });
  };

  const measure = (): void => {
    const geometry = measureWorkStage();
    workGeometry = geometry;
    bodies = roots.map((root) =>
      root.querySelector<HTMLElement>(".work-intro__copy, .project__body"),
    );
    beats = roots.flatMap((root) => {
      const beat = geometry === null ? -1 : geometry.articles.indexOf(root);
      if (beat !== -1 && geometry !== null) {
        return [{ root, start: workBeatStart(geometry, beat), span: geometry.slice, value: -1 }];
      }
      const body = root.querySelector<HTMLElement>(".work-intro__copy");
      if (body === null) return [];
      const offset = Number.parseFloat(getComputedStyle(body).top) || 0;
      const travel = root.offsetHeight - body.offsetHeight;
      if (travel <= 1) return [];
      return [{
        root,
        start: window.scrollY + root.getBoundingClientRect().top - offset,
        span: travel,
        value: -1,
      }];
    });
  };
  const apply = (): void => {
    frame = 0;
    syncPointerOwnership();
    for (const beat of beats) {
      const value = Math.min(1, Math.max(0, (window.scrollY - beat.start) / beat.span));
      if (Math.abs(value - beat.value) < 0.002) continue;
      beat.value = value;
      // --beat is the work-intro's entrance clock: src/app/journey/work.css
      // derives --field-enter from it so the directory rows and the heading
      // characters resolve as a pure function of scroll, with no second writer
      // against the scene-owned copy opacity. Removing it is a visual change.
      beat.root.style.setProperty("--beat", value.toFixed(3));
      onBeat?.(beat.root, value);
    }
  };
  const schedule = (): void => {
    if (frame === 0) frame = requestAnimationFrame(apply);
  };
  // Pointer ownership must flip on the same turn as scroll — waiting a raf
  // left a one-frame window where the sticky work-intro directory still
  // owned hits and intercepted project case-trigger clicks.
  const onScroll = (): void => {
    syncPointerOwnership();
    schedule();
  };
  const remeasure = (): void => {
    measure();
    syncPointerOwnership();
    schedule();
  };
  const start = (): void => {
    if (running || disposed) return;
    running = true;
    measure();
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", remeasure);
  };
  const stop = (): void => {
    if (!running) return;
    running = false;
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", remeasure);
    cancelAnimationFrame(frame);
    frame = 0;
    workGeometry = null;
    pointerOwner = -1;
    for (const root of roots) {
      root.style.removeProperty("--beat");
      root.querySelector<HTMLElement>(".work-intro__copy, .project__body")
        ?.style.removeProperty("pointer-events");
    }
  };
  const onReducedMotionChange = (event: MediaQueryListEvent): void => {
    if (event.matches) stop();
    else start();
  };

  reducedMotion.addEventListener("change", onReducedMotionChange);
  if (!reducedMotion.matches) start();

  return {
    remeasure,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      reducedMotion.removeEventListener("change", onReducedMotionChange);
      stop();
    },
  };
}
