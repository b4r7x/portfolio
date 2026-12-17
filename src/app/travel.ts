import { acquireScrollLock, interruptEngineFlight, positionPage } from "../shared/page-scroll";
import { total } from "../shared/projects";
import { end, place } from "./journey";
import { reach, type Passage } from "./work";
import { workAt } from "../shared/scene-stops";

// Scroll position is physical. The journey and camera describe positions in
// scene units, giving the projects extra room without stretching the rest.
export function pageScale(reduced: boolean) {
  const interval = reduced ? 1 : 1.48;
  const withinWork = (p: number) => Math.max(0, Math.min(total - 1, p));
  return {
    ground: (p: number) => p + (interval - 1) * withinWork(p - workAt),
    sight: (y: number) => y - (interval - 1) * withinWork((y - workAt) / interval),
  };
}

export function createTravel(main: HTMLElement, reduced: boolean, signal: AbortSignal) {
  const { ground, sight } = pageScale(reduced);
  let unit = Math.max(1, innerHeight);
  let depth = 0;
  let current = 0;
  let pulsed = -Infinity;
  let walk: { from: number; to: number; start: number; ms: number } | undefined;
  let flight: ((now: number) => Passage | undefined) | undefined;

  function pulse() {
    pulsed = performance.now();
  }

  function resize() {
    if (innerHeight <= 0) return;
    const changed = unit !== innerHeight;
    unit = innerHeight;
    main.style.height = Math.round(unit * (ground(end) + 1)) + "px";
    if (changed) {
      // The browser may already have clamped scrollY. Restore the last
      // painted depth before Lenis measures the resized page.
      const holding = acquireScrollLock();
      positionPage(Math.round(depth * unit), "resize");
      holding.release();
    }
  }

  function move(target: number, animate = false) {
    walk = undefined;
    flight = animate && !reduced ? reach(current, target, performance.now()) : undefined;
    interruptEngineFlight();
    positionPage(Math.round(ground(target) * unit), "travel");
    depth = scrollY / unit;
  }

  function travel(target: number) {
    const distance = Math.abs(position() - target);
    if (reduced || distance < 0.04) return move(target);
    if (distance > 2.32 && !(place(current) === "form" && place(target) === "form")) {
      pulse();
      return move(target, true);
    }
    interruptEngineFlight();
    flight = undefined;
    walk = {
      from: current,
      to: target,
      start: performance.now(),
      ms: Math.min(1260, 420 + 310 * distance),
    };
  }

  function interrupt(event: Event) {
    walk = undefined;
    if (event.type !== "pointerdown") flight = undefined;
  }
  for (const name of ["touchstart", "wheel", "pointerdown", "keydown"]) {
    window.addEventListener(name, interrupt, { passive: true, signal });
  }

  function position() {
    return sight(innerHeight > 0 ? scrollY / unit : depth);
  }

  function advance() {
    const now = performance.now();
    if (walk) {
      const u = Math.min(1, Math.max(0, (now - walk.start) / walk.ms));
      const p = walk.from + (walk.to - walk.from) * u * u * (3 - 2 * u);
      positionPage(Math.round(ground(p) * unit), "travel");
      if (u === 1) walk = undefined;
    }
    if (innerHeight === unit) depth = scrollY / unit;
    current = position();
    const leg = flight?.(now);
    if (!leg) flight = undefined;
    const age = Math.max(0, Math.min(1, (now - pulsed) / 400));
    const energy = 0.32 * (1 - age * age * (3 - 2 * age));
    return { position: current, leg, energy };
  }

  return { resize, position, advance, move, travel, pulse };
}

export type Travel = ReturnType<typeof createTravel>;
