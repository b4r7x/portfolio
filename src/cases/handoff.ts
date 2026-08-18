import { gsap } from "gsap";
import type { PortfolioProject } from "../shared/projects";

export type CaseHandoffProgress = null | {
  readonly toProjectIndex: number;
  readonly progress: number;
};
export type CaseHandoffProject = {
  readonly project: PortfolioProject;
  readonly projectIndex: number;
};
export type CaseHandoffInspection = {
  readonly state: "idle" | "armed" | "committed" | "sprung";
  readonly transitions: readonly string[];
};
export type CaseHandoffHandle = {
  setProject(from: CaseHandoffProject, to: CaseHandoffProject): void;
  setEnabled(value: boolean): void;
  setReduced(value: boolean): void;
  setSceneAvailable(value: boolean): void;
  commit(quietFocus: boolean): void;
  inspect(): CaseHandoffInspection;
  reset(): void;
  dispose(): void;
};
export type CaseHandoffOptions = {
  readonly view: HTMLElement;
  readonly root: HTMLElement;
  readonly content: HTMLElement;
  readonly status: HTMLElement;
  readonly meta: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  readonly finePointer: MediaQueryList;
  readonly onProgress: (progress: CaseHandoffProgress) => void;
  readonly onCommitIntent: (toProjectIndex: number, quietFocus: boolean) => void;
};

const THRESHOLD = 600;
const DEADZONE = 90;
const RELEASE_MS = 240;
const HISTORY_LIMIT = 32;
const ARM_BAND = 0.3;
const MORPH_START = 0.3;
const MORPH_END = 0.85;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(start: number, end: number, value: number): number {
  const position = clamp((value - start) / (end - start));
  return position * position * (3 - 2 * position);
}

