import { PROJECTS, type ProjectSlug } from "./projects";

type NavigationClick = Pick<
  MouseEvent,
  | "altKey"
  | "button"
  | "ctrlKey"
  | "defaultPrevented"
  | "metaKey"
  | "shiftKey"
>;

export function buildProjectUrl(
  project: ProjectSlug,
  source: URL = new URL(window.location.href),
): URL {
  const destination = new URL(source.href);
  destination.searchParams.set("project", project);
  destination.hash = "";
  return destination;
}

// `parseRoute` (src/cases/routing.ts) is the authority on what a URL means, but
// the scene boots before the case controller exists and has to seed its pose
// from the same reading. `searchParams.get("project")` is NOT that reading: it
// takes the first of repeated values, while a case resolves only when EXACTLY
// one `project` parameter names a catalog slug — `?project=a&project=b` is
// ambiguous and stays on the index. Every domain outside cases asks here rather
// than re-deriving the rule (2026-08-06, after the scene assembled a docked case
// pose for a duplicated parameter that opened no case).
export function deepLinkedProject(
  source: URL = new URL(window.location.href),
): ProjectSlug | null {
  const values = source.searchParams.getAll("project");
  if (values.length !== 1) return null;
  return PROJECTS.find((project) => project.slug === values[0])?.slug ?? null;
}

export function isUnmodifiedPrimaryClick(event: NavigationClick): boolean {
  return (
    event.button === 0 &&
    !event.defaultPrevented &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}
