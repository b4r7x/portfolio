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
import { readDarkOrigin } from "./controller/title";
import { createCaseTransitionRequest } from "./controller/transition-request";
import { CASE_CONTROLLER_OWNER } from "./controller/view";
import type { CaseEnhancement, CaseEnhancementTargets } from "./enhancement/contract";
import type { CaseHandoffHandle } from "./handoff";
import type { CaseMediaHandle } from "./media";
import { createCaseEntry, createIndexEntry, parseHistoryState, parseRoute } from "./routing";
import type { CaseTransitionHandle } from "./transition";
import { textBounds } from "./transition/flight";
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
// Trailing quiet window for the mid-case anchor rebase: long enough to
// coalesce a drag-resize into one history write, short enough that the
// anchors are fresh before any human reaches Esc or Back.
const REBASE_QUIET_MS = 200;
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
  // Intent left by the gesture that asked for the next close, consumed by
  // close(); the restoration itself carries the modality from there.
  private quietRestoreFocus = false;
  private releaseFocusRing: (() => void) | null = null;
  private sourceTitle: HTMLElement | null = null;
  // The card title's rect read with the landing still PINNED — the only
  // truthful reverse-FLIP target: data-case-open unsticks the stage, so the
  // open measures before the attribute lands and a case→case re-anchor lifts it
  // for the read. Scroll is locked while the case is open, so this is where the
  // card sits once the close re-pins the landing on its return anchor.
  private sourceTitleRect: DOMRectReadOnly | null = null;
  private darkLanding = false;
  private returnY = 0;
  // Viewport width the open (or last rebase) measured its anchors in, and
  // whether a mid-case viewport change rebased them: every stored scroll —
  // returnY, the history entries, the reverse-FLIP rect — is a pixel offset
  // into ONE layout, and a width change (rotation, devtools, window resize)
  // replaces that layout wholesale, so the stale numbers land the close whole
  // beats away from the card (2026-08-08).
  private caseLayoutWidth = 0;
  private returnRebased = false;
  private rebaseTimer = 0;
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
        onResize: this.handleResize,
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
      // Bare global, not window.: the cleanup contract suite replays this
      // list under node, where only the shared timer globals exist.
      () => clearTimeout(this.rebaseTimer),
      () => this.releaseFocusRing?.(),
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
    // A first open returns the user to where they actually were, which is
    // deliberately not the beat landing. A case→case link has no such place —
    // the origin's anchor belongs to the origin — so the destination is
    // anchored on its own beat instead.
    const savedY = this.activeProject === null ? window.scrollY : this.projectScrollPosition(route.project);
    history.replaceState(createIndexEntry({ scrollY: savedY, focusProject: route.project }), "", indexUrl());
    history.pushState(createCaseEntry({ project: route.project, returnY: savedY, source: "pushed" }), "", buildProjectUrl(route.project));
    // detail 0 is a keyboard-activated link (Enter): keep the designed ring.
    // Pointer opens are quiet — browsers usually resolve this via modality,
    // but the programmatic title.focus() is not reliably exempt.
    this.open(route.project, savedY, trigger, false, event.detail !== 0);
  };
  private readonly handleCloseClick = (event?: MouseEvent): void => {
    const handoffState = this.handoff.inspect().state;
    if (handoffState === "committed") return;
    if (handoffState !== "idle") this.handoff.reset();
    // Pointer closes restore focus quietly: the trigger's focus ring sits
    // inside the difference-blended copy group, where it prints as an ink box
    // the landing never had. Keyboard closes (Esc, popstate re-dial) keep the
    // visible ring — event.detail is 0 for keyboard-activated clicks. Recorded
    // only once this gesture is committed to closing; a pushed entry reaches
    // close() a task later through popstate.
    this.quietRestoreFocus = event !== undefined && event.detail !== 0;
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
    // The index entry's scrollY was written in the layout the open ran in; a
    // mid-case viewport change rebases this.returnY onto the CURRENT layout,
    // and the entry cannot be rewritten from under the case — the rebased
    // anchor is the only truthful destination. The debounce below may still
    // owe a rebase when Back arrives mid-drag, so a width mismatch settles
    // the debt here, synchronously, before the close reads the anchors.
    if (this.activeProject !== null && window.innerWidth !== this.caseLayoutWidth) {
      this.rebaseReturnAnchor();
    }
    const returnY = this.returnRebased && this.activeProject !== null
      ? this.returnY
      : state?.kind === "index" ? state.scrollY : this.returnY;
    this.close(returnY, state?.kind === "index" ? state.focusProject : this.activeProject);
  };
  // The runtime rebuilds the transition geometry on every resize; the return
  // anchors additionally rebase when the WIDTH changes while a case is open.
  // Height wobbles stay exempt on purpose: the mobile URL bar collapse fires
  // resize constantly, and the svh-built stage is immune to it — rebasing
  // there would trade the user's real return spot for the beat anchor on
  // every scroll direction flip. The rebase itself rides a trailing quiet
  // window: it rewrites history, and WebKit hard-throws past ~100
  // replaceState calls per 30s — a continuous drag-resize clears that in two
  // seconds if every event pays.
  private readonly handleResize = (): void => {
    this.runtime.handleResize();
    if (this.activeProject === null || window.innerWidth === this.caseLayoutWidth) return;
    window.clearTimeout(this.rebaseTimer);
    this.rebaseTimer = window.setTimeout(this.rebaseReturnAnchor, REBASE_QUIET_MS);
  };
  private readonly rebaseReturnAnchor = (): void => {
    if (this.disposed || this.activeProject === null) return;
    if (window.innerWidth === this.caseLayoutWidth) return;
    // A live cut owns the anchors it was built from: rebasing under it
    // unhides the source title beneath a parked reverse-FLIP clone and
    // re-parks the landing mid-lift. Wait the transition out instead — the
    // popstate fallback settles the debt if a close arrives first.
    if (this.transition.inspect().timeline !== null) {
      window.clearTimeout(this.rebaseTimer);
      this.rebaseTimer = window.setTimeout(this.rebaseReturnAnchor, REBASE_QUIET_MS);
      return;
    }
    this.caseLayoutWidth = window.innerWidth;
    this.anchorReturnToProject(this.activeProject);
    this.returnRebased = true;
    const state = parseHistoryState(history.state);
    if (state?.kind === "case" && state.project === this.activeProject) {
      history.replaceState(
        createCaseEntry({ project: state.project, returnY: this.returnY, source: state.source }),
        "",
        buildProjectUrl(state.project),
      );
    }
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
    quietFocus: boolean = immediate,
  ): void {
    const project = getProject(slug);
    const token = this.beginTransaction();
    this.handoff.reset();
    this.activeProject = slug;
    this.returnY = returnY;
    this.caseLayoutWidth = window.innerWidth;
    this.returnRebased = false;
    if (!this.projectPresentation.isPrepared(slug)) {
      this.projectPresentation.render(project);
    } else {
      this.handoff.setEnabled(true);
    }
    // Both rects must be read here: data-case-open (below) applies
    // overflow:hidden to the root, which unsticks every pinned landing body
    // and displaces the card by whole beats.
    const triggerBounds = trigger?.getBoundingClientRect() ?? null;
    const sourceTitle = trigger?.querySelector<HTMLElement>("h3") ?? null;
    const sourceTitleRect = sourceTitle === null ? null : textBounds(sourceTitle);
    const darkLanding = readDarkOrigin();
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
    this.projectPresentation.setDarkOrigin(darkLanding);
    // The clear must PRECEDE the focus (2026-08-06): a close parks the case
    // title on autoAlpha 0, and an element left at visibility:hidden refuses
    // focus silently. Focusing first stranded every reopen on <body>, which
    // takes Esc and the Tab trap with it — both listen on the view.
    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    this.title.classList.toggle("case-view__title-focus-quiet", quietFocus);
    this.title.focus({ preventScroll: true });
    document.title = `${project.name} — b4r7x`;
    this.projectPresentation.attachMedia(project);
    this.caseMedia.start();
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = sourceTitle;
    this.sourceTitleRect = sourceTitleRect;
    this.darkLanding = darkLanding;
    const context = this.projectPresentation.createEnhancementContext(project, triggerBounds);
    this.enhancement.open(project, context, token);
    const request = createCaseTransitionRequest({
      elements: this.shell.elements, presentation: this.presentation, content: this.caseContent,
      reducedMotion: this.options.reducedMotion.matches, immediate, sourceTitle, sourceTitleRect, darkLanding, trigger,
      onRestoreLanding: null,
    });
    void this.transition.open(request).then((result) => {
      if (result !== "completed" || token !== this.transactionToken || this.disposed) return;
      this.motion.progress.value = 1;
      this.motion.publish();
    });
  }
  private close(returnY: number, focusProject: ProjectSlug | null): void {
    const token = this.beginTransaction();
    this.returnRebased = false;
    // Modality belongs to the gesture that asked for this close, not to the
    // controller: consume it here so a cancelled close, or a close-click that
    // handed off instead, can never leave the ring suppressed for a later
    // Back-button close a keyboard user drove.
    const quietFocus = this.quietRestoreFocus;
    this.quietRestoreFocus = false;
    if (this.activeProject === null) {
      this.restoration.restore(returnY, null, token, quietFocus);
      this.releasePageScrollLock();
      return;
    }
    this.handoff.setEnabled(false);
    const target = focusProject === null ? null : findCaseTrigger(focusProject);
    const journeyCopy = Array.from(document.querySelectorAll<HTMLElement>("main [data-journey-copy]"));
    const request = createCaseTransitionRequest({
      elements: this.shell.elements, presentation: this.presentation, content: this.caseContent,
      reducedMotion: this.options.reducedMotion.matches, immediate: false, sourceTitle: this.sourceTitle, sourceTitleRect: this.sourceTitleRect, darkLanding: this.darkLanding, trigger: null,
      onRestoreLanding: () => this.restoreLanding(returnY, token),
    });
    this.caseMedia.pause();
    void this.transition.close(request).then((result) => {
      if (result !== "completed" || token !== this.transactionToken || this.disposed) return;
      this.view.hidden = true;
      this.view.setAttribute("aria-hidden", "true");
      gsap.set(journeyCopy, { clearProps: "filter,visibility" });
      // A settled close hands the title back clean rather than parked on the
      // reverse-FLIP's autoAlpha 0; open() clears it again for the cancelled
      // close, which never reaches this block.
      gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
      this.shell.setBackgroundInert(false);
      this.enhancement.close();
      this.projectPresentation.releaseMedia();
      this.activeProject = null;
      this.caseContent.reset();
      // The reverse-FLIP clone parks on the card's restored rect — the landing
      // came back under the fully-closed hold — and leaves in the same tick
      // the real title reappears, so the swap never shows a gap.
      for (const stale of document.querySelectorAll("[data-case-title-flight]")) stale.remove();
      this.sourceTitle?.style.removeProperty("visibility");
      this.sourceTitle = null;
      this.sourceTitleRect = null;
      document.title = "b4r7x — Bartek Wojtczak";
      this.restoration.restore(returnY, target, token, quietFocus);
      this.releasePageScrollLock();
    });
  }
  private settleHandoff(slug: ProjectSlug, quietFocus: boolean): void {
    const token = this.beginTransaction();
    const project = getProject(slug);
    this.caseLayoutWidth = window.innerWidth;
    this.returnRebased = false;
    this.anchorReturnToProject(slug);
    history.replaceState(createIndexEntry({ scrollY: this.returnY, focusProject: slug }), "", indexUrl());
    history.pushState(createCaseEntry({ project: slug, returnY: this.returnY, source: "pushed" }), "", buildProjectUrl(slug));
    void settleCaseHandoff({
      elements: this.shell.elements, transition: this.transition, motion: this.motion,
      isCurrent: () => token === this.transactionToken && !this.disposed,
      onSwap: () => this.performHandoffSwap(project, slug, token, quietFocus),
    });
  }
  // Fired inside the arrival cut's fully-closed hold, and the sole owner of the
  // case swap: the blades cover the DEPARTED case, so any DOM the destination
  // paints before full cover shows in plain sight — the swap may only exist
  // behind the closed blades (user-directed 2026-08-08, fourth round). A
  // completed timeline has necessarily passed the hold, and a killed one
  // resolves "cancelled" — the settlement completion never runs without this
  // having run first.
  private performHandoffSwap(
    project: ReturnType<typeof getProject>,
    slug: ProjectSlug,
    token: number,
    quietFocus: boolean,
  ): void {
    if (token !== this.transactionToken || this.disposed) return;
    // The commit spent the outgoing surfaces — content parked at opacity 0,
    // the overlay holding --case-handoff at 1 — and reset() is what hands
    // them back. It runs HERE, under the closed blades, and ONLY here: left
    // to the settlement completion it released them after the lift (the page
    // stood empty until the blades were gone, then popped whole), and a
    // completion-time reset also aborted any next-case commit started during
    // the release — reset() bumps the module's async generation
    // (2026-08-08).
    this.handoff.reset();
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
  }
  // Background suppression is `inert` (controller/view.ts applyBackgroundInert)
  // plus CSS visibility; the case never writes pointer-events on journey copy.
  // The inline grant it used to clear here belongs to the work beat scrub,
  // which pins pointer-events on the ACTIVE beat body over a pinned-stage CSS
  // default of none and only re-grants on scroll or resize. Clearing it on the
  // way out left the beat unhittable until the next scroll, so a closed case
  // could not be reopened from its own trigger (2026-07-27). Un-inert and
  // focus; leave the grant to its owner.
  private readonly restoreProjectFocus = (target: HTMLAnchorElement, quietFocus: boolean): void => {
    const copy = target.closest<HTMLElement>("[data-journey-copy]");
    if (copy !== null) copy.inert = false;
    // The suppression is a one-shot: whichever comes first — the target losing
    // focus or any key press — hands the ring back and detaches both listeners,
    // and dispose() runs the same release so no window listener outlives the
    // controller.
    this.releaseFocusRing?.();
    if (quietFocus) {
      target.style.outline = "none";
      const restoreRing = (): void => {
        this.releaseFocusRing = null;
        target.style.removeProperty("outline");
        target.removeEventListener("blur", restoreRing);
        window.removeEventListener("keydown", restoreRing);
      };
      this.releaseFocusRing = restoreRing;
      target.addEventListener("blur", restoreRing);
      window.addEventListener("keydown", restoreRing);
    }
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
  // A case entered from another case has no card on screen to return to, and
  // the origin's anchor is not the destination's. The pinned work stage stays
  // RELEASED for as long as data-case-open holds overflow:hidden on the root,
  // so the only truthful read of the arriving card is one taken with the
  // attribute lifted and the page already parked on that card's beat — hence
  // the whole re-anchor runs in one synchronous block: the browser cannot paint
  // between these writes, so none of it shows under the open case.
  private anchorReturnToProject(slug: ProjectSlug): void {
    const root = document.documentElement;
    const caseOpen = root.dataset.caseOpen;
    const scrollBehavior = root.style.scrollBehavior;
    delete root.dataset.caseOpen;
    root.style.scrollBehavior = "auto";
    const returnY = this.projectScrollPosition(slug);
    window.scrollTo({ left: 0, top: returnY, behavior: "auto" });
    const sourceTitle = findCaseTrigger(slug)?.querySelector<HTMLElement>("h3") ?? null;
    const sourceTitleRect = sourceTitle === null ? null : textBounds(sourceTitle);
    const darkLanding = readDarkOrigin();
    if (caseOpen !== undefined) root.dataset.caseOpen = caseOpen;
    root.style.scrollBehavior = scrollBehavior;
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = sourceTitle;
    this.sourceTitleRect = sourceTitleRect;
    this.darkLanding = darkLanding;
    this.returnY = returnY;
  }
  // Called from inside the close cut's fully-closed hold, and the sole owner of
  // the attribute delete: releasing data-case-open re-pins the landing, so
  // doing it in the close's completion block showed a stripped stage for the
  // blades' whole lift. A completed timeline has necessarily passed the cut,
  // and a killed one resolves "cancelled" — the completion block never runs
  // without this having run first.
  private restoreLanding(returnY: number, token: number): void {
    if (token !== this.transactionToken || this.disposed) return;
    delete document.documentElement.dataset.caseOpen;
    this.restoration.parkAt(returnY);
  }
}
