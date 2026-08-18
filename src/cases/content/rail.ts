// The stop anchors ride the orient observer's band: content/controller.ts
// builds the band's bottom inset from this coefficient, so a section starts
// intersecting once its top crosses ORIENT_BAND × the scroller height, and
// deriving the bar's travel from the same number is what lands the bar on a
// stop in the same frame that stop lights.
export const ORIENT_BAND = 0.4;

export type CaseRailHandle = {
  render(): void;
  setActive(section: string): void;
  // Reports the stop the bar has arrived at so the content controller can bank
  // it through setOrient. The last stop is the reason this returns anything:
  // measured on 2026-08-16 at 1440×900, diffgazer's footer sits 471px down the
  // scroller at maximum scroll while the orient observer's band ends at 360px,
  // so the end of the file can never cross that band and the observer alone
  // would leave the rail's last stop unreachable while the bar sat on it.
  handleScroll(scrollTop: number): string | null;
  setReduced(value: boolean): void;
  reset(): void;
  dispose(): void;
};

type CaseRailOptions = {
  readonly view: HTMLElement;
  readonly content: HTMLElement;
  readonly ticks: HTMLElement;
  readonly track: HTMLElement;
  readonly bar: HTMLElement;
  readonly reducedMotion: MediaQueryList;
};

