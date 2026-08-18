import { buildProjectUrl } from "../../shared/case-route";
import { PROJECTS, type PortfolioProject } from "../../shared/projects";
import {
  applyBackgroundInert,
  requiredDescendant,
  requiredElement,
  type BackgroundInertState,
  type CaseViewElements,
} from "./view";

export type CaseShellHandle = {
  readonly elements: CaseViewElements;
  render(project: PortfolioProject): void;
  setBackgroundInert(value: boolean): void;
  dispose(): void;
};

type CaseShellOptions = {
  readonly document: Document;
};

function createFact(document: Document, term: string, value: string): HTMLElement {
  const row = document.createElement("div");
  row.className = "case-view__fact";
  const name = document.createElement("dt");
  name.textContent = term;
  const description = document.createElement("dd");
  description.textContent = value;
  row.append(name, description);
  return row;
}

function createDecision(
  document: Document,
  decision: PortfolioProject["decisions"][number],
  index: number,
): HTMLElement {
  const article = document.createElement("article");
  article.className = "case-view__decision";
  const position = document.createElement("p");
  position.textContent = String(index + 1).padStart(2, "0");
  const title = document.createElement("h4");
  title.textContent = decision.title;
  const detail = document.createElement("p");
  detail.textContent = decision.detail;
  article.append(position, title, detail);
  return article;
}

function renderActions(
  document: Document,
  actions: HTMLElement,
  project: PortfolioProject,
): void {
  const index = PROJECTS.findIndex((candidate) => candidate.slug === project.slug);
  const next = PROJECTS[(index + 1) % PROJECTS.length];
  if (next === undefined) return;
  const rail = document.createElement("p");
  rail.className = "case-view__footer-rail";
  rail.setAttribute("aria-hidden", "true");
  rail.textContent = `case ${project.slug}..${project.year}  ·  @@ end of file`;
  const children: Node[] = [rail];
  const registry = "registry" in project ? project.registry : undefined;
  const note = registry !== undefined && "note" in registry ? registry.note : undefined;
  if (note !== undefined) {
    const install = document.createElement("div");
    install.className = "case-view__install";
    const label = document.createElement("span");
    label.className = "case-view__install-label";
    label.textContent = "Install";
    const code = document.createElement("code");
    code.className = "case-view__install-code";
    code.textContent = note;
    install.append(label, code);
    children.push(install);
  }
  const links = document.createElement("div");
  links.className = "case-view__footer-links";
  if (project.href === null) {
    const state = document.createElement("p");
    state.className = "case-view__source-state";
    state.textContent = "Private work in progress / source not published";
    links.append(state);
  } else {
    const source = document.createElement("a");
    source.className = "case-view__source-link";
    source.href = project.href;
    source.target = "_blank";
    source.rel = "noreferrer";
    source.innerHTML = "<span>View source</span><span aria-hidden=\"true\">&#8599;</span>";
    links.append(source);
  }
  const nextLink = document.createElement("a");
  nextLink.className = "case-view__next-link";
  nextLink.href = buildProjectUrl(next.slug).toString();
  nextLink.dataset.caseTrigger = next.slug;
  for (const [className, text] of [
    ["case-view__next-label", "Next case"],
    ["case-view__next-name", next.name],
    ["case-view__next-mark", "→"],
  ]) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    if (className === "case-view__next-mark") span.setAttribute("aria-hidden", "true");
    nextLink.append(span);
  }
  links.append(nextLink);
  children.push(links);
  actions.replaceChildren(...children);
}

