import type { PortfolioProject } from "../../shared/projects";
import { ORIENT_BAND, type CaseRailHandle } from "./rail";
import type { CaseRegistryHandle } from "./registry";
import type { CaseSystemStepsHandle } from "./system-steps";
import { createDecode, type DecodeHandle } from "../../shared/text-motion";

export type CaseContentHandle = {
  render(project: PortfolioProject): void;
  setReduced(value: boolean): void;
  handleScroll(scrollTop: number): void;
  // The orient readout is this controller's: the open's title flight borrows
  // it for the "fig. 01 · locking" pre-arm and hands it back at the landing.
  holdOrient(index: string, label: string): void;
  releaseOrient(): void;
  reset(): void;
  dispose(): void;
};

export type CaseContentOptions = {
  readonly root: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  readonly registry: CaseRegistryHandle;
  readonly systemSteps: CaseSystemStepsHandle;
  readonly rail: CaseRailHandle;
};

export function createCaseContent(options: CaseContentOptions): CaseContentHandle {
  const actions = options.root.querySelector<HTMLElement>("#case-actions");
  if (actions === null) throw new Error("Missing case actions root.");
  let disposed = false;
  const orientIndex = options.root.querySelector<HTMLElement>("[data-orient-index]");
  const orientLabel = options.root.querySelector<HTMLElement>("[data-orient-label]");
  if (orientIndex === null || orientLabel === null) throw new Error("Missing case orientation readout.");
  let reduced = options.reducedMotion.matches;
  let active = false;
  let renderedSlug: PortfolioProject["slug"] | null = null;
  let orientObserver: IntersectionObserver | null = null;
  let hunkObserver: IntersectionObserver | null = null;
  let hunkDecodes: DecodeHandle[] = [];
  const stopHunkMotion = (): void => {
    hunkObserver?.disconnect();
    hunkObserver = null;
    for (const decode of hunkDecodes) decode.stop();
    hunkDecodes = [];
    for (const hunk of options.root.querySelectorAll<HTMLElement>("[data-case-hunk]")) delete hunk.dataset.hunkLive;
  };
  const stopSemanticObservers = (): void => {
    orientObserver?.disconnect();
    orientObserver = null;
  };
  const stopObservers = (): void => {
    stopSemanticObservers();
    stopHunkMotion();
  };
  // While the readout is held, the section observer keeps resolving — the case
  // scrolls to its top as it opens — so its result is banked here and handed
  // back at the release. Nothing outside this module writes the two nodes.
  let orientHeld = false;
  let restIndex = "";
  let restLabel = "";
  // The band below cannot reach the end of the file — at maximum scroll the
  // actions block sits inside the margin the band excludes — so the rail
  // resolves that one stop from its cached anchors, and while it is parked
  // there the band's last reachable section is stale.
  let atTerminus = false;
  const setOrient = (section: string): void => {
    const target = options.root.querySelector<HTMLElement>(`[data-case-section="${section}"]`);
    if (target === null) return;
    // The rail's lit stop is never borrowed by the hold — only the readout's
    // two nodes are — so the stop is written before the hold branch.
    options.rail.setActive(section);
    const index = target.dataset.orientIndex ?? "";
    const label = target.dataset.orientLabel ?? "";
    if (orientHeld) {
      restIndex = index;
      restLabel = label;
      return;
    }
    orientIndex.textContent = index;
    orientLabel.textContent = label;
  };
  const renderHunks = (project: PortfolioProject): void => {
    const hunks = Array.from(options.root.querySelectorAll<HTMLElement>("[data-case-hunk]"))
      .filter((hunk) => !hunk.closest<HTMLElement>("[data-case-section]")?.hidden);
    const total = hunks.length;
    hunks.forEach((hunk, index) => {
      let label = hunk.dataset.hunkLabel ?? "";
      const registry = "registry" in project ? project.registry : undefined;
      if (label === "findings" && registry?.kind === "skills") label = "registry";
      if (label === "demo") {
        label = project.media.kind === "video" ? "demo"
          : project.media.kind === "trace" ? "map"
          : project.media.kind === "chart" ? "chart"
          : "mark";
      }
      const nn = String(index + 1).padStart(2, "0");
      const mm = String(total).padStart(2, "0");
      hunk.textContent = `@@ ${nn} / ${mm} ${label}`;
      const section = hunk.closest<HTMLElement>("[data-case-section]");
      section?.setAttribute("data-orient-index", `${nn} / ${mm}`);
      section?.setAttribute("data-orient-label", label);
    });
    const hero = options.root.querySelector<HTMLElement>('[data-case-section="hero"]');
    hero?.setAttribute("data-orient-index", `00 / ${String(total).padStart(2, "0")}`);
    hero?.setAttribute("data-orient-label", "case file");
    // The footer carries no hunk, so it is stamped here rather than in the
    // loop: `@@ end of file` is the string its own trailer already prints, so
    // readout, rail stop and footer say the same thing.
    const footer = options.root.querySelector<HTMLElement>('[data-case-section="footer"]');
    footer?.setAttribute("data-orient-index", "@@");
    footer?.setAttribute("data-orient-label", "end of file");
    setOrient("hero");
  };
  const armSemanticObservers = (): void => {
    stopSemanticObservers();
    if (!active) return;
    const sections = Array.from(options.root.querySelectorAll<HTMLElement>("[data-case-section]"))
      .filter((section) => !section.hidden);
    // The band's bottom inset is the rail's own coefficient: a section lights
    // once its top crosses ORIENT_BAND × the scroller height, which is the
    // arithmetic the rail's stop anchors cache (content/rail.ts) — one number,
    // so the bar lands on a stop in the same frame that stop lights.
    orientObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) {
        const key = (entry.target as HTMLElement).dataset.caseSection;
        if (key !== undefined && !atTerminus) setOrient(key);
      }
    }, { root: options.root, rootMargin: `-30% 0px -${Math.round((1 - ORIENT_BAND) * 100)}% 0px`, threshold: 0 });
    for (const section of sections) orientObserver.observe(section);
  };
  const armHunkMotion = (): void => {
    stopHunkMotion();
    if (!active || reduced) return;
    const hunks = Array.from(options.root.querySelectorAll<HTMLElement>("[data-case-hunk]"))
      .filter((hunk) => !hunk.closest<HTMLElement>("[data-case-section]")?.hidden);
    hunkObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) {
        const hunk = entry.target as HTMLElement;
        hunkObserver?.unobserve(hunk);
        hunk.dataset.hunkLive = "true";
        const decode = createDecode(hunk, options.reducedMotion, { windowMs: 240 });
        hunkDecodes.push(decode);
        decode.decodeTo(hunk.textContent ?? "");
      }
    }, { root: options.root, threshold: 0 });
    for (const hunk of hunks) hunkObserver.observe(hunk);
  };
  const armObservers = (): void => {
    armSemanticObservers();
    armHunkMotion();
  };
  return {
    render(project): void {
      active = !options.root.hidden;
      if (renderedSlug !== project.slug) {
        options.registry.render(project);
        options.systemSteps.render(project);
        renderHunks(project);
        renderedSlug = project.slug;
      }
      // After the hunk stamp, never before: the rail reads the labels
      // renderHunks writes, and renderHunks has already banked `hero` as the
      // active key for the rail's first paint. Outside the slug guard because
      // the hover prefetch renders behind a hidden view, where nothing can be
      // measured — the open has to re-measure even when the markup is already
      // the right project's.
      options.rail.render();
      armObservers();
    },
    setReduced(value): void {
      reduced = value;
      options.registry.setReduced(value);
      options.systemSteps.setReduced(value);
      options.rail.setReduced(value);
      if (value) stopHunkMotion();
      else armHunkMotion();
    },
    handleScroll(scrollTop): void {
      // The rail's anchors are the band's arithmetic cached, so an arrival it
      // reports and an intersection the observer delivers are the same event
      // resolved twice — except at the end of the file, which the band cannot
      // reach at all (content/rail.ts handleScroll).
      const arrived = options.rail.handleScroll(scrollTop);
      if (arrived === null) return;
      atTerminus = arrived === actions.dataset.caseSection;
      setOrient(arrived);
    },
    holdOrient(index, label): void {
      if (!orientHeld) {
        orientHeld = true;
        restIndex = orientIndex.textContent ?? "";
        restLabel = orientLabel.textContent ?? "";
      }
      orientIndex.textContent = index;
      orientLabel.textContent = label;
    },
    releaseOrient(): void {
      if (!orientHeld) return;
      orientHeld = false;
      orientIndex.textContent = restIndex;
      orientLabel.textContent = restLabel;
    },
    reset(): void {
      active = false;
      renderedSlug = null;
      atTerminus = false;
      options.systemSteps.reset();
      options.registry.reset();
      options.rail.reset();
      stopObservers();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stopObservers();
      options.systemSteps.dispose();
      options.registry.dispose();
      options.rail.dispose();
    },
  };
}
