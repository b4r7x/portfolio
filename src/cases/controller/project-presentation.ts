import { PROJECTS, type ProjectSlug } from "../../shared/projects";
import type { CaseContentHandle } from "../content/controller";
import type { CaseEnhancementOpenContext } from "../enhancement/contract";
import type { CaseHandoffHandle } from "../handoff";
import type { CaseMediaHandle } from "../media";
import { textBounds } from "../transition/flight";
import { measureEnhancementViewport } from "./enhancement";
import type { CasePresentationHandle } from "./presentation";
import { projectIndex } from "./route";
import type { CaseShellHandle } from "./shell";

export type CaseProjectPresentationHandle = {
  isPrepared(slug: ProjectSlug): boolean;
  render(project: Project): void;
  attachMedia(project: Project): void;
  releaseMedia(): void;
  setDarkOrigin(value: boolean): void;
  createEnhancementContext(
    project: Project,
    triggerBounds: DOMRectReadOnly | null,
  ): CaseEnhancementOpenContext;
  readTargetCentre(): { x: number; y: number };
};

type Project = (typeof PROJECTS)[number];

type CaseProjectPresentationOptions = {
  readonly shell: CaseShellHandle;
  readonly content: CaseContentHandle;
  readonly handoff: CaseHandoffHandle;
  readonly media: CaseMediaHandle;
  readonly presentation: CasePresentationHandle;
};

export function createCaseProjectPresentation(
  options: CaseProjectPresentationOptions,
): CaseProjectPresentationHandle {
  const { elements } = options.shell;
  let prepared: ProjectSlug | null = null;
  let darkOrigin = false;
  let targetCentre = { x: 0, y: 0 };

  const configureHandoff = (project: Project): void => {
    const currentIndex = projectIndex(project.slug);
    const nextIndex = (currentIndex + 1) % PROJECTS.length;
    const nextProject = PROJECTS[nextIndex];
    if (nextProject === undefined) return;
    options.handoff.setProject(
      { project, projectIndex: currentIndex },
      { project: nextProject, projectIndex: nextIndex },
    );
    options.handoff.setEnabled(true);
  };

  return {
    isPrepared(slug): boolean {
      return prepared === slug;
    },
    render(project): void {
      options.presentation.stopTransientMotion();
      options.media.release();
      options.content.render(project);
      options.shell.render(project);
      options.presentation.renderTitle(project.name);
      configureHandoff(project);
      prepared = project.slug;
    },
    attachMedia(project): void {
      options.media.render(project);
      options.media.setActiveStep(0);
      options.presentation.activateMediaStep(0, project.system.length);
    },
    releaseMedia(): void {
      options.presentation.stopTransientMotion();
      options.media.release();
      prepared = null;
    },
    setDarkOrigin(value): void {
      darkOrigin = value;
    },
    createEnhancementContext(project, triggerBounds): CaseEnhancementOpenContext {
      const titleBounds = textBounds(elements.title);
      targetCentre = {
        x: titleBounds.left + titleBounds.width / 2,
        y: titleBounds.top + titleBounds.height / 2,
      };
      const origin = triggerBounds === null
        ? null
        : {
            x: triggerBounds.left + triggerBounds.width / 2,
            y: triggerBounds.top + triggerBounds.height / 2,
          };
      return {
        project,
        origin,
        darkOrigin,
        titlePath: { from: targetCentre, to: targetCentre },
        viewport: measureEnhancementViewport(elements.view, elements.figFrame),
        scrollTop: 0,
      };
    },
    readTargetCentre(): { x: number; y: number } {
      return targetCentre;
    },
  };
}
