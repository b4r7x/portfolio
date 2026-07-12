import { gsap } from "gsap";
import {
  PROJECTS,
  type PortfolioProject,
  type ProjectSlug,
} from "./data";
import {
  buildProjectUrl,
  createCaseEntry,
  createIndexEntry,
  isUnmodifiedPrimaryClick,
  parseHistoryState,
  parseRoute,
} from "./case-routing";

type CaseMotion = {
  readonly projectIndex: number;
  readonly progress: number;
};

type CaseControllerOptions = {
  readonly reducedMotion: MediaQueryList;
  readonly onMotion: (motion: CaseMotion) => void;
};

type BackgroundInertState = {
  readonly main: boolean;
  readonly footer: boolean;
  readonly header: boolean;
  readonly skipLink: boolean;
};

type Project = PortfolioProject;

const CASE_REVEAL_SELECTOR = ".case-view__reveal:not([data-case-close])";

function requiredElement<T extends HTMLElement>(
  id: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Missing element: #${id}`);
  return element;
}

function requiredDescendant<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing element: ${selector}`);
  return element;
}

function getProject(slug: ProjectSlug): Project {
  const project = PROJECTS.find((candidate) => candidate.slug === slug);
  if (project === undefined) throw new Error(`Unknown project: ${slug}`);
  return project;
}

function projectIndex(slug: ProjectSlug): number {
  const index = PROJECTS.findIndex((project) => project.slug === slug);
  if (index < 0) throw new Error(`Unknown project: ${slug}`);
  return index;
}

function indexUrl(): URL {
  const url = new URL(window.location.href);
  url.searchParams.delete("project");
  return url;
}

export class CaseController {
  private readonly view = requiredElement("case-view", HTMLElement);
  private readonly curtain = requiredDescendant(this.view, ".case-view__curtain", HTMLElement);
  private readonly curtainGlyphs = requiredDescendant(
    this.curtain,
    "[data-case-curtain-glyphs]",
    HTMLPreElement,
  );
  private readonly curtainScan = requiredDescendant(
    this.curtain,
    ".case-view__curtain-scan",
    HTMLElement,
  );
  private readonly content = requiredDescendant(this.view, ".case-view__content", HTMLElement);
  private readonly closeButton = requiredDescendant(this.view, "[data-case-close]", HTMLButtonElement);
  private readonly title = requiredElement("case-title", HTMLHeadingElement);
  private readonly meta = requiredElement("case-meta", HTMLElement);
  private readonly intro = requiredElement("case-intro", HTMLElement);
  private readonly facts = requiredElement("case-facts", HTMLElement);
  private readonly mediaStage = requiredElement("case-media-stage", HTMLElement);
  private readonly mediaCaption = requiredElement("case-media-caption", HTMLElement);
  private readonly steps = requiredElement("case-steps", HTMLElement);
  private readonly stepPanel = requiredElement("case-step-panel", HTMLElement);
  private readonly stepPosition = requiredElement("case-step-position", HTMLElement);
  private readonly stepTitle = requiredElement("case-step-title", HTMLElement);
  private readonly stepDetail = requiredElement("case-step-detail", HTMLElement);
  private readonly decisions = requiredElement("case-decisions", HTMLElement);
  private readonly limits = requiredElement("case-limits", HTMLElement);
  private readonly actions = requiredElement("case-actions", HTMLElement);
  private readonly pageMain = requiredDescendant(document, "main", HTMLElement);
  private readonly pageFooter = requiredDescendant(document, ".site-footer", HTMLElement);
  private readonly pageHeader = requiredDescendant(document, ".site-header", HTMLElement);
  private readonly skipLink = requiredDescendant(document, ".skip-link", HTMLElement);
  private readonly progress = { value: 0 };
  private activeProject: ProjectSlug | null = null;
  private returnY = 0;
  private timeline: gsap.core.Timeline | null = null;
  private activeVideo: HTMLVideoElement | null = null;
  private sourceTitle: HTMLElement | null = null;
  private backgroundInertState: BackgroundInertState | null = null;

  constructor(private readonly options: CaseControllerOptions) {}

  start(): void {
    history.scrollRestoration = "manual";
    document.addEventListener("click", this.handleDocumentClick);
    window.addEventListener("popstate", this.handlePopState);
    this.closeButton.addEventListener("click", this.handleCloseClick);
    this.view.addEventListener("keydown", this.handleDialogKeydown);
    this.steps.addEventListener("click", this.handleStepClick);
    this.steps.addEventListener("keydown", this.handleStepKeydown);

    const route = parseRoute(new URL(window.location.href));
    if (route.kind === "index") {
      const current = parseHistoryState(history.state);
      if (current?.kind !== "index") {
        history.replaceState(createIndexEntry({ scrollY: window.scrollY }), "", indexUrl());
      }
      return;
    }

    const trigger = this.findTrigger(route.project);
    const targetY = trigger === null
      ? this.projectScrollPosition(route.project)
      : window.scrollY;
    const state = createCaseEntry({
      project: route.project,
      returnY: targetY,
      source: "direct",
    });
    history.replaceState(state, "", window.location.href);
    this.open(route.project, targetY, null, true);
  }

  dispose(): void {
    this.timeline?.kill();
    document.removeEventListener("click", this.handleDocumentClick);
    window.removeEventListener("popstate", this.handlePopState);
    this.closeButton.removeEventListener("click", this.handleCloseClick);
    this.view.removeEventListener("keydown", this.handleDialogKeydown);
    this.steps.removeEventListener("click", this.handleStepClick);
    this.steps.removeEventListener("keydown", this.handleStepKeydown);
    this.releaseMedia();
    this.setBackgroundInert(false);
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = null;
  }

  private readonly handleDocumentClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLAnchorElement>("[data-case-trigger]");
    if (trigger === null) return;
    const slug = trigger.dataset.caseTrigger;
    const route = parseRoute(new URL(trigger.href));
    if (route.kind !== "case" || route.project !== slug) return;

    event.preventDefault();
    const savedY = window.scrollY;
    history.replaceState(
      createIndexEntry({ scrollY: savedY, focusProject: route.project }),
      "",
      indexUrl(),
    );
    history.pushState(
      createCaseEntry({ project: route.project, returnY: savedY, source: "pushed" }),
      "",
      buildProjectUrl(route.project),
    );
    this.open(route.project, savedY, trigger, false);
  };

  private readonly handleCloseClick = (): void => {
    const state = parseHistoryState(history.state);
    if (state?.kind === "case" && state.source === "pushed") {
      history.back();
      return;
    }

    const project = this.activeProject;
    const destinationY = project === null ? this.returnY : this.projectScrollPosition(project);
    history.replaceState(
      createIndexEntry({ scrollY: destinationY, focusProject: project }),
      "",
      indexUrl(),
    );
    this.close(destinationY, project);
  };

  private readonly handlePopState = (): void => {
    const route = parseRoute(new URL(window.location.href));
    const state = parseHistoryState(history.state);
    if (route.kind === "case") {
      const returnY = state?.kind === "case"
        ? state.returnY
        : this.projectScrollPosition(route.project);
      this.open(route.project, returnY, this.findTrigger(route.project), false);
      return;
    }

    const returnY = state?.kind === "index" ? state.scrollY : this.returnY;
    const focusProject = state?.kind === "index" ? state.focusProject : this.activeProject;
    this.close(returnY, focusProject);
  };

  private readonly handleDialogKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      this.handleCloseClick();
      return;
    }
    if (event.key !== "Tab") return;

    const focusable = Array.from(
      this.view.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    ).filter((element) => element.getClientRects().length > 0 && !element.inert);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (first === undefined || last === undefined) return;
    const active = document.activeElement;

    if (event.shiftKey && (active === first || !this.view.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !this.view.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  private readonly handleStepClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>("[data-case-step]");
    if (button === null) return;
    const index = Number(button.dataset.caseStep);
    if (!Number.isInteger(index)) return;
    this.activateStep(index, false);
  };

  private readonly handleStepKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || target.dataset.caseStep === undefined) return;
    const buttons = Array.from(this.steps.querySelectorAll<HTMLButtonElement>("[data-case-step]"));
    if (buttons.length === 0) return;
    const current = buttons.indexOf(target);
    let next = current;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % buttons.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else return;

    event.preventDefault();
    buttons[next]?.focus();
    this.activateStep(next, false);
  };

  private open(
    slug: ProjectSlug,
    returnY: number,
    trigger: HTMLAnchorElement | null,
    immediate: boolean,
  ): void {
    const project = getProject(slug);
    this.timeline?.kill();
    this.activeProject = slug;
    this.returnY = returnY;
    this.populate(project);
    this.setCurtainOrigin(trigger?.getBoundingClientRect() ?? null);
    this.view.hidden = false;
    this.view.setAttribute("aria-hidden", "false");
    this.view.scrollTop = 0;
    document.documentElement.dataset.caseOpen = "true";
    this.setBackgroundInert(true);
    this.closeButton.focus({ preventScroll: true });
    document.title = `${project.name} — b4r7x`;
    this.startMedia();

    const duration = this.options.reducedMotion.matches || immediate ? 0 : 1.25;
    gsap.set(this.title, { clearProps: "transform,opacity,visibility" });
    const sourceTitle = trigger?.querySelector<HTMLElement>("h3") ?? null;
    this.sourceTitle?.style.removeProperty("visibility");
    this.sourceTitle = sourceTitle;
    const titleStart = this.titleTransform(sourceTitle);
    this.sourceTitle?.style.setProperty("visibility", "hidden");
    const copy = this.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR);
    gsap.set(this.curtain, { autoAlpha: 1, "--curtain-spectrum": 0 });
    this.timeline = gsap.timeline({
      defaults: { overwrite: "auto" },
    });
    this.timeline
      .to(this.curtain, {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: duration * 0.54,
        ease: "power4.inOut",
      }, 0)
      .fromTo(this.curtainGlyphs, {
        autoAlpha: 0,
        y: "5vh",
        scale: 1.045,
        letterSpacing: "0.5em",
      }, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        letterSpacing: "0.16em",
        duration: duration * 0.62,
        ease: "power3.out",
      }, duration * 0.08)
      .fromTo(this.curtainScan, {
        autoAlpha: 0,
        left: "14%",
        scaleY: 0.2,
      }, {
        autoAlpha: 0.72,
        left: "86%",
        scaleY: 1,
        duration: duration * 0.58,
        ease: "power2.inOut",
      }, duration * 0.1)
      .to(this.curtain, {
        "--curtain-spectrum": 1,
        duration: duration * 0.34,
        ease: "power2.out",
      }, duration * 0.18)
      .to([this.curtainGlyphs, this.curtainScan], {
        autoAlpha: 0,
        duration: duration * 0.22,
        ease: "power2.in",
      }, duration * 0.62)
      .to(this.curtain, {
        autoAlpha: 0,
        duration: duration * 0.28,
        ease: "power2.inOut",
      }, duration * 0.7)
      .to(this.progress, {
        value: 1,
        duration,
        ease: "expo.inOut",
        onUpdate: this.emitMotion,
      }, 0)
      .fromTo(this.title, {
        ...titleStart,
        autoAlpha: immediate ? 0 : 0.35,
        transformOrigin: "0 0",
      }, {
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        autoAlpha: 1,
        duration: duration * 0.72,
        ease: "expo.inOut",
      }, duration * 0.08)
      .fromTo(copy, {
        autoAlpha: 0,
        y: this.options.reducedMotion.matches ? 0 : 24,
      }, {
        autoAlpha: 1,
        y: 0,
        duration: duration * 0.45,
        stagger: duration * 0.035,
        ease: "power3.out",
      }, duration * 0.38);
  }

  private close(returnY: number, focusProject: ProjectSlug | null): void {
    if (this.activeProject === null) {
      this.restoreLocation(returnY, null);
      return;
    }

    this.timeline?.kill();
    this.activeVideo?.pause();
    const duration = this.options.reducedMotion.matches ? 0 : 0.92;
    const target = focusProject === null ? null : this.findTrigger(focusProject);
    const animationTarget = target !== null && this.isInViewport(target) ? target : null;
    const inset = this.insetFor(animationTarget?.getBoundingClientRect() ?? null);
    const targetTitle = animationTarget?.querySelector<HTMLElement>("h3") ?? null;
    const titleEnd = this.titleTransform(targetTitle);
    const copy = this.content.querySelectorAll<HTMLElement>(CASE_REVEAL_SELECTOR);
    gsap.set(this.curtain, {
      autoAlpha: 0,
      clipPath: "inset(0% 0% 0% 0%)",
      "--curtain-spectrum": 1,
    });
    this.timeline = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: () => {
        this.view.hidden = true;
        this.view.setAttribute("aria-hidden", "true");
        delete document.documentElement.dataset.caseOpen;
        this.setBackgroundInert(false);
        this.releaseMedia();
        this.activeProject = null;
        this.sourceTitle?.style.removeProperty("visibility");
        this.sourceTitle = null;
        document.title = "b4r7x — Bartek Wojtczak";
        this.restoreLocation(returnY, target);
      },
    });
    this.timeline
      .to(this.curtain, {
        autoAlpha: 1,
        duration: duration * 0.22,
        ease: "power2.out",
      }, 0)
      .to(copy, {
        autoAlpha: 0,
        y: this.options.reducedMotion.matches ? 0 : 14,
        duration: duration * 0.3,
        ease: "power2.in",
      }, 0)
      .to(this.title, {
        ...titleEnd,
        autoAlpha: 0.2,
        duration: duration * 0.78,
        ease: "expo.inOut",
      }, 0)
      .to(this.progress, {
        value: 0,
        duration,
        ease: "expo.inOut",
        onUpdate: this.emitMotion,
      }, 0)
      .fromTo(this.curtainGlyphs, {
        autoAlpha: 0,
        y: 0,
        letterSpacing: "0.16em",
      }, {
        autoAlpha: 0.72,
        y: "-3vh",
        letterSpacing: "0.34em",
        duration: duration * 0.44,
        ease: "power2.inOut",
      }, duration * 0.08)
      .fromTo(this.curtainScan, {
        autoAlpha: 0,
        left: "82%",
      }, {
        autoAlpha: 0.62,
        left: "18%",
        duration: duration * 0.46,
        ease: "power2.inOut",
      }, duration * 0.1)
      .to(this.curtain, {
        clipPath: inset,
        duration: duration * 0.68,
        ease: "power4.inOut",
      }, duration * 0.3);
  }

  private populate(project: Project): void {
    this.releaseMedia();
    this.meta.textContent = `${project.year} / ${project.status}`;
    this.renderCurtain(project);
    this.title.textContent = project.name;
    this.intro.textContent = project.intro;
    this.facts.replaceChildren(...project.facts.map(([term, value]) => {
      const row = document.createElement("div");
      row.className = "case-view__fact";
      const name = document.createElement("dt");
      name.textContent = term;
      const description = document.createElement("dd");
      description.textContent = value;
      row.append(name, description);
      return row;
    }));

    this.renderMedia(project);
    this.renderSteps(project);
    this.decisions.replaceChildren(...project.decisions.map((decision, index) => {
      const article = document.createElement("article");
      article.className = "case-view__decision";
      const position = document.createElement("p");
      position.textContent = String(index + 1).padStart(2, "0");
      const title = document.createElement("h4");
      title.textContent = decision.title;
      const detail = document.createElement("p");
      detail.textContent = decision.detail;
      article.append(position, title, detail);
      return article;
    }));
    this.limits.textContent = project.limits;

    if (project.href === null) {
      const state = document.createElement("p");
      state.className = "case-view__source-state";
      state.textContent = "Private work in progress / source not published";
      this.actions.replaceChildren(state);
      return;
    }
    const source = document.createElement("a");
    source.className = "case-view__source-link";
    source.href = project.href;
    source.target = "_blank";
    source.rel = "noreferrer";
    source.innerHTML = "<span>View source</span><span aria-hidden=\"true\">&#8599;</span>";
    this.actions.replaceChildren(source);
  }

  private renderCurtain(project: Project): void {
    const tokens = [
      "B4R7X",
      project.name.toUpperCase(),
      ...project.system.map((step) => step.label.toUpperCase().replaceAll(" ", "_")),
      "{}",
      "[]",
      "<>",
      "01",
      "//",
      "\\\\",
    ];
    const rows = Array.from({ length: 34 }, (_, row) => {
      const shifted = tokens.map((_, index) => tokens[(index + row * 3) % tokens.length]);
      return `${String(row).padStart(2, "0")} / ${shifted.join("  ")}  ${shifted.slice().reverse().join("  ")}`;
    });
    this.curtainGlyphs.textContent = rows.join("\n");
  }

  private renderMedia(project: Project): void {
    const media = project.media;
    this.mediaCaption.textContent = media.caption;

    if (media.kind === "video") {
      const frame = document.createElement("div");
      frame.className = "case-view__video-frame";
      const video = document.createElement("video");
      video.className = "case-view__video";
      video.autoplay = !this.options.reducedMotion.matches;
      video.defaultMuted = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.poster = media.poster;
      video.setAttribute("aria-label", media.alt);
      for (const sourceData of media.sources) {
        const source = document.createElement("source");
        source.src = sourceData.src;
        source.type = sourceData.type;
        video.append(source);
      }

      const toggle = document.createElement("button");
      toggle.className = "case-view__media-toggle";
      toggle.type = "button";
      const updateToggle = (): void => {
        toggle.textContent = video.paused ? "Play demo" : "Pause demo";
        toggle.setAttribute("aria-pressed", String(!video.paused));
      };
      toggle.addEventListener("click", () => {
        if (video.paused) void video.play();
        else video.pause();
      });
      video.addEventListener("play", updateToggle);
      video.addEventListener("pause", updateToggle);
      updateToggle();
      frame.append(video, toggle);
      this.mediaStage.replaceChildren(frame);
      this.activeVideo = video;
      return;
    }

    if (media.kind === "mark") {
      const frame = document.createElement("div");
      frame.className = "case-view__mark-frame";
      const image = document.createElement("img");
      image.className = "case-view__mark";
      image.src = media.src;
      image.alt = media.alt;
      frame.append(image);
      this.mediaStage.replaceChildren(frame);
      return;
    }

    const trace = document.createElement("div");
    trace.className = "case-view__trace";
    trace.setAttribute("role", "img");
    trace.setAttribute("aria-label", `Execution stages for ${project.name}.`);
    const track = document.createElement("div");
    track.className = "case-view__trace-track";
    for (const [index, step] of project.system.entries()) {
      const node = document.createElement("span");
      node.className = "case-view__trace-node";
      node.dataset.traceStep = String(index);
      const number = document.createElement("i");
      number.textContent = String(index + 1).padStart(2, "0");
      const name = document.createElement("b");
      name.textContent = step.label.split("/").at(-1)?.trim() ?? step.label;
      node.append(number, name);
      track.append(node);
    }
    const pulse = document.createElement("span");
    pulse.className = "case-view__trace-pulse";
    track.append(pulse);
    trace.append(track);
    this.mediaStage.replaceChildren(trace);
  }

  private renderSteps(project: Project): void {
    const buttons = project.system.map((step, index) => {
      const button = document.createElement("button");
      button.className = "case-view__step";
      button.type = "button";
      button.id = `case-step-${index}`;
      button.dataset.caseStep = String(index);
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "case-step-panel");
      const label = document.createElement("span");
      label.textContent = step.label;
      const title = document.createElement("span");
      title.textContent = step.title;
      button.append(label, title);
      return button;
    });
    this.steps.replaceChildren(...buttons);
    this.activateStep(0, true);
  }

  private activateStep(index: number, initial: boolean): void {
    const slug = this.activeProject;
    if (slug === null) return;
    const project = getProject(slug);
    const step = project.system[index];
    if (step === undefined) return;
    const buttons = Array.from(this.steps.querySelectorAll<HTMLButtonElement>("[data-case-step]"));
    for (const [buttonIndex, button] of buttons.entries()) {
      const selected = buttonIndex === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    this.stepPanel.setAttribute("aria-labelledby", `case-step-${index}`);
    this.stepPosition.textContent = `${String(index + 1).padStart(2, "0")} / ${String(project.system.length).padStart(2, "0")}`;
    this.stepTitle.textContent = step.title;
    this.stepDetail.textContent = step.detail;
    this.mediaStage.querySelectorAll<HTMLElement>("[data-trace-step]").forEach((node) => {
      node.classList.toggle("is-active", Number(node.dataset.traceStep) === index);
    });
    this.mediaStage.style.setProperty("--active-step", String(index));
    this.mediaStage.style.setProperty("--step-count", String(project.system.length));
    const denominator = Math.max(1, project.system.length - 1);
    this.mediaStage.style.setProperty("--active-position", `${(index / denominator) * 100}%`);

    if (initial || this.options.reducedMotion.matches) return;
    const content = [this.stepPosition, this.stepTitle, this.stepDetail];
    gsap.killTweensOf(content);
    gsap.fromTo(content, {
      autoAlpha: 0,
      y: 12,
    }, {
      autoAlpha: 1,
      y: 0,
      duration: 0.42,
      stagger: 0.035,
      ease: "power3.out",
      overwrite: true,
    });
  }

  private startMedia(): void {
    const video = this.activeVideo;
    if (video === null || this.options.reducedMotion.matches) return;
    void video.play().catch(() => {
      video.pause();
    });
  }

  private releaseMedia(): void {
    const video = this.activeVideo;
    if (video !== null) {
      video.pause();
      video.querySelectorAll("source").forEach((source) => source.removeAttribute("src"));
      video.load();
    }
    this.activeVideo = null;
    this.mediaStage.replaceChildren();
  }

  private readonly emitMotion = (): void => {
    const project = this.activeProject;
    if (project === null) return;
    this.options.onMotion({
      projectIndex: projectIndex(project),
      progress: this.progress.value,
    });
  };

  private setBackgroundInert(inert: boolean): void {
    if (inert) {
      this.backgroundInertState ??= {
        main: this.pageMain.inert,
        footer: this.pageFooter.inert,
        header: this.pageHeader.inert,
        skipLink: this.skipLink.inert,
      };
      this.pageMain.inert = true;
      this.pageFooter.inert = true;
      this.pageHeader.inert = true;
      this.skipLink.inert = true;
      return;
    }

    const state = this.backgroundInertState;
    if (state === null) return;
    this.pageMain.inert = state.main;
    this.pageFooter.inert = state.footer;
    this.pageHeader.inert = state.header;
    this.skipLink.inert = state.skipLink;
    this.backgroundInertState = null;
  }

  private restoreLocation(returnY: number, target: HTMLAnchorElement | null): void {
    const root = document.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo({ left: 0, top: returnY, behavior: "auto" });

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.style.scrollBehavior = previousScrollBehavior;
        if (target !== null) {
          const copy = target.closest<HTMLElement>("[data-journey-copy]");
          if (copy !== null) {
            copy.inert = false;
            copy.style.removeProperty("pointer-events");
          }
          target.focus({ preventScroll: true });
        }
      });
    });
  }

  private setCurtainOrigin(bounds: DOMRect | null): void {
    const inset = this.insetFor(bounds);
    gsap.set(this.curtain, { clipPath: inset });
  }

  private insetFor(bounds: DOMRect | null): string {
    if (bounds === null) return "inset(48% 48% 48% 48%)";
    const top = Math.max(0, bounds.top);
    const right = Math.max(0, window.innerWidth - bounds.right);
    const bottom = Math.max(0, window.innerHeight - bounds.bottom);
    const left = Math.max(0, bounds.left);
    return `inset(${top}px ${right}px ${bottom}px ${left}px)`;
  }

  private findTrigger(slug: ProjectSlug): HTMLAnchorElement | null {
    return document.querySelector<HTMLAnchorElement>(`[data-case-trigger="${slug}"]`);
  }

  private projectScrollPosition(slug: ProjectSlug): number {
    const project = document.querySelector<HTMLElement>(`[data-project="${slug}"]`);
    if (project === null) return 0;
    const bounds = project.getBoundingClientRect();
    const documentTop = window.scrollY + bounds.top;
    return Math.max(0, documentTop - (window.innerHeight - bounds.height) / 2);
  }

  private isInViewport(element: HTMLElement): boolean {
    const bounds = element.getBoundingClientRect();
    return bounds.bottom > 0
      && bounds.top < window.innerHeight
      && bounds.right > 0
      && bounds.left < window.innerWidth;
  }

  private titleTransform(source: HTMLElement | null): {
    readonly x: number;
    readonly y: number;
    readonly scaleX: number;
    readonly scaleY: number;
  } {
    if (source === null) return { x: 0, y: 18, scaleX: 0.88, scaleY: 0.88 };
    const sourceBounds = this.textBounds(source);
    const targetBounds = this.textBounds(this.title);
    return {
      x: sourceBounds.left - targetBounds.left,
      y: sourceBounds.top - targetBounds.top,
      scaleX: sourceBounds.width / Math.max(1, targetBounds.width),
      scaleY: sourceBounds.height / Math.max(1, targetBounds.height),
    };
  }

  private textBounds(element: HTMLElement): DOMRect {
    const range = document.createRange();
    range.selectNodeContents(element);
    const bounds = range.getBoundingClientRect();
    return bounds.width > 0 && bounds.height > 0
      ? bounds
      : element.getBoundingClientRect();
  }
}
