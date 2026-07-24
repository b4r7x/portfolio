import type { ProjectSlug } from "../../shared/projects";
import type { CaseMotion } from "../../shared/case-motion";
import { projectIndex } from "./route";
import { clamp01 } from "./title";

type CaseMotionHandoff = Extract<CaseMotion, { kind: "case" }>["handoff"];

export type CaseMotionHandle = {
  readonly progress: { value: number };
  bodyScroll: number;
  isHandoffSettling: boolean;
  setHandoff(handoff: CaseMotionHandoff): void;
  resetScroll(bodyScroll: number): void;
  publish(): void;
  handleScroll(scrollTop: number, heroHeight: number): void;
};

type CaseMotionOptions = {
  readonly view: HTMLElement;
  readonly readProject: () => ProjectSlug | null;
  readonly onMotion: (motion: CaseMotion) => void;
  readonly onScroll: (scrollTop: number) => void;
};

export function createCaseMotion(options: CaseMotionOptions): CaseMotionHandle {
  const progress = { value: 0 };
  let bodyScroll = 0;
  let handoff: CaseMotionHandoff = null;
  let scrolled = false;
  let isHandoffSettling = false;

  const handle: CaseMotionHandle = {
    progress,
    get bodyScroll() { return bodyScroll; },
    set bodyScroll(value) { bodyScroll = value; },
    get isHandoffSettling() { return isHandoffSettling; },
    set isHandoffSettling(value) { isHandoffSettling = value; },
    setHandoff(next): void {
      handoff = next;
    },
    resetScroll(value): void {
      scrolled = false;
      bodyScroll = value;
      options.view.dataset.caseScrolled = "false";
      options.view.dataset.caseTerminus = "false";
    },
    publish(): void {
      const project = options.readProject();
      if (project === null) return;
      if (progress.value <= 0) {
        options.onMotion({ kind: "index" });
        return;
      }
      options.onMotion({
        kind: "case",
        projectIndex: projectIndex(project),
        progress: progress.value,
        bodyScroll,
        handoff,
      });
    },
    handleScroll(scrollTop, heroHeight): void {
      options.onScroll(scrollTop);
      if (isHandoffSettling) return;
      const nextScrolled = scrollTop > 24;
      if (nextScrolled !== scrolled) {
        scrolled = nextScrolled;
        options.view.dataset.caseScrolled = nextScrolled ? "true" : "false";
      }
      bodyScroll = clamp01(scrollTop / Math.max(1, heroHeight * 0.7));
      handle.publish();
    },
  };
  return handle;
}
