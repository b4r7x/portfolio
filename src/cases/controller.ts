import { gsap } from "gsap";
import type { CaseMotion } from "../shared/case-motion";
import { buildProjectUrl, isUnmodifiedPrimaryClick } from "../shared/case-route";
import type { ProjectSlug } from "../shared/projects";
import { createCaseChildren } from "./controller/children";
import { completeCaseCleanup, rollbackCaseConstruction } from "./controller/construction";
import { installCaseDiagnostics } from "./controller/diagnostics";
import { createCaseEnhancementLifecycle, type CaseEnhancementLifecycleHandle } from "./controller/enhancement-lifecycle";
import { settleCaseHandoff } from "./controller/handoff-settlement";
import { restoreInitialCaseRoute } from "./controller/initial-route";
import { createCaseInput, type CaseInputHandle } from "./controller/input";
import { createCaseControllerListeners, type CaseControllerListenersHandle } from "./controller/listeners";
import { createCaseLocationRestoration, type CaseLocationRestorationHandle } from "./controller/location-restoration";
import type { CaseMotionHandle } from "./controller/motion";
import { createCasePresentation, type CasePresentationHandle } from "./controller/presentation";
import { createCaseProjectPresentation, type CaseProjectPresentationHandle } from "./controller/project-presentation";
import { findCaseTrigger, getProject, indexUrl, projectScrollPosition } from "./controller/route";
import { createCaseRuntime, type CaseRuntimeHandle } from "./controller/runtime";
import { createCaseShell } from "./controller/shell";
import { readDarkOrigin, textBounds } from "./controller/title";
import { createCaseTransitionRequest } from "./controller/transition-request";
import { CASE_CONTROLLER_OWNER } from "./controller/view";
import type { CaseEnhancement, CaseEnhancementTargets } from "./enhancement/contract";
import type { CaseHandoffHandle } from "./handoff";
import type { CaseMediaHandle } from "./media";
import { createCaseEntry, createIndexEntry, parseHistoryState, parseRoute } from "./routing";
import type { CaseTransitionHandle } from "./transition";
export type CasePageCapabilities = {
  readonly pausePageScroll: () => void;
  readonly resumePageScroll: () => void;
  readonly resolveProjectReturnPosition: (projectIndex: number) => number | null;
};
export type CaseControllerOptions = CasePageCapabilities & {
  readonly reducedMotion: MediaQueryList;
  readonly onMotion: (motion: CaseMotion) => void;
  readonly loadEnhancement: (targets: CaseEnhancementTargets) => Promise<CaseEnhancement>;
};
export class CaseController {
  private readonly shell = createCaseShell({ document });
  private readonly view = this.shell.elements.view;
  private readonly title = this.shell.elements.title;
  private readonly finePointer = window.matchMedia("(pointer: fine)");
  private readonly documentTitleBaseline = document.title;
  private readonly scrollRestorationBaseline = history.scrollRestoration;
  private readonly transition: CaseTransitionHandle;
  private readonly caseContent: ReturnType<typeof createCaseChildren>["content"];
  private readonly handoff: CaseHandoffHandle;
  private readonly caseMedia: CaseMediaHandle;
  private readonly presentation: CasePresentationHandle;
  private readonly input: CaseInputHandle;
  private readonly motion: CaseMotionHandle;
  private readonly projectPresentation: CaseProjectPresentationHandle;
  private readonly enhancement: CaseEnhancementLifecycleHandle;
  private readonly runtime: CaseRuntimeHandle;
  private readonly restoration: CaseLocationRestorationHandle;
  private readonly listeners: CaseControllerListenersHandle;
  private activeProject: ProjectSlug | null = null;
  private sourceTitle: HTMLElement | null = null;
  private returnY = 0;
  private transactionToken = 0;
  private pageScrollPaused = false;
  private disposed = false;
  constructor(private readonly options: CaseControllerOptions) {
    let childrenReady = false;
    let enhancement: CaseEnhancementLifecycleHandle | null = null;
    let restoration: CaseLocationRestorationHandle | null = null;
    let runtime: CaseRuntimeHandle | null = null;
    let input: CaseInputHandle | null = null;
    let listeners: CaseControllerListenersHandle | null = null;
    try {
      const presentation = createCasePresentation({
        title: this.title,
        meta: this.shell.elements.meta,
        mediaStage: this.shell.elements.mediaStage,
        reducedMotion: options.reducedMotion,
        finePointer: this.finePointer,
      });
      const children = createCaseChildren({
        elements: this.shell.elements,
        reducedMotion: options.reducedMotion,
        finePointer: this.finePointer,
        presentation,
        readProject: () => this.activeProject,
        onMotion: options.onMotion,
        onScroll: (scrollTop) => enhancement?.setScrollTop(scrollTop),
        onTransitionUpdate: () => runtime?.handleTransitionUpdate(),
        onCommitIntent: (slug, quietFocus) => this.settleHandoff(slug, quietFocus),
      });
      this.transition = children.transition;
      this.caseContent = children.content;
      this.caseMedia = children.media;
      this.handoff = children.handoff;
      this.presentation = presentation;
      this.motion = children.motion;
      childrenReady = true;
      this.projectPresentation = createCaseProjectPresentation({
        shell: this.shell,
        content: this.caseContent,
        handoff: this.handoff,
        media: this.caseMedia,
        presentation: this.presentation,
      });
      enhancement = createCaseEnhancementLifecycle({
        elements: this.shell.elements,
        finePointer: this.finePointer,
        load: options.loadEnhancement,
        isCurrent: (project, token) => !this.disposed
          && token === this.transactionToken && this.activeProject === project.slug,
        readReduced: () => options.reducedMotion.matches,
        readScrollTop: () => this.view.scrollTop,
        readTransitionProgress: () => this.motion.progress.value,
      });
      this.enhancement = enhancement;
      restoration = createCaseLocationRestoration({
        isCurrent: (token) => token === this.transactionToken && !this.disposed,
        onReadyToFocus: this.restoreProjectFocus,
      });
      this.restoration = restoration;
      runtime = createCaseRuntime({
        view: this.view,
        hero: this.shell.elements.hero,
        figFrame: this.shell.elements.figFrame,
        reducedMotion: options.reducedMotion,
        transition: this.transition,
        content: this.caseContent,
        media: this.caseMedia,
        handoff: this.handoff,
        enhancement,
        presentation: this.presentation,
        motion: this.motion,
        isCaseActive: () => this.activeProject !== null,
      });
      this.runtime = runtime;
      input = createCaseInput({
        view: this.view,
        handoff: this.handoff,
        prePopulate: (slug) => this.prePopulate(slug),
        close: this.handleCloseClick,
      });
      this.input = input;
      listeners = createCaseControllerListeners({
        view: this.view,
        closeButton: this.shell.elements.closeButton,
        reducedMotion: options.reducedMotion,
        onDocumentClick: this.handleDocumentClick,
        onPopState: this.handlePopState,
        onResize: this.runtime.handleResize,
        onReducedMotionChange: this.runtime.handleReducedMotionChange,
        onCloseClick: this.handleCloseClick,
        onDialogKeydown: this.input.handleDialogKeydown,
        onViewScroll: this.runtime.handleViewScroll,
        onTriggerIntent: this.input.handleTriggerIntent,
        onTriggerIntentEnd: this.input.handleTriggerIntentEnd,
        onFontsReady: () => this.presentation.restampTitle(),
        installDiagnostics: () => installCaseDiagnostics({
          handoff: this.handoff,
          transition: this.transition,
          title: this.title,
          readTargetCentre: () => this.projectPresentation.readTargetCentre(),
          readEnhancement: () => this.enhancement.read(),
        }),
      });
      this.listeners = listeners;
      Reflect.set(this.view, CASE_CONTROLLER_OWNER, this);
    } catch (error: unknown) {
      rollbackCaseConstruction(error, [
        () => this.shell.dispose(),
        ...(childrenReady ? [
          () => this.presentation.dispose(),
          () => this.transition.dispose(),
          () => this.caseMedia.dispose(),
          () => this.caseContent.dispose(),
          () => this.handoff.dispose(),
        ] : []),
        () => enhancement?.dispose(),
        () => restoration?.dispose(),
        () => input?.dispose(),
        () => listeners?.dispose(),
      ]);
    }
  }
  start(): void {
    history.scrollRestoration = "manual";
    this.listeners.start();
    restoreInitialCaseRoute({
      findTrigger: (slug) => findCaseTrigger(slug),
      projectScrollPosition: (slug) => this.projectScrollPosition(slug),
      open: (slug, returnY) => this.open(slug, returnY, null, true),
    });
  }
  setSceneAvailable(value: boolean): void { this.handoff.setSceneAvailable(value); }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.transactionToken += 1;
    this.sourceTitle = null;
    const ownsView = Reflect.get(this.view, CASE_CONTROLLER_OWNER) === this;
    completeCaseCleanup([
      () => this.restoration.dispose(),
      () => this.transition.dispose(),
      () => this.listeners.dispose(),
      () => this.input.dispose(),
      () => this.enhancement.dispose(),
      () => this.handoff.dispose(),
      () => this.presentation.dispose(),
      () => this.caseMedia.dispose(),
      () => this.caseContent.dispose(),
      () => this.releasePageScrollLock(),
      () => this.shell.dispose(),
      () => { if (ownsView) history.scrollRestoration = this.scrollRestorationBaseline; },
      () => { if (ownsView) Reflect.deleteProperty(this.view, CASE_CONTROLLER_OWNER); },
      () => { if (ownsView) this.view.hidden = true; },
      () => { if (ownsView) this.view.setAttribute("aria-hidden", "true"); },
      () => { if (ownsView) delete this.view.dataset.caseScrolled; },
      () => { if (ownsView) delete this.view.dataset.caseTerminus; },
      () => { if (ownsView) delete document.documentElement.dataset.caseOpen; },
      () => { if (ownsView) document.title = this.documentTitleBaseline; },
    ]);
  }
  private readonly handleDocumentClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event) || !(event.target instanceof Element)) return;
    const trigger = event.target.closest<HTMLAnchorElement>("[data-case-trigger], [data-case-label-trigger]");
    if (trigger === null) return;
    const slug = trigger.dataset.caseTrigger ?? trigger.dataset.caseLabelTrigger;
    const route = parseRoute(new URL(trigger.href));
    if (route.kind !== "case" || route.project !== slug) return;
    if (trigger.classList.contains("case-view__next-link")
      && this.activeProject !== null && !this.view.hidden) {
      if (this.options.reducedMotion.matches) return;
      this.handoff.commit(event.detail !== 0);
      if (this.handoff.inspect().state === "committed") {
        event.preventDefault();
        return;
      }
    }
    event.preventDefault();
    const savedY = this.activeProject === null ? window.scrollY : this.returnY;
    history.replaceState(createIndexEntry({ scrollY: savedY, focusProject: route.project }), "", indexUrl());
    history.pushState(createCaseEntry({ project: route.project, returnY: savedY, source: "pushed" }), "", buildProjectUrl(route.project));
    this.open(route.project, savedY, trigger, false);
  };
  private readonly handleCloseClick = (): void => {
    const handoffState = this.handoff.inspect().state;
    if (handoffState === "committed") return;
    if (handoffState !== "idle") this.handoff.reset();
    const state = parseHistoryState(history.state);
    if (state?.kind === "case" && state.source === "pushed") {
      history.back();
      return;
    }
    const project = this.activeProject;
    const destinationY = project === null ? this.returnY : this.projectScrollPosition(project);
    history.replaceState(createIndexEntry({ scrollY: destinationY, focusProject: project }), "", indexUrl());
    this.close(destinationY, project);
  };
  private readonly handlePopState = (): void => {
    const route = parseRoute(new URL(window.location.href));
    const state = parseHistoryState(history.state);
    if (route.kind === "case") {
      const returnY = state?.kind === "case" ? state.returnY : this.projectScrollPosition(route.project);
      this.open(route.project, returnY, findCaseTrigger(route.project), false);
      return;
    }
    this.close(state?.kind === "index" ? state.scrollY : this.returnY, state?.kind === "index" ? state.focusProject : this.activeProject);
  };
  private prePopulate(slug: ProjectSlug): void {
    if (this.activeProject !== null || !this.view.hidden
      || this.projectPresentation.isPrepared(slug)) return;
    const project = getProject(slug);
    this.projectPresentation.render(project);
  }
  private open(
    slug: ProjectSlug,
    returnY: number,
    trigger: HTMLAnchorElement | null,
    immediate: boolean,
  ): void {
    const project = getProject(slug);
    const token = this.beginTransaction();
    this.handoff.reset();
    this.activeProject = slug;
    this.returnY = returnY;
    if (!this.projectPresentation.isPrepared(slug)) {
      this.projectPresentation.render(project);
    } else {
      this.handoff.setEnabled(true);
    }
    const triggerBounds = trigger?.getBoundingClientRect() ?? null;
    this.view.hidden = false;
    this.view.setAttribute("aria-hidden", "false");
    this.caseContent.render(project);
    this.view.scrollTop = 0;
    this.motion.resetScroll(0);
    document.documentElement.dataset.caseOpen = "true";
    if (!this.pageScrollPaused) {
      this.pageScrollPaused = true;
      this.options.pausePageScroll();
    }
    this.shell.setBackgroundInert(true);
    this.projectPresentation.setDarkOrigin(readDarkOrigin());
    this.title.classList.toggle("case-view__title-focus-quiet", immediate);
    this.title.focus({ preventScroll: true });
    document.title = `${project.name} — b4r7x`;
    this.projectPresentation.attachMedia(project);
    this.caseMedia.start();
    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    const sourceTitle = trigger?.querySelector<HTMLElement>("h3") ?? null;
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = sourceTitle;
    const context = this.projectPresentation.createEnhancementContext(project, triggerBounds);
    this.enhancement.open(project, context, token);
    const request = createCaseTransitionRequest({
      elements: this.shell.elements, presentation: this.presentation,
      reducedMotion: this.options.reducedMotion.matches, anchorRect: triggerBounds, immediate, sourceTitle, trigger,
    });
    void this.transition.open(request).then((result) => {
      if (result !== "completed" || token !== this.transactionToken || this.disposed) return;
      this.motion.progress.value = 1;
      this.motion.publish();
    });
  }
  private close(returnY: number, focusProject: ProjectSlug | null): void {
    const token = this.beginTransaction();
    if (this.activeProject === null) {
      this.restoration.restore(returnY, null, token);
      this.releasePageScrollLock();
      return;
    }
    this.handoff.setEnabled(false);
    const target = focusProject === null ? null : findCaseTrigger(focusProject);
    const journeyCopy = Array.from(document.querySelectorAll<HTMLElement>("main [data-journey-copy]"));
    const request = createCaseTransitionRequest({
      elements: this.shell.elements, presentation: this.presentation,
      reducedMotion: this.options.reducedMotion.matches, anchorRect: null, immediate: false, sourceTitle: this.sourceTitle, trigger: null,
    });
    this.caseMedia.pause();
    void this.transition.close(request).then((result) => {
      if (result !== "completed" || token !== this.transactionToken || this.disposed) return;
      this.view.hidden = true;
      this.view.setAttribute("aria-hidden", "true");
      delete document.documentElement.dataset.caseOpen;
      gsap.set(journeyCopy, { clearProps: "filter,visibility" });
      this.shell.setBackgroundInert(false);
      this.enhancement.close();
      this.projectPresentation.releaseMedia();
      this.activeProject = null;
      this.caseContent.reset();
      this.sourceTitle?.style.removeProperty("visibility");
      this.sourceTitle = null;
      document.title = "b4r7x — Bartek Wojtczak";
      this.restoration.restore(returnY, target, token);
      this.releasePageScrollLock();
    });
  }
  private settleHandoff(slug: ProjectSlug, quietFocus: boolean): void {
    const token = this.beginTransaction();
    const project = getProject(slug);
    history.replaceState(createIndexEntry({ scrollY: this.returnY, focusProject: slug }), "", indexUrl());
    history.pushState(createCaseEntry({ project: slug, returnY: this.returnY, source: "pushed" }), "", buildProjectUrl(slug));
    const nameElement = this.shell.elements.actions.querySelector<HTMLElement>(".case-view__next-name");
    const sourceBounds = nameElement === null ? null : textBounds(nameElement);
    this.enhancement.close();
    this.activeProject = slug;
    this.projectPresentation.render(project);
    this.projectPresentation.attachMedia(project);
    this.caseMedia.start();
    document.title = `${project.name} — b4r7x`;
    this.view.scrollTop = 0;
    this.motion.resetScroll(this.motion.bodyScroll);
    this.title.classList.toggle("case-view__title-focus-quiet", quietFocus);
    this.title.focus({ preventScroll: true });
    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    const context = this.projectPresentation.createEnhancementContext(project, null);
    this.enhancement.open(project, context, token);
    void settleCaseHandoff({
      elements: this.shell.elements, handoff: this.handoff, transition: this.transition,
      motion: this.motion, sourceTitleRect: sourceBounds, isCurrent: () => token === this.transactionToken && !this.disposed,
    });
  }
  // Background suppression is `inert` (controller/view.ts applyBackgroundInert)
  // plus CSS visibility; the case never writes pointer-events on journey copy.
  // The inline grant it used to clear here belongs to the work beat scrub,
  // which pins pointer-events on the ACTIVE beat body over a pinned-stage CSS
  // default of none and only re-grants on scroll or resize. Clearing it on the
  // way out left the beat unhittable until the next scroll, so a closed case
  // could not be reopened from its own trigger (2026-07-27). Un-inert and
  // focus; leave the grant to its owner.
  private readonly restoreProjectFocus = (target: HTMLAnchorElement): void => {
    const copy = target.closest<HTMLElement>("[data-journey-copy]");
    if (copy !== null) copy.inert = false;
    target.focus({ preventScroll: true });
  };
  private releasePageScrollLock(): void {
    if (!this.pageScrollPaused) return;
    this.pageScrollPaused = false;
    this.options.resumePageScroll();
  }
  private beginTransaction(): number {
    this.transactionToken += 1;
    this.restoration.cancel();
    this.transition.cancel();
    return this.transactionToken;
  }
  private projectScrollPosition(slug: ProjectSlug): number {
    return projectScrollPosition(slug, this.options.resolveProjectReturnPosition);
  }
}
