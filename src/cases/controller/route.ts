import {
  PROJECTS,
  type ProjectSlug,
} from "../../shared/projects";
export function indexUrl(): URL {
  const url = new URL(window.location.href);
  url.searchParams.delete("project");
  return url;
}

export function getProject(slug: ProjectSlug): (typeof PROJECTS)[number] {
  const project = PROJECTS.find((candidate) => candidate.slug === slug);
  if (project === undefined) throw new Error(`Unknown project: ${slug}`);
  return project;
}

export function projectIndex(slug: ProjectSlug): number {
  const index = PROJECTS.findIndex((project) => project.slug === slug);
  if (index < 0) throw new Error(`Unknown project: ${slug}`);
  return index;
}

export function caseTransitionDiagnosticsRequested(): boolean {
  return new URLSearchParams(window.location.search).get("diagnostics") === "case-transition";
}

export function findCaseTrigger(slug: ProjectSlug): HTMLAnchorElement | null {
  return document.querySelector<HTMLAnchorElement>(`[data-case-trigger="${slug}"]`);
}

export function projectScrollPosition(
  slug: ProjectSlug,
  resolveProjectReturnPosition: (projectIndex: number) => number | null,
): number {
  const returnPosition = resolveProjectReturnPosition(projectIndex(slug));
  if (returnPosition !== null) return Math.max(0, returnPosition);
  const project = document.querySelector<HTMLElement>(`[data-project="${slug}"]`);
  if (project === null) return 0;
  const bounds = project.getBoundingClientRect();
  const documentTop = window.scrollY + bounds.top;
  return Math.max(0, documentTop - (window.innerHeight - bounds.height) / 2);
}

