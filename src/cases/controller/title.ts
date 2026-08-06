// The register snap peaks at the FLIP landing — progress 0.87 on the open's
// piecewise curve, where the clone flight in transition/open.ts hands off to
// the real title (2026-08-06). Move it with FLIGHT_START/FLIGHT_DURATION,
// OPEN_DURATION and the CUT/RELEASE progress mapping.
const CMY_CENTRE = 0.87;
const CMY_WIDTH = 0.05;

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function readDarkOrigin(): boolean {
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--page-bg");
  const channels = bg.match(/\d+(?:\.\d+)?/g);
  if (channels === null || channels.length === 0) return false;
  const sum = channels.reduce((total, channel) => total + Number(channel), 0);
  return sum / channels.length < 128;
}

export function textBounds(element: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(element);
  const bounds = range.getBoundingClientRect();
  return bounds.width > 0 && bounds.height > 0
    ? bounds
    : element.getBoundingClientRect();
}

export function stampTitleFit(title: HTMLHeadingElement): void {
  const name = title.textContent ?? "";
  if (name.length === 0) return;
  const style = getComputedStyle(title);
  const tracking = parseFloat(style.letterSpacing) / parseFloat(style.fontSize) || 0;
  const probe = document.createElement("span");
  probe.style.position = "fixed";
  probe.style.visibility = "hidden";
  probe.style.whiteSpace = "pre";
  probe.style.font = `${style.fontWeight} 250px ${style.fontFamily}`;
  probe.style.letterSpacing = `${tracking}em`;
  probe.textContent = name;
  document.body.append(probe);
  const range = document.createRange();
  range.selectNodeContents(probe);
  const advance = range.getBoundingClientRect().width / 250;
  probe.remove();
  title.style.setProperty("--title-em", advance.toFixed(4));
}

export function mountTitleGhosts(title: HTMLHeadingElement, name: string): void {
  for (const channel of ["c", "m", "y"]) {
    const ghost = document.createElement("span");
    ghost.className = `case-view__title-ghost case-view__title-ghost--${channel}`;
    ghost.setAttribute("aria-hidden", "true");
    ghost.dataset.text = name;
    title.append(ghost);
  }
}

// The snap runs on every pointer class — the title-ghost plate throws are
// fixed px compressed by their own ≤52rem block, so the register stays a
// whisper on small type too.
export function formatCmySnap(progress: number, reducedMotion: boolean): string {
  if (reducedMotion) return "0";
  const t = (progress - CMY_CENTRE) / CMY_WIDTH;
  const snap = Math.exp(-t * t);
  return snap < 0.01 ? "0" : snap.toFixed(3);
}
