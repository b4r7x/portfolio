import type { CaseMotion } from "../../shared/case-motion";
import { PROJECTS, type ProjectSlug } from "../../shared/projects";
import { createCaseContent, type CaseContentHandle } from "../content/controller";
import { createCaseRail, type CaseRailHandle } from "../content/rail";
import { createCaseRegistry } from "../content/registry";
import { createSystemSteps } from "../content/system-steps";
import { createCaseHandoff, type CaseHandoffHandle } from "../handoff";
import { createCaseMedia, type CaseMediaHandle } from "../media";
import { createCaseTransition, type CaseTransitionHandle } from "../transition";
import { rollbackCaseConstruction } from "./construction";
import { createCaseMotion, type CaseMotionHandle } from "./motion";
import type { CasePresentationHandle } from "./presentation";
import { getProject } from "./route";
import type { CaseViewElements } from "./view";

type CaseChildren = {
  readonly transition: CaseTransitionHandle;
  readonly content: CaseContentHandle;
  readonly handoff: CaseHandoffHandle;
  readonly media: CaseMediaHandle;
  readonly motion: CaseMotionHandle;
};

type CaseChildrenOptions = {
  readonly elements: CaseViewElements;
  readonly reducedMotion: MediaQueryList;
  readonly finePointer: MediaQueryList;
  readonly presentation: CasePresentationHandle;
  readonly readProject: () => ProjectSlug | null;
  readonly onMotion: (motion: CaseMotion) => void;
  readonly onScroll: (scrollTop: number) => void;
  readonly onTransitionUpdate: () => void;
  readonly onCommitIntent: (slug: ProjectSlug, quietFocus: boolean) => void;
};

export function createCaseChildren(options: CaseChildrenOptions): CaseChildren {
  const { elements } = options;
  let transition: CaseTransitionHandle | null = null;
  let registry: ReturnType<typeof createCaseRegistry> | null = null;
  let systemSteps: ReturnType<typeof createSystemSteps> | null = null;
  let rail: CaseRailHandle | null = null;
  let content: CaseContentHandle | null = null;
  let media: CaseMediaHandle | null = null;
  let handoff: CaseHandoffHandle | null = null;
  try {
    const motion = createCaseMotion({
      view: elements.view,
      readProject: options.readProject,
      onMotion: options.onMotion,
      onScroll: options.onScroll,
    });
    transition = createCaseTransition({
      onProgress: (progress) => {
        motion.progress.value = progress;
        options.onTransitionUpdate();
      },
    });
    transition.setReduced(options.reducedMotion.matches);
    const createdMedia = createCaseMedia({
      stage: elements.mediaStage,
      title: elements.mediaTitle,
      caption: elements.mediaCaption,
      reducedMotion: options.reducedMotion,
    });
    media = createdMedia;
    registry = createCaseRegistry({
      root: elements.registrySection,
      reducedMotion: options.reducedMotion,
      moveFocus: (target) => target.focus(),
    });
    systemSteps = createSystemSteps({
      root: elements.systemSection,
      reducedMotion: options.reducedMotion,
      moveFocus: (target) => target.focus(),
      onStepChanged: (index) => {
        createdMedia.setActiveStep(index);
        const project = getProject(options.readProject() ?? PROJECTS[0].slug);
        options.presentation.activateMediaStep(index, project.system.length);
      },
    });
    rail = createCaseRail({
      view: elements.view,
      content: elements.content,
      ticks: elements.railTicks,
      track: elements.railTrack,
      bar: elements.railBar,
      reducedMotion: options.reducedMotion,
    });
    content = createCaseContent({
      root: elements.view,
      reducedMotion: options.reducedMotion,
      registry,
      systemSteps,
      rail,
    });
    handoff = createCaseHandoff({
      view: elements.view,
      root: elements.handoffRoot,
      content: elements.content,
      status: elements.handoffStatus,
      meta: elements.meta,
      reducedMotion: options.reducedMotion,
      finePointer: options.finePointer,
      onProgress: (progress) => {
        motion.setHandoff(progress);
        motion.publish();
      },
      onCommitIntent: (toProjectIndex, quietFocus) => {
        const project = PROJECTS[toProjectIndex];
        if (project !== undefined) options.onCommitIntent(project.slug, quietFocus);
      },
    });
    return { transition, content, handoff, media, motion };
  } catch (error: unknown) {
    const ownedContent = content;
    const contentCleanups: Array<() => void> = ownedContent === null
      ? [() => registry?.dispose(), () => systemSteps?.dispose(), () => rail?.dispose()]
      : [() => ownedContent.dispose()];
    rollbackCaseConstruction(error, [
      () => options.presentation.dispose(),
      () => transition?.dispose(),
      () => media?.dispose(),
      ...contentCleanups,
      () => handoff?.dispose(),
    ]);
  }
}
