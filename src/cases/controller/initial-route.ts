import type { ProjectSlug } from "../../shared/projects";
import { createCaseEntry, createIndexEntry, parseHistoryState, parseRoute } from "../routing";
import { indexUrl } from "./route";

type CaseInitialRouteOptions = {
  readonly findTrigger: (slug: ProjectSlug) => HTMLAnchorElement | null;
  readonly projectScrollPosition: (slug: ProjectSlug) => number;
  readonly open: (slug: ProjectSlug, returnY: number) => void;
};

export function restoreInitialCaseRoute(options: CaseInitialRouteOptions): void {
  const route = parseRoute(new URL(window.location.href));
  if (route.kind === "index") {
    const current = parseHistoryState(history.state);
    if (current?.kind !== "index") {
      history.replaceState(createIndexEntry({ scrollY: window.scrollY }), "", indexUrl());
    }
    return;
  }
  const trigger = options.findTrigger(route.project);
  const returnY = trigger === null
    ? options.projectScrollPosition(route.project)
    : window.scrollY;
  history.replaceState(
    createCaseEntry({ project: route.project, returnY, source: "direct" }),
    "",
    window.location.href,
  );
  options.open(route.project, returnY);
}