function discoverElements(document: Document): CaseViewElements {
  const view = requiredElement(document, "case-view", HTMLElement);
  const handoffRoot = requiredDescendant(view, "[data-case-handoff]", HTMLElement);
  return {
    view,
    drainCanvas: requiredDescendant(view, "[data-case-drain]", HTMLCanvasElement),
    paperEdges: Array.from(
      view.querySelectorAll<HTMLCanvasElement>("[data-case-paper-edge]"),
    ),
    ambientCanvas: requiredDescendant(view, "[data-case-ambient]", HTMLCanvasElement),
    hero: requiredDescendant(view, ".case-view__hero", HTMLElement),
    figFrame: requiredDescendant(view, ".case-view__fig-frame", HTMLElement),
    content: requiredDescendant(view, ".case-view__content", HTMLElement),
    closeButton: requiredDescendant(view, "[data-case-close]", HTMLButtonElement),
    title: requiredElement(document, "case-title", HTMLHeadingElement),
    meta: requiredElement(document, "case-meta", HTMLElement),
    intro: requiredElement(document, "case-intro", HTMLElement),
    why: requiredElement(document, "case-why", HTMLElement),
    facts: requiredElement(document, "case-facts", HTMLElement),
    mediaStage: requiredElement(document, "case-media-stage", HTMLElement),
    mediaTitle: requiredElement(document, "case-media-title", HTMLElement),
    mediaCaption: requiredElement(document, "case-media-caption", HTMLElement),
    figCaption: requiredElement(document, "case-fig-caption", HTMLElement),
    orient: requiredDescendant(view, "[data-case-orient]", HTMLElement),
    rail: requiredDescendant(view, "[data-case-rail]", HTMLElement),
    railTrack: requiredDescendant(view, "[data-case-rail-track]", HTMLElement),
    railTicks: requiredDescendant(view, "[data-case-rail-ticks]", HTMLElement),
    railBar: requiredDescendant(view, "[data-case-rail-bar]", HTMLElement),
    registrySection: requiredElement(document, "case-registry", HTMLElement),
    systemSection: requiredDescendant(view, '[data-case-section="system"]', HTMLElement),
    systemTitle: requiredElement(document, "case-system-title", HTMLHeadingElement),
    decisionsTitle: requiredElement(document, "case-decisions-title", HTMLHeadingElement),
    decisions: requiredElement(document, "case-decisions", HTMLElement),
    limits: requiredElement(document, "case-limits", HTMLElement),
    actions: requiredElement(document, "case-actions", HTMLElement),
    pageMain: requiredDescendant(document, "main", HTMLElement),
    pageFooter: requiredDescendant(document, ".site-footer", HTMLElement),
    pageHeader: requiredDescendant(document, ".site-header", HTMLElement),
    skipLink: requiredDescendant(document, ".skip-link", HTMLElement),
    handoffRoot,
    handoffStatus: requiredDescendant(handoffRoot, "[data-handoff-status]", HTMLElement),
    endingDiff: document.querySelector<HTMLElement>(".ending-diff"),
  };
}

export function createCaseShell(options: CaseShellOptions): CaseShellHandle {
  const elements = discoverElements(options.document);
  let backgroundInertState: BackgroundInertState | null = null;
  let disposed = false;

  const setBackgroundInert = (value: boolean): void => {
    const previousState = backgroundInertState;
    if (!value) backgroundInertState = null;
    const nextState = applyBackgroundInert(
      elements,
      value,
      previousState,
    );
    if (value) backgroundInertState = nextState;
  };

  return {
    elements,
    render(project): void {
      elements.meta.textContent = `case ${project.slug}..${project.year} / ${project.status}`;
      elements.figCaption.textContent = `fig. 01 / ${project.visual.chromeMode} / live`;
      elements.intro.textContent = project.intro;
      const why = "why" in project ? project.why : undefined;
      elements.why.textContent = why ?? "";
      elements.why.hidden = why === undefined;
      elements.systemTitle.textContent =
        ("systemHeading" in project ? project.systemHeading : undefined) ?? "How it moves.";
      elements.decisionsTitle.textContent =
        ("decisionsHeading" in project ? project.decisionsHeading : undefined)
          ?? "Why it is shaped this way.";
      elements.facts.replaceChildren(...project.facts.map(([term, value]) =>
        createFact(options.document, term, value)));
      elements.decisions.replaceChildren(...project.decisions.map((decision, index) =>
        createDecision(options.document, decision, index)));
      elements.limits.textContent = project.limits;
      renderActions(options.document, elements.actions, project);
    },
    setBackgroundInert,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      setBackgroundInert(false);
    },
  };
}
