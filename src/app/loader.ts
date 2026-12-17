type Moon = readonly [x: number, y: number, radius: number] | null;
export type Cover = HTMLElement & { orbit?: Moon };
export type LoadingWindow = Window & { revealPortfolio?: () => Promise<void> };

// The cover starts before this module can load. Only the projected coordinates
// in CSS pixels cross the boundary between the two drawing surfaces.
export function alignMoon(moon: Moon): void {
  const cover = document.getElementById("cover") as Cover | null;
  if (cover) cover.orbit = moon;
}

export function arrived(value: number): void {
  window.dispatchEvent(new CustomEvent("frame-arrival", { detail: value }));
}

export function failLoading(): void {
  window.dispatchEvent(new Event("startup-failed"));
}

export async function revealPortfolio(signal: AbortSignal): Promise<void> {
  await (window as LoadingWindow).revealPortfolio?.();
  if (signal.aborted) return;

  // A slow module can still finish after the watchdog has released the guard
  // and shown the static portfolio. Activate the current route in either case.
  document.getElementById("fallback")!.hidden = true;
  const menu = document.getElementById("index")!;
  const dialog = document.getElementById("case-view")!;
  const content = document.getElementById("content")!;
  document.getElementById("bar")!.inert = false;
  document.getElementById("player")!.inert = false;
  menu.inert = false;
  content.inert = !menu.hidden || !dialog.hidden;
  content.removeAttribute("aria-hidden");
  dialog.inert = !menu.hidden;
  if (!menu.hidden) document.getElementById("menu")?.focus({ preventScroll: true });
  else if (!dialog.hidden) dialog.focus({ preventScroll: true });
}