type RailStop = {
  readonly key: string;
  readonly section: HTMLElement;
  readonly button: HTMLElement;
  anchor: number;
  target: number;
  centre: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createCaseRail(options: CaseRailOptions): CaseRailHandle {
  let stops: RailStop[] = [];
  let activeKey = "";
  let reduced = options.reducedMotion.matches;
  let barHeight = 0;
  let trackHeight = 0;
  let lastY = Number.NaN;
  let barIndex = -1;
  let resize: ResizeObserver | null = null;
  let disposed = false;

  // Unconditional writes: a "changed only" guard leaves every stop stateless
  // until the second section lights, which is the mock rail's first-paint bug.
  const paint = (): void => {
    for (const stop of stops) {
      if (stop.key === activeKey) stop.button.setAttribute("aria-current", "location");
      else stop.button.removeAttribute("aria-current");
    }
  };
  // Returns the stop the bar has just arrived at, or null while it is still
  // travelling between two. The anchors are the observer's own band arithmetic,
  // so for every section the observer can resolve the two answers are the same
  // number; the last stop is the one it cannot resolve (see measure).
  const drawBar = (scrollTop: number): string | null => {
    if (stops.length === 0 || trackHeight <= 0) return null;
    let index = 0;
    while (index < stops.length - 1 && scrollTop >= stops[index + 1].anchor) index += 1;
    const current = stops[index];
    const next: RailStop | undefined = stops[index + 1];
    const span = next === undefined ? 0 : next.anchor - current.anchor;
    const fraction = span <= 0 ? 0 : clamp((scrollTop - current.anchor) / span, 0, 1);
    const centre = next === undefined
      ? current.centre
      : current.centre + (next.centre - current.centre) * fraction;
    const y = Math.round((centre - barHeight / 2) * 10) / 10;
    if (y !== lastY) {
      lastY = y;
      options.bar.style.transform = `translate3d(0, ${y}px, 0)`;
    }
    if (index === barIndex) return null;
    barIndex = index;
    return current.key;
  };
  // Every geometry read the rail takes lives here: one pass per render and per
  // resize of the content or the view (viewport, font swap, media load, the
  // registry's hidden flip), never one per scroll event.
  const measure = (): void => {
    if (options.view.hidden || stops.length === 0) return;
    const limit = Math.max(1, options.view.scrollHeight - options.view.clientHeight);
    const lead = options.view.clientHeight * ORIENT_BAND;
    // The chrome exclusion zone under the docked close button, read back off
    // the scroller rather than re-declared (shell/frame.css scroll-padding-top).
    const padding = parseFloat(getComputedStyle(options.view).scrollPaddingTop) || 0;
    const contentTop = options.content.offsetTop;
    barHeight = options.bar.offsetHeight;
    trackHeight = options.track.clientHeight;
    let previous = 0;
    stops.forEach((stop, index) => {
      // offsetTop is transform-immune, so the open's reveal translates never
      // skew an anchor mid-entrance.
      const offset = contentTop + stop.section.offsetTop;
      // Anchors stop one pixel inside the integer limit: scrollTop is
      // fractional where scrollHeight and clientHeight are rounded, so on a
      // fractional zoom or DPR the true maximum can sit under the limit by less
      // than a pixel, and an anchor at the limit itself would never be reached
      // — the last stop, the one this instrument exists for, would stay unlit
      // at the bottom of the file.
      previous = index === 0 ? 0 : Math.max(previous, clamp(offset - lead, 0, limit - 1));
      stop.anchor = previous;
      stop.target = clamp(offset - padding, 0, limit);
      stop.centre = stop.button.offsetTop + stop.button.offsetHeight / 2;
    });
    lastY = Number.NaN;
    drawBar(options.view.scrollTop);
    // The arrival that repaint just produced is dropped rather than banked: a
    // relayout can move the bar onto a different stop, and the content
    // controller only re-derives its terminus latch from a reported arrival.
    // Swallowing it here left the latch pinned to a stop the bar had left.
    barIndex = -1;
  };
  const onClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>("[data-case-rail-target]");
    const key = button?.dataset.caseRailTarget;
    const stop = stops.find((candidate) => candidate.key === key);
    if (stop === undefined) return;
    // A preference flipped after the case opened never reaches setReduced:
    // Chromium drops the `change` on the case controller's query list, the
    // behaviour src/cases/media/controller.ts documents and self-heals the same
    // way. The flag is reconciled from the query before it decides anything.
    reduced = options.reducedMotion.matches;
    // The case scroller, never the page: page scroll stays Lenis's.
    options.view.scrollTo({ top: stop.target, behavior: reduced ? "auto" : "smooth" });
  };
  options.ticks.addEventListener("click", onClick);

  return {
    render(): void {
      const sections = Array.from(options.view.querySelectorAll<HTMLElement>("[data-case-section]"))
        .filter((section) => !section.hidden);
      stops = sections.map((section) => {
        const button = document.createElement("button");
        button.className = "case-view__rail-tick";
        button.type = "button";
        button.dataset.caseRailTarget = section.dataset.caseSection ?? "";
        // The compact stop prints this mark alone (shell/rail.css). It is the
        // NN half of the section's own orient stamp — 00, 01…NN, @@ — so the
        // rail numbers the file the way the hunk headers do, and the label
        // stays the button's only text: its accessible name and the string the
        // readout says.
        button.dataset.caseRailMark = (section.dataset.orientIndex ?? "").split(" ")[0] ?? "";
        button.textContent = section.dataset.orientLabel ?? "";
        return {
          key: section.dataset.caseSection ?? "",
          section,
          button,
          anchor: 0,
          target: 0,
          centre: 0,
        };
      });
      options.ticks.replaceChildren(...stops.map((stop) => stop.button));
      // The observer is armed on the first render with the view up, never at
      // construction and never behind a hidden view: the controller is built in
      // environments with no ResizeObserver global, there is nothing measurable
      // before the stops exist, and the hover prefetch renders a case while the
      // view is closed — arming there would re-attach on every close what
      // reset() had just dropped, for the rest of the closed session.
      // The view too, not the content alone: lead, limit and the tick centres
      // are viewport-height arithmetic, and a hero already taller than the
      // viewport keeps the content's box still through a height-only resize.
      if (!options.view.hidden && resize === null) {
        resize = new ResizeObserver(() => measure());
        resize.observe(options.content);
        resize.observe(options.view);
      }
      measure();
      paint();
    },
    setActive(section): void {
      activeKey = section;
      paint();
    },
    handleScroll(scrollTop): string | null {
      return drawBar(scrollTop);
    },
    setReduced(value): void {
      reduced = value;
    },
    reset(): void {
      options.ticks.replaceChildren();
      resize?.disconnect();
      resize = null;
      stops = [];
      lastY = Number.NaN;
      barIndex = -1;
      options.bar.style.removeProperty("transform");
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      options.ticks.removeEventListener("click", onClick);
      resize?.disconnect();
      resize = null;
    },
  };
}