export function createCaseHandoff(options: CaseHandoffOptions): CaseHandoffHandle {
  const fromLine = options.root.querySelector<HTMLElement>("[data-handoff-from]");
  const toLine = options.root.querySelector<HTMLElement>("[data-handoff-to]");
  if (fromLine === null || toLine === null) throw new Error("Missing handoff chrome.");
  const rootHandoffBaseline = {
    value: options.root.style.getPropertyValue("--case-handoff"),
    priority: options.root.style.getPropertyPriority("--case-handoff"),
  };
  const contentOpacityBaseline = {
    value: options.content.style.getPropertyValue("opacity"),
    priority: options.content.style.getPropertyPriority("opacity"),
  };
  const viewFadeBaseline = {
    value: options.view.style.getPropertyValue("--case-fade"),
    priority: options.view.style.getPropertyPriority("--case-fade"),
  };
  const baseline = {
    rootApply: options.root.classList.contains("is-apply"),
    status: options.status.textContent,
    meta: options.meta.textContent,
    from: fromLine.textContent,
    to: toLine.textContent,
  };
  let pair: Readonly<{ from: CaseHandoffProject; to: CaseHandoffProject }> | null = null;
  let state: CaseHandoffInspection["state"] = "idle";
  const transitions: string[] = [];
  const scalar = { value: 0 };
  let overscroll = 0;
  let tween: gsap.core.Tween | null = null;
  let releaseTimer = 0;
  let scrambleTimer = 0;
  let pointerY: number | null = null;
  let enabled = false;
  let reduced = options.reducedMotion.matches;
  let sceneAvailable = false;
  let applied = false;
  let commitFocus = true;
  let disposed = false;
  let asyncGeneration = 0;
  let commitMetaBaseline: string | null = null;

  const restoreProperty = (
    element: HTMLElement,
    property: string,
    value: Readonly<{ value: string; priority: string }>,
  ): void => {
    if (value.value === "") element.style.removeProperty(property);
    else element.style.setProperty(property, value.value, value.priority);
  };

  const setState = (next: typeof state): void => {
    if (state === next) return;
    transitions.push(`${state}→${next}`);
    if (transitions.length > HISTORY_LIMIT) {
      transitions.splice(0, transitions.length - HISTORY_LIMIT);
    }
    state = next;
  };
  const restStatus = (): string => {
    if (reduced) return "unstaged change · open next case to apply";
    if (!options.finePointer.matches) return "unstaged change · pull to apply";
    return "unstaged change · keep scrolling to apply";
  };
  const publish = (value: number): void => {
    scalar.value = value;
    options.root.style.setProperty("--case-handoff", value.toFixed(3));
    const fade = 1 - smoothstep(MORPH_START, 0.72, value);
    // The route rail is fixed chrome parked outside the article, so the
    // content's own opacity cannot reach it by inheritance. It reads this
    // scalar off the view instead (cases/style/shell/rail.css) and rides the
    // ramp's OWN number — a second curve would let the legend drift out of
    // step with the file it names.
    if (fade < 1) {
      options.content.style.opacity = fade.toFixed(3);
      options.view.style.setProperty("--case-fade", fade.toFixed(3));
    } else {
      options.content.style.removeProperty("opacity");
      options.view.style.removeProperty("--case-fade");
    }
    if (!applied && value >= 0.9) {
      applied = true;
      options.status.textContent = "patch applied cleanly";
    } else if (applied && value < 0.82) {
      applied = false;
      options.status.textContent = restStatus();
    }
    options.root.classList.toggle("is-apply", value >= 0.8 && value <= 0.9);
    options.onProgress(pair === null || !sceneAvailable
      ? null
      : { toProjectIndex: pair.to.projectIndex, progress: smoothstep(MORPH_START, MORPH_END, value) });
  };
  const stopAsync = (): void => {
    window.clearTimeout(releaseTimer);
    window.clearInterval(scrambleTimer);
    tween?.kill();
    tween = null;
  };
  const reset = (): void => {
    asyncGeneration += 1;
    stopAsync();
    scalar.value = 0;
    overscroll = 0;
    pointerY = null;
    applied = false;
    options.root.classList.toggle("is-apply", baseline.rootApply);
    restoreProperty(options.root, "--case-handoff", rootHandoffBaseline);
    restoreProperty(options.content, "opacity", contentOpacityBaseline);
    restoreProperty(options.view, "--case-fade", viewFadeBaseline);
    if (commitMetaBaseline !== null) options.meta.textContent = commitMetaBaseline;
    commitMetaBaseline = null;
    options.status.textContent = restStatus();
    options.onProgress(null);
    setState("idle");
  };
  const canCommit = (): boolean => enabled && !reduced && sceneAvailable && pair !== null && state !== "committed";
  const commit = (quietFocus: boolean): void => {
    if (!canCommit() || pair === null) return;
    const commitPair = pair;
    const generation = ++asyncGeneration;
    commitMetaBaseline = options.meta.textContent ?? "";
    window.clearTimeout(releaseTimer);
    setState("committed");
    commitFocus = quietFocus;
    const target = `case ${pair.to.project.slug}..${pair.to.project.year} / ${pair.to.project.status}`;
    const glyphs = "#</>*=+:-.";
    let reveal = 0;
    scrambleTimer = window.setInterval(() => {
      if (disposed || generation !== asyncGeneration || pair !== commitPair) return;
      reveal = Math.min(target.length, reveal + 1 + Math.floor(Math.random() * 2));
      options.meta.textContent = target.slice(0, reveal) + target.slice(reveal).replace(/[^\s]/g, () => glyphs.charAt(Math.floor(Math.random() * glyphs.length)));
      if (reveal >= target.length) window.clearInterval(scrambleTimer);
    }, 46);
    tween?.kill();
    tween = gsap.to(scalar, {
      value: 1,
      duration: 1.5,
      ease: "power2.inOut",
      onUpdate: () => {
        if (!disposed && generation === asyncGeneration && pair === commitPair) publish(scalar.value);
      },
      onComplete: () => {
        if (!disposed && generation === asyncGeneration && pair === commitPair) {
          options.onCommitIntent(commitPair.to.projectIndex, commitFocus);
        }
      },
    });
  };
  const spring = (): void => {
    window.clearTimeout(releaseTimer);
    setState("sprung");
    tween?.kill();
    tween = gsap.to(scalar, {
      value: 0,
      duration: 0.55,
      ease: "elastic.out(1, 0.55)",
      onUpdate: () => publish(scalar.value),
      onComplete: () => { overscroll = 0; setState("idle"); },
    });
  };
  const accumulate = (delta: number): void => {
    overscroll = Math.max(0, overscroll + delta / (1 + (overscroll / THRESHOLD) * 0.9));
    if (state === "idle" || state === "sprung") {
      if (overscroll <= DEADZONE) return;
      setState("armed");
    }
    if (overscroll >= THRESHOLD) { commit(true); return; }
    publish(clamp((overscroll - DEADZONE) / (THRESHOLD - DEADZONE)) * ARM_BAND);
    window.clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => { if (state === "armed" && pointerY === null) spring(); }, RELEASE_MS);
  };
  const eligible = (): boolean => canCommit() && !options.view.hidden;
  const atBottom = (): boolean => options.view.scrollTop + options.view.clientHeight >= options.view.scrollHeight - 1;
  const onWheel = (event: WheelEvent): void => {
    if (state === "committed") { event.preventDefault(); return; }
    if (!eligible() || !atBottom() || (event.deltaY <= 0 && state !== "armed")) return;
    event.preventDefault();
    accumulate(event.deltaY);
  };
  const onTouchStart = (event: TouchEvent): void => { pointerY = event.touches[0]?.clientY ?? null; };
  const onTouchMove = (event: TouchEvent): void => {
    if (pointerY === null) return;
    if (state === "committed") { event.preventDefault(); return; }
    if (!eligible()) return;
    const y = event.touches[0]?.clientY ?? pointerY;
    const delta = pointerY - y;
    pointerY = y;
    if (!atBottom() || (delta <= 0 && state !== "armed")) return;
    event.preventDefault();
    accumulate(delta * 1.9);
  };
  const onTouchEnd = (): void => { pointerY = null; if (state === "armed") spring(); };
  const onTap = (): void => { if (!options.finePointer.matches) commit(false); };
  options.view.addEventListener("wheel", onWheel, { passive: false });
  options.view.addEventListener("touchstart", onTouchStart, { passive: true });
  options.view.addEventListener("touchmove", onTouchMove, { passive: false });
  options.view.addEventListener("touchend", onTouchEnd, { passive: true });
  options.view.addEventListener("touchcancel", onTouchEnd, { passive: true });
  options.root.addEventListener("click", onTap);

  return {
    setProject(from, to): void {
      if (state === "committed") {
        asyncGeneration += 1;
        window.clearInterval(scrambleTimer);
        commitMetaBaseline = null;
      } else {
        reset();
      }
      pair = { from, to };
      fromLine.textContent = `--- a/${from.project.slug}`;
      toLine.textContent = `+++ b/${to.project.slug}`;
      if (state !== "committed") options.status.textContent = restStatus();
    },
    setEnabled(value): void { enabled = value; if (!value) reset(); },
    setReduced(value): void { reduced = value; if (value) reset(); else options.status.textContent = restStatus(); },
    setSceneAvailable(value): void {
      sceneAvailable = value;
      if (!value) reset();
    },
    commit,
    inspect(): CaseHandoffInspection { return { state, transitions: [...transitions] }; },
    reset,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      reset();
      options.root.removeEventListener("click", onTap);
      options.view.removeEventListener("touchcancel", onTouchEnd);
      options.view.removeEventListener("touchend", onTouchEnd);
      options.view.removeEventListener("touchmove", onTouchMove);
      options.view.removeEventListener("touchstart", onTouchStart);
      options.view.removeEventListener("wheel", onWheel);
      pair = null;
      options.root.classList.toggle("is-apply", baseline.rootApply);
      restoreProperty(options.root, "--case-handoff", rootHandoffBaseline);
      restoreProperty(options.content, "opacity", contentOpacityBaseline);
      restoreProperty(options.view, "--case-fade", viewFadeBaseline);
      options.status.textContent = baseline.status;
      options.meta.textContent = baseline.meta;
      fromLine.textContent = baseline.from;
      toLine.textContent = baseline.to;
    },
  };
}
