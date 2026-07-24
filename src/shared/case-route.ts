import type { ProjectSlug } from "./projects";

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
