import { PROJECTS } from "../../../shared/projects";
import { completeCleanup, type PrimaryFailure } from "../cleanup";

type IndexTarget = "top" | "about" | "work" | "contact";

type RailEntry = {
  readonly label: string;
  readonly href: string;
  // The header's mode readout at this stop, and the site-index row that
  // carries aria-current while the reader is on it.
  readonly mode: string;
  readonly indexTarget: IndexTarget;
};

// THE table. Entry numbers, rail labels, the header readout, the mode word,
// the overlay's aria-current and the index-now line all derive from this
// array — a second literal list, even one holding only the chrome-state
// half, is exactly how a chrome/state desync ships. TEN entries against the
// ten [data-journey] sections, position for position: the array index IS the
// journey index, which is what validateJourneyNodes asserts and what lets the
// readout, the tick and the overlay's aria-current all read one number.
//
// The rail used to carry two sub-stops on top of that, `record` inside about
// and `ending` inside contact, so an eleven-stop instrument numbered eleven
// places in a journey that then had nine (user decision 2026-08-17). #record and
// #ending keep their ids and stay addressable as deep links; neither is a
// stop.
export const RAIL_ENTRIES: readonly RailEntry[] = [
  { label: "hero", href: "#top", mode: "glyphs", indexTarget: "top" },
  { label: "about", href: "#about", mode: "solid", indexTarget: "about" },
  { label: "xray", href: "#form", mode: "wire", indexTarget: "about" },
  { label: "work", href: "#work", mode: "points", indexTarget: "work" },
  ...PROJECTS.map((project) => ({
    label: project.slug,
    href: `#project-${project.slug}`,
    mode: project.visual.chromeMode,
    indexTarget: "work" as const,
  })),
  { label: "contact", href: "#contact", mode: "glyphs", indexTarget: "contact" },
];

// Both numbers carry two glyphs — "05 / 09 splitbrief" — so the stop and the
// count read as one pair of ordinals rather than a number over a total (user
// decision 2026-08-17). The denominator is the LAST ORDINAL, never the entry
// count: stops are zero-based, so against a count of ten the final station
// would read "09 / 10 contact" — an arrival that never arrives. "09 / 09"
// says done in the same convention the case pages already stamp, "00 / 05"
// over a five-section file (user decision 2026-08-17).
export function railReadout(entry: number): string {
  const last = String(RAIL_ENTRIES.length - 1).padStart(2, "0");
  return `${String(entry).padStart(2, "0")} / ${last} ${RAIL_ENTRIES[entry].label}`;
}

export type SectionRailHandle = {
  setActive(entry: number): void;
  dispose(): void;
};

export function startSectionRail(host: HTMLElement, before: HTMLElement): SectionRailHandle {
  const rail = document.createElement("nav");
  rail.className = "section-rail";
  rail.setAttribute("aria-label", "Journey sections");
  const entries = RAIL_ENTRIES.map((entry, index) => {
    const anchor = document.createElement("a");
    anchor.className = "section-rail__entry";
    anchor.href = entry.href;
    // The number is decoration and the label is the accessible name — the
    // site-index rows' own convention. "05 diffgazer" would announce a bare
    // ordinal on every stop.
    const ordinal = document.createElement("span");
    ordinal.setAttribute("aria-hidden", "true");
    ordinal.textContent = String(index).padStart(2, "0");
    const label = document.createElement("span");
    label.textContent = entry.label;
    anchor.append(ordinal, label);
    return anchor;
  });
  // Sibling of the entries, not a sentinel first child: index-into-children
  // arithmetic is how a rail tick drifts one stop the day a node is added.
  const tick = document.createElement("span");
  tick.className = "section-rail__tick";
  tick.setAttribute("aria-hidden", "true");
  let active = -1;
  let disposed = false;
  // <=52rem collapses the rail to a label-less ladder, so its ten links
  // leave the tab order and the a11y tree there. Read LIVE off the media
  // query — a boot-time constant never recovers from a resize or an emulation
  // change.
  const narrow = window.matchMedia("(max-width: 52rem)");
  const syncNarrow = (): void => {
    rail.inert = narrow.matches;
  };

  const setActive = (entry: number): void => {
    if (disposed || entry < 0 || entry === active) return;
    // Pure arithmetic against the CSS row token — no getBoundingClientRect, so
    // a resize or a breakpoint change can never leave a stale tick.
    tick.style.transform =
      `translateY(calc(var(--section-rail-row) * ${entry} + (var(--section-rail-row) - 2px) / 2))`;
    entries[active]?.removeAttribute("aria-current");
    entries[entry]?.setAttribute("aria-current", "location");
    active = entry;
  };

  const dispose = (primaryFailure?: PrimaryFailure): void => {
    if (disposed) {
      if (primaryFailure !== undefined) throw primaryFailure.error;
      return;
    }
    disposed = true;
    completeCleanup([
      () => narrow.removeEventListener("change", syncNarrow),
      () => rail.remove(),
    ], primaryFailure);
  };

  try {
    rail.append(...entries, tick);
    // In front of the page content, not at the end of the body. The rail is
    // `position: fixed; z-index: 12` over a z-index 6 header, so paint order
    // never depended on DOM order — but TAB order does, and appended last the
    // site's primary position instrument sat at tab stops 37-47 of 48, behind
    // the whole document including the footer it navigates past (2026-08-17).
    // Still a body-level child: a transformed ancestor would break the fixed
    // containing block the stops are positioned against.
    host.insertBefore(rail, before);
    narrow.addEventListener("change", syncNarrow);
    syncNarrow();

    return {
      setActive,
      dispose: () => dispose(),
    };
  } catch (error: unknown) {
    dispose({ error });
    throw error;
  }
}
