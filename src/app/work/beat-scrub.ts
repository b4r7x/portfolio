import {
  measureWorkStage,
  workBeatStart,
} from "../../shared/work-stage";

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
): BeatScrubHandle {
  let beats: Beat[] = [];
  let frame = 0;
  let running = false;
  let disposed = false;
  let workGeometry: ReturnType<typeof measureWorkStage> = null;

  const syncPointerOwnership = (): void => {
    if (workGeometry === null) {
      for (const root of roots) {
        root.querySelector<HTMLElement>(".work-intro__copy, .project__body")
          ?.style.removeProperty("pointer-events");
      }
      return;
    }
    const activeBeat = Math.min(
      roots.length - 1,
      Math.max(0, Math.floor((window.scrollY - workGeometry.pinStart) / workGeometry.slice)),
    );
    roots.forEach((root, index) => {
      const body = root.querySelector<HTMLElement>(".work-intro__copy, .project__body");
      if (body !== null) body.style.pointerEvents = index === activeBeat ? "auto" : "none";
    });
  };

  const measure = (): void => {
    const geometry = measureWorkStage();
    workGeometry = geometry;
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
      beat.root.style.setProperty("--beat", value.toFixed(3));
    }
  };
  const schedule = (): void => {
    if (frame === 0) frame = requestAnimationFrame(apply);
  };
  const remeasure = (): void => {
    measure();
    schedule();
  };
  const start = (): void => {
    if (running || disposed) return;
    running = true;
    measure();
    apply();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure);
  };
  const stop = (): void => {
    if (!running) return;
    running = false;
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", remeasure);
    cancelAnimationFrame(frame);
    frame = 0;
    workGeometry = null;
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
