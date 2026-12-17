import Lenis, { type VirtualScrollData } from "lenis";

export interface PageScrollLock {
  release(): void;
}

let engine: Lenis | undefined;
const locks = new Set<symbol>();
let advancing = false;
let lastWheel = -Infinity;
let jumps = 0;
let resetSample = true;

// The frame loop takes one sample. The camera and the ink pass read the same
// position even when a navigation callback moves the page within this frame.
const sample = { y: 0, v: 0, dir: 1, env: 0, jumped: true };
export const scroll: Readonly<typeof sample> = sample;

function receiveInput({ event }: VirtualScrollData): void {
  if (!engine || engine.isStopped) return;
  if (!advancing) engine.time = 0;
  advancing = true;
  if (event.type === "wheel" && !event.ctrlKey) {
    // A queued wheel event can be much older than its delivery frame.
    lastWheel = Math.max(event.timeStamp, performance.now() - 1_000 / 60);
  }
}

function createEngine(): void {
  if (engine) return;
  engine = new Lenis({
    autoRaf: false,
    smoothWheel: true,
    syncTouch: false,
    anchors: false,
    lerp: 0.1,
  });
  engine.on("virtual-scroll", receiveInput);
  if (locks.size) engine.stop();
}

function stopEngine() {
  engine?.destroy();
  engine = undefined;
  lastWheel = -Infinity;
  advancing = false;
  resetSample = true;
}

export function startScrollEngine(motion: MediaQueryList, signal: AbortSignal): void {
  // Changing the preference must preserve any open reader or Index lock.
  motion.addEventListener("change", () => (motion.matches ? stopEngine() : createEngine()), { signal });
  if (!motion.matches) createEngine();
}

export function sampleScroll(now: number, dt: number, reduced: boolean): void {
  if (engine && advancing) {
    engine.raf(now);
    advancing = isEngineAnimating();
  }
  const y = window.scrollY;
  sample.jumped = resetSample || (reduced && y !== sample.y);
  sample.v = sample.jumped || reduced || dt <= 0 ? 0 : (y - sample.y) / dt;
  if (sample.v !== 0) sample.dir = Math.sign(sample.v);
  sample.y = y;
  resetSample = false;
  if (sample.jumped || reduced) sample.env = 0;
  const speed = Math.min(1, Math.abs(sample.v) / 5200) ** 1.35;
  const rate = speed > sample.env ? 0.22 : 0.07;
  sample.env += (speed - sample.env) * (1 - (1 - rate) ** (dt * 60));
  if (speed === 0 && sample.env < 0.0005) sample.env = 0;
}

export function acquireScrollLock(): PageScrollLock {
  const token = Symbol();
  locks.add(token);
  engine?.stop();
  return {
    release() {
      if (!locks.delete(token) || locks.size !== 0) return;
      // A project may have closed before the debounced resize fires. The
      // next scroll must start from the newly restored Work position.
      engine?.resize();
      engine?.start();
    },
  };
}

export function interruptEngineFlight(): void {
  if (!engine || engine.isStopped) return;
  engine.stop();
  engine.start();
  advancing = false;
}

export function isEngineAnimating(): boolean {
  return engine?.isScrolling === "smooth";
}

export function scrollJumpCount(): number {
  return jumps;
}

export function readWheelQuiet(now: number): number {
  return (now - lastWheel) / 1000;
}

export function positionPage(top: number, kind: "resize" | "travel"): void {
  // Suppress text tear on all programmatic writes. The record and gestures
  // still need the velocity of an Index transfer or a keyboard selection.
  jumps++;
  if (kind === "resize") resetSample = true;
  if (engine && !engine.isStopped) engine.scrollTo(top, { immediate: true });
  else window.scrollTo({ top, behavior: "instant" });
}

export function disposeScrollEngine(): void {
  stopEngine();
  locks.clear();
  sample.dir = 1;
}
