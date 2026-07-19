import { isUnmodifiedPrimaryClick } from "../../cases/routing";
import { scrollToPosition } from "../../shared/page-scroll";
import { PROJECTS } from "../../shared/projects";
import {
  measureWorkStage,
  workBeatLanding,
  workBeatOf,
  workBeatStart,
} from "../../shared/work-stage";
import { createBeatScrub } from "./beat-scrub";
import { createWorkDirectory, type WorkReadout } from "./directory";
import { renderProjectCard } from "./project-card";

export type DisposableHandle = { dispose(): void };

type ElementBaseline = {
  readonly element: HTMLElement;
  readonly attributes: readonly [string, string][];
  readonly text?: string | null;
};

function captureElement(element: HTMLElement, includeText = false): ElementBaseline {
  return {
    element,
    attributes: Array.from(element.attributes, ({ name, value }) => [name, value]),
    ...(includeText ? { text: element.textContent } : {}),
  };
}

function restoreElement(baseline: ElementBaseline): void {
  for (const { name } of Array.from(baseline.element.attributes)) {
    baseline.element.removeAttribute(name);
  }
  for (const [name, value] of baseline.attributes) baseline.element.setAttribute(name, value);
  if ("text" in baseline) baseline.element.textContent = baseline.text ?? "";
}

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing element: #${id}`);
  return element;
}

function closestRow(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>("[data-directory-project]");
}

function findReadout(): WorkReadout | null {
  const root = document.querySelector<HTMLElement>("[data-work-readout]");
  const glyphs = Array.from(document.querySelectorAll<HTMLElement>("[data-work-glyphs]"));
  const caption = document.querySelector<HTMLElement>("[data-work-caption]");
  if (root === null || glyphs.length === 0 || caption === null) return null;
  return { root, glyphs, caption };
}

function beatLandingFor(slug: string): number | null {
  const geometry = measureWorkStage();
  if (geometry !== null) {
    const beat = workBeatOf(geometry, slug);
    if (beat !== null) return workBeatLanding(geometry, beat);
  }
  const article = document.getElementById(`project-${slug}`);
  if (!(article instanceof HTMLElement)) return null;
  const top = window.scrollY + article.getBoundingClientRect().top;
  return Math.max(0, top - (window.innerHeight - article.offsetHeight) / 2);
}

export function startWorkIndex(): DisposableHandle {
  const index = requiredElement("project-index");
  const directory = requiredElement("work-directory");
  const intro = index.querySelector<HTMLElement>(".work-intro");
  const indexChildren = Array.from(index.childNodes);
  const directoryChildren = Array.from(directory.childNodes);
  const readout = findReadout();
  const ownedBaselines = [
    ...(intro === null ? [] : [captureElement(intro)]),
    ...(readout === null ? [] : [
      captureElement(readout.root),
      ...readout.glyphs.map((glyphs) => captureElement(glyphs, true)),
      captureElement(readout.caption, true),
    ]),
  ];
  const bar = document.createElement("span");
  bar.className = "work-directory__bar";
  bar.setAttribute("aria-hidden", "true");

  const cards = PROJECTS.map(renderProjectCard);
  const articles = cards.map(({ article }) => article);
  const layers = intro === null ? articles : [intro, ...articles];
  directory.replaceChildren(bar, ...cards.map(({ directoryLink }) => directoryLink));
  index.replaceChildren(...layers);

  const onDirectoryClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const slug = closestRow(event.target)?.dataset.directoryProject;
    if (slug === undefined) return;
    const landing = beatLandingFor(slug);
    if (landing === null) return;
    event.preventDefault();
    scrollToPosition(landing);
  };
  const onIndexFocus = (event: FocusEvent): void => {
    if (!(event.target instanceof Element)) return;
    const layer = event.target.closest<HTMLElement>(".project, .work-intro");
    if (layer === null) return;
    const geometry = measureWorkStage();
    if (geometry === null) return;
    const beat = geometry.articles.indexOf(layer);
    if (beat === -1) return;
    const start = workBeatStart(geometry, beat);
    if (window.scrollY >= start && window.scrollY <= start + geometry.slice) return;
    scrollToPosition(workBeatLanding(geometry, beat));
  };

  directory.addEventListener("click", onDirectoryClick);
  index.addEventListener("focusin", onIndexFocus);
  const workDirectory = createWorkDirectory(directory, readout);
  const beatScrub = createBeatScrub(
    layers,
    window.matchMedia("(prefers-reduced-motion: reduce)"),
  );
  let disposed = false;

  return {
    dispose(): void {
      if (disposed) return;
      disposed = true;
      beatScrub.dispose();
      workDirectory.dispose();
      index.removeEventListener("focusin", onIndexFocus);
      directory.removeEventListener("click", onDirectoryClick);
      index.replaceChildren(...indexChildren);
      directory.replaceChildren(...directoryChildren);
      for (const baseline of ownedBaselines) restoreElement(baseline);
    },
  };
}
