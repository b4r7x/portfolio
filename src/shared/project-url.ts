import { projects, type ProjectSlug } from "./projects";

export function projectHref(slug: ProjectSlug): string {
  return "/?project=" + slug;
}

// null means a section link. -1 is an invalid project, including duplicates.
export function readProject(url: URL): number | null {
  const slugs = url.searchParams.getAll("project");
  if (slugs.length === 0) return null;
  if (slugs.length !== 1) return -1;
  return projects.findIndex((project) => project.slug === slugs[0]);
}
