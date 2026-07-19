import { PROJECTS, type ProjectSlug } from "../shared/projects";

const HISTORY_ENTRY_VERSION = 1;

export type Route =
  | { readonly kind: "index" }
  | { readonly kind: "case"; readonly project: ProjectSlug };

type CaseEntrySource = "direct" | "pushed";

export type IndexHistoryEntry = {
  readonly version: 1;
  readonly kind: "index";
  readonly scrollY: number;
  readonly focusProject: ProjectSlug | null;
};

export type CaseHistoryEntry = {
  readonly version: 1;
  readonly kind: "case";
  readonly project: ProjectSlug;
  readonly returnY: number;
  readonly source: CaseEntrySource;
};

export type HistoryEntry = IndexHistoryEntry | CaseHistoryEntry;

export type CreateIndexEntryInput = {
  readonly scrollY: number;
  readonly focusProject?: ProjectSlug | null;
};

export type CreateCaseEntryInput = {
  readonly project: ProjectSlug;
  readonly returnY: number;
  readonly source: CaseEntrySource;
};

export type NavigationClick = Pick<
  MouseEvent,
  | "altKey"
  | "button"
  | "ctrlKey"
  | "defaultPrevented"
  | "metaKey"
  | "shiftKey"
>;

export function isProjectSlug(value: unknown): value is ProjectSlug {
  return (
    typeof value === "string" &&
    PROJECTS.some((project) => project.slug === value)
  );
}

export function parseRoute(url: URL): Route {
  const projects = url.searchParams.getAll("project");
  const project = projects[0];

  if (projects.length === 1 && isProjectSlug(project)) {
    return { kind: "case", project };
  }

  return { kind: "index" };
}

export function buildProjectUrl(
  project: ProjectSlug,
  source: URL = new URL(window.location.href),
): URL {
  const destination = new URL(source.href);
  destination.searchParams.set("project", project);
  destination.hash = "";
  return destination;
}

export function createIndexEntry({
  scrollY,
  focusProject = null,
}: CreateIndexEntryInput): IndexHistoryEntry {
  if (focusProject !== null && !isProjectSlug(focusProject)) {
    throw new TypeError("focusProject must be a known project slug or null");
  }

  return {
    version: HISTORY_ENTRY_VERSION,
    kind: "index",
    scrollY: requireScrollOffset(scrollY, "scrollY"),
    focusProject,
  };
}

export function createCaseEntry({
  project,
  returnY,
  source,
}: CreateCaseEntryInput): CaseHistoryEntry {
  if (!isProjectSlug(project)) {
    throw new TypeError("project must be a known project slug");
  }
  if (!isCaseEntrySource(source)) {
    throw new TypeError("source must be direct or pushed");
  }

  return {
    version: HISTORY_ENTRY_VERSION,
    kind: "case",
    project,
    returnY: requireScrollOffset(returnY, "returnY"),
    source,
  };
}

export function parseHistoryState(state: unknown): HistoryEntry | null {
  if (
    typeof state !== "object" ||
    state === null ||
    Array.isArray(state) ||
    !("version" in state) ||
    state.version !== HISTORY_ENTRY_VERSION ||
    !("kind" in state)
  ) {
    return null;
  }

  if (state.kind === "index") {
    if (
      !("scrollY" in state) ||
      !isScrollOffset(state.scrollY) ||
      !("focusProject" in state) ||
      !isNullableProjectSlug(state.focusProject)
    ) {
      return null;
    }

    return {
      version: HISTORY_ENTRY_VERSION,
      kind: "index",
      scrollY: state.scrollY,
      focusProject: state.focusProject,
    };
  }

  if (state.kind === "case") {
    if (
      !("project" in state) ||
      !isProjectSlug(state.project) ||
      !("returnY" in state) ||
      !isScrollOffset(state.returnY) ||
      !("source" in state) ||
      !isCaseEntrySource(state.source)
    ) {
      return null;
    }

    return {
      version: HISTORY_ENTRY_VERSION,
      kind: "case",
      project: state.project,
      returnY: state.returnY,
      source: state.source,
    };
  }

  return null;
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

function isCaseEntrySource(value: unknown): value is CaseEntrySource {
  return value === "direct" || value === "pushed";
}

function isNullableProjectSlug(
  value: unknown,
): value is ProjectSlug | null {
  return value === null || isProjectSlug(value);
}

function isScrollOffset(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isFinite(value) && value >= 0
  );
}

function requireScrollOffset(value: number, name: string): number {
  if (!isScrollOffset(value)) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }

  return value;
}
