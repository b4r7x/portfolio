import { completeCleanup, type PrimaryFailure } from "./cleanup";

export type ScrollRailHooks = {
  readonly getScroll: () => number;
  readonly getLimit: () => number;
  readonly getHeight: () => number;
  readonly setScroll: (position: number) => void;
};

export type ScrollRailVariant = "root" | "case";

export type ScrollRailHandle = {
  update(): void;
  setTicks(ratios: readonly number[]): void;
  dispose(): void;
};

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function createScrollRail(
  host: HTMLElement,
  variant: ScrollRailVariant,
  hooks: ScrollRailHooks,
  axis: "x" | "y" = "y",
): ScrollRailHandle {
  const rail = document.createElement("div");
  rail.className = `scroll-rail scroll-rail--${variant}`;
  rail.setAttribute("aria-hidden", "true");
  const eof = document.createElement("span");
  eof.className = "scroll-rail__eof";
  const thumb = document.createElement("span");
  thumb.className = "scroll-rail__thumb";
  const label = document.createElement("span");
  label.className = "scroll-rail__label";
  rail.append(eof, thumb, label);
  let ticks: HTMLElement[] = [];
  let thumbHeight = 0;
  let lastScroll = 0;
  let lastLabel = "";
  let sign = "+";
  let hovered = false;
  let dragging = false;
  let disposed = false;

  const update = (): void => {
    if (disposed) return;
    const limit = Math.max(1, hooks.getLimit());
    const height = hooks.getHeight();
    const scroll = Math.min(limit, Math.max(0, hooks.getScroll()));
    const nextThumbHeight = Math.max(28, Math.round((height / (limit + height)) * height));
    if (nextThumbHeight !== thumbHeight) {
      thumbHeight = nextThumbHeight;
      thumb.style[axis === "y" ? "height" : "width"] = `${thumbHeight}px`;
    }
    const position = (scroll / limit) * (height - thumbHeight);
    const transform = axis === "y"
      ? `translate3d(0, ${position.toFixed(1)}px, 0)`
      : `translate3d(${position.toFixed(1)}px, 0, 0)`;
    thumb.style.transform = transform;
    if (scroll !== lastScroll) sign = scroll > lastScroll ? "+" : "-";
    lastScroll = scroll;
    if (!hovered && !dragging) return;
    label.style.transform = transform;
    const text = sign + String(Math.round((scroll / limit) * 100)).padStart(3, "0");
    if (text !== lastLabel) {
      lastLabel = text;
      label.textContent = text;
    }
  };
  const applyPointer = (client: number): void => {
    const bounds = rail.getBoundingClientRect();
    const along = axis === "y" ? bounds.height : bounds.width;
    const start = axis === "y" ? bounds.top : bounds.left;
    const travel = Math.max(1, along - thumbHeight);
    hooks.setScroll(clamp((client - start - thumbHeight / 2) / travel) * Math.max(1, hooks.getLimit()));
    update();
  };
  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging = true;
    rail.dataset.dragging = "true";
    rail.setPointerCapture(event.pointerId);
    applyPointer(axis === "y" ? event.clientY : event.clientX);
  };
  const onPointerMove = (event: PointerEvent): void => {
    if (dragging) applyPointer(axis === "y" ? event.clientY : event.clientX);
  };
  const release = (): void => {
    dragging = false;
    delete rail.dataset.dragging;
  };
  const onPointerEnter = (): void => {
    hovered = true;
    update();
  };
  const onPointerLeave = (): void => {
    hovered = false;
  };
  const setTicks = (ratios: readonly number[]): void => {
    for (const tick of ticks) tick.remove();
    ticks = [];
    for (const ratio of ratios) {
      if (ratio >= 0.999) continue;
      const tick = document.createElement("span");
      tick.className = "scroll-rail__tick";
      tick.style[axis === "y" ? "top" : "left"] = `${(ratio * 100).toFixed(3)}%`;
      rail.insertBefore(tick, eof);
      ticks.push(tick);
    }
  };
  const dispose = (primaryFailure?: PrimaryFailure): void => {
    if (disposed) {
      if (primaryFailure !== undefined) throw primaryFailure.error;
      return;
    }
    disposed = true;
    completeCleanup([
      () => rail.removeEventListener("pointerleave", onPointerLeave),
      () => rail.removeEventListener("pointerenter", onPointerEnter),
      () => rail.removeEventListener("pointercancel", release),
      () => rail.removeEventListener("pointerup", release),
      () => rail.removeEventListener("pointermove", onPointerMove),
      () => rail.removeEventListener("pointerdown", onPointerDown),
      () => rail.remove(),
    ], primaryFailure);
  };

  try {
    host.append(rail);
    rail.addEventListener("pointerdown", onPointerDown);
    rail.addEventListener("pointermove", onPointerMove);
    rail.addEventListener("pointerup", release);
    rail.addEventListener("pointercancel", release);
    rail.addEventListener("pointerenter", onPointerEnter);
    rail.addEventListener("pointerleave", onPointerLeave);
    update();

    return {
      update,
      setTicks,
      dispose: () => dispose(),
    };
  } catch (error: unknown) {
    dispose({ error });
    throw error;
  }
}
