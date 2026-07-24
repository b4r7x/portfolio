import { PROJECTS, type ProjectSlug } from "../shared/projects";

const HISTORY_ENTRY_VERSION = 1;

type Route =
  | { readonly kind: "index" }
  | { readonly kind: "case"; readonly project: ProjectSlug };

type CaseEntrySource = "direct" | "pushed";

type IndexHistoryEntry = {
  readonly version: 1;
  readonly kind: "index";
  readonly scrollY: number;
  readonly focusProject: ProjectSlug | null;
};

type CaseHistoryEntry = {
  readonly version: 1;
  readonly kind: "case";
  readonly project: ProjectSlug;
  readonly returnY: number;
  readonly source: CaseEntrySource;
};

type HistoryEntry = IndexHistoryEntry | CaseHistoryEntry;

type CreateIndexEntryInput = {
  readonly scrollY: number;
  readonly focusProject?: ProjectSlug | null;
};

type CreateCaseEntryInput = {
  readonly project: ProjectSlug;
  readonly returnY: number;
  readonly source: CaseEntrySource;
};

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

export function createIndexEntry({
  scrollY,
  focusProject = null,
}: CreateIndexEntryInput): IndexHistoryEntry {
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
