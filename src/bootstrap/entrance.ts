import { arrived, revealPortfolio } from "../app/loader";
import { sampleScroll } from "../shared/page-scroll";

type Tick = (timeMs: number, dt: number) => void;

// This is the only persistent animation loop. The entry cover has its own
// short-lived clock because it can start before any of the modules load.
export function startClock(
  signal: AbortSignal,
  reduced: boolean,
  update: Tick,
  onError: (error: unknown) => void,
) {
  let pending = 0;
  let previous = 0;

  function tick(now: number) {
    pending = 0;
    const dt = previous ? Math.max(0, Math.min(0.05, (now - previous) / 1000)) : 1 / 60;
    previous = now;
    // Exceptions in a scheduled frame escape bootstrap's startup promise.
    try {
      sampleScroll(now, dt, reduced);
      update(now, dt);
    } catch (error) {
      onError(error);
      return;
    }
    resume();
  }

  function pause() {
    cancelAnimationFrame(pending);
    previous = pending = 0;
  }

  function resume() {
    if (!signal.aborted && !document.hidden && !pending) pending = requestAnimationFrame(tick);
  }

  signal.addEventListener("abort", pause, { once: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : resume()), { signal });
  window.addEventListener("pagehide", pause, { signal });
  window.addEventListener("pageshow", resume, { signal });
  resume();
}

// A single RAF can run before the browser presents the current frame.
// An interrupted startup must also release this wait in a hidden tab.
export function afterPaint(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(done); });
    function done() {
      signal.removeEventListener("abort", cancel);
      resolve();
    }
    function cancel() {
      cancelAnimationFrame(frame);
      done();
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export async function enter(
  fonts: Promise<unknown>,
  graphics: Promise<void>,
  signal: AbortSignal,
  onFonts: () => void,
  onReady: () => void,
) {
  await fonts;
  if (signal.aborted) return;
  onFonts();
  arrived(0.32);
  await graphics;
  if (signal.aborted) return;
  onReady();
  arrived(0.93);
  await afterPaint(signal);
  if (signal.aborted) return;
  await revealPortfolio(signal);
  if (!signal.aborted) document.documentElement.dataset.ready = "true";
}
