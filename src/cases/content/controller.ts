import type { PortfolioProject } from "../../shared/projects";
import type { CaseRegistryHandle } from "./registry";
import type { CaseSystemStepsHandle } from "./system-steps";
import { createDecode, type DecodeHandle } from "../../shared/text-motion";

export type CaseContentHandle = {
  render(project: PortfolioProject): void;
  setReduced(value: boolean): void;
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
  let terminusObserver: IntersectionObserver | null = null;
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
    terminusObserver?.disconnect();
    terminusObserver = null;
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
  const setOrient = (section: string): void => {
    const target = options.root.querySelector<HTMLElement>(`[data-case-section="${section}"]`);
    if (target === null) return;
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
    setOrient("hero");
  };
  const armSemanticObservers = (): void => {
    stopSemanticObservers();
    if (!active) return;
    const sections = Array.from(options.root.querySelectorAll<HTMLElement>("[data-case-section]"))
      .filter((section) => !section.hidden);
    orientObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) {
        const key = (entry.target as HTMLElement).dataset.caseSection;
        if (key !== undefined) setOrient(key);
      }
    }, { root: options.root, rootMargin: "-30% 0px -60% 0px", threshold: 0 });
    for (const section of sections) orientObserver.observe(section);
    terminusObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) options.root.dataset.caseTerminus = entry.isIntersecting ? "true" : "false";
    }, { root: options.root, threshold: 0 });
    terminusObserver.observe(actions);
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
      armObservers();
    },
    setReduced(value): void {
      reduced = value;
      options.registry.setReduced(value);
      options.systemSteps.setReduced(value);
      if (value) stopHunkMotion();
      else armHunkMotion();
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
      options.systemSteps.reset();
      options.registry.reset();
      stopObservers();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stopObservers();
      options.systemSteps.dispose();
      options.registry.dispose();
    },
  };
}
