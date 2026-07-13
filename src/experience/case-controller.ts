import { gsap } from "gsap";
import {
  PROJECTS,
  type CaseRegistry,
  type PortfolioProject,
  type ProjectSlug,
  type RegistryEntry,
  type TraceMedia,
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

// `registry` is present on only some projects; `as const satisfies` drops the
// optional key from the members that omit it, so read it through an `in` guard.
function projectRegistry(project: Project): CaseRegistry | undefined {
  return "registry" in project ? project.registry : undefined;
}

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
  private readonly rail = requiredElement("case-rail", HTMLElement);
  private readonly registrySection = requiredElement("case-registry", HTMLElement);
  private readonly registryEyebrow = requiredElement("case-registry-eyebrow", HTMLElement);
  private readonly registryTitle = requiredElement("case-registry-title", HTMLElement);
  private readonly registryList = requiredElement("case-registry-list", HTMLElement);
  private readonly registryDetail = requiredElement("case-registry-detail", HTMLElement);
  private readonly registryLocus = requiredElement("case-registry-locus", HTMLElement);
  private readonly registryFields = requiredElement("case-registry-fields", HTMLElement);
  private readonly registryCaption = requiredElement("case-registry-caption", HTMLElement);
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
  private activeRegistry: readonly RegistryEntry[] = [];
  private systemMapDispose: (() => void) | null = null;
  private scrolled = false;

  constructor(private readonly options: CaseControllerOptions) {}

  start(): void {
    history.scrollRestoration = "manual";
    document.addEventListener("click", this.handleDocumentClick);
    window.addEventListener("popstate", this.handlePopState);
    this.closeButton.addEventListener("click", this.handleCloseClick);
    this.view.addEventListener("keydown", this.handleDialogKeydown);
    this.view.addEventListener("scroll", this.handleViewScroll, { passive: true });
    this.steps.addEventListener("click", this.handleStepClick);
    this.steps.addEventListener("keydown", this.handleStepKeydown);
    this.registryList.addEventListener("click", this.handleRegistryClick);
    this.registryList.addEventListener("keydown", this.handleRegistryKeydown);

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
    this.view.removeEventListener("scroll", this.handleViewScroll);
    this.steps.removeEventListener("click", this.handleStepClick);
    this.steps.removeEventListener("keydown", this.handleStepKeydown);
    this.registryList.removeEventListener("click", this.handleRegistryClick);
    this.registryList.removeEventListener("keydown", this.handleRegistryKeydown);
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
    this.scrolled = false;
    this.view.dataset.caseScrolled = "false";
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
    this.rail.textContent = `case ${project.slug}..${project.year}`;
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
    this.renderRegistry(project);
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
    this.renderFooter(project);
  }

  private renderFooter(project: Project): void {
    const rail = document.createElement("p");
    rail.className = "case-view__footer-rail";
    rail.setAttribute("aria-hidden", "true");
    rail.textContent = `case ${project.slug}..${project.year}  ·  @@ end of file @@`;

    const children: Node[] = [rail];

    const note = projectRegistry(project)?.note;
    if (note !== undefined) {
      const install = document.createElement("div");
      install.className = "case-view__install";
      const label = document.createElement("span");
      label.className = "case-view__install-label";
      label.textContent = "Install";
      const code = document.createElement("code");
      code.className = "case-view__install-code";
      code.textContent = note;
      install.append(label, code);
      children.push(install);
    }

    const links = document.createElement("div");
    links.className = "case-view__footer-links";

    if (project.href === null) {
      const state = document.createElement("p");
      state.className = "case-view__source-state";
      state.textContent = "Private work in progress / source not published";
      links.append(state);
    } else {
      const source = document.createElement("a");
      source.className = "case-view__source-link";
      source.href = project.href;
      source.target = "_blank";
      source.rel = "noreferrer";
      // The one innerHTML write in the app: a static literal, no injection —
      // and the finding registry above names it on purpose. Keep it honest.
      source.innerHTML = "<span>View source</span><span aria-hidden=\"true\">&#8599;</span>";
      links.append(source);
    }

    const nextSlug = this.nextSlug(project.slug);
    const next = document.createElement("a");
    next.className = "case-view__next-link";
    next.href = buildProjectUrl(nextSlug).toString();
    next.dataset.caseTrigger = nextSlug;
    const nextLabel = document.createElement("span");
    nextLabel.className = "case-view__next-label";
    nextLabel.textContent = "Next case";
    const nextName = document.createElement("span");
    nextName.className = "case-view__next-name";
    nextName.textContent = getProject(nextSlug).name;
    const nextMark = document.createElement("span");
    nextMark.className = "case-view__next-mark";
    nextMark.setAttribute("aria-hidden", "true");
    nextMark.textContent = "→";
    next.append(nextLabel, nextName, nextMark);
    links.append(next);

    children.push(links);
    this.actions.replaceChildren(...children);
  }

  private nextSlug(slug: ProjectSlug): ProjectSlug {
    return PROJECTS[(projectIndex(slug) + 1) % PROJECTS.length].slug;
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

    this.renderSystemMap(project, media.map);
  }

  private renderSystemMap(project: Project, map: TraceMedia["map"]): void {
    const NS = "http://www.w3.org/2000/svg";
    const el = (
      name: string,
      attrs: Record<string, string>,
      text?: string,
    ): SVGElement => {
      const node = document.createElementNS(NS, name);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const stepName = (index: number): string => {
      const step = project.system[index];
      if (step === undefined) return String(index + 1);
      return step.label.split("/").at(-1)?.trim() ?? step.label;
    };
    const planY = 170;
    const implY = 380;
    const x = (index: number): number => 120 + (760 * index) / 5;
    const laneY = (index: number): number =>
      map.implementerSteps.includes(index) ? implY : planY;

    const svg = el("svg", {
      viewBox: "0 0 1000 540",
      class: "case-view__map",
      role: "img",
      preserveAspectRatio: "xMidYMid meet",
      "aria-label": `System map for ${project.name}: plan, brief, build, validate, retry and review.`,
    });

    // Escalation loops high above the flow; retry bulges below the build lane.
    svg.append(
      el("path", { class: "case-view__map-rail case-view__map-rail--escalate", d: "M728 380 C 728 66 424 66 424 170" }),
      el("path", { class: "case-view__map-rail case-view__map-rail--retry", d: "M728 380 C 700 476 604 476 576 380" }),
      el("path", { class: "case-view__map-flow", d: "M120 170 H500 V380 H804 V170 H880" }),
    );

    // Rails, gates and actor labels — all real tiny-spec vocabulary.
    svg.append(
      el("text", { class: "case-view__map-actor", x: "120", y: "70", "text-anchor": "start" }, map.plannerLabel),
      el("text", { class: "case-view__map-actor", x: "652", y: "452", "text-anchor": "middle" }, map.implementerLabel),
      el("text", { class: "case-view__map-label case-view__map-label--brief", x: "500", y: "288", "text-anchor": "middle" }, map.brief),
      el("text", { class: "case-view__map-label", x: "806", y: "280", "text-anchor": "middle" }, map.evidence),
      el("text", { class: "case-view__map-label case-view__map-label--escalate", x: "576", y: "52", "text-anchor": "middle" }, map.escalate),
      el("text", { class: "case-view__map-label case-view__map-label--retry", x: "652", y: "500", "text-anchor": "middle" }, map.retry),
    );
    map.gates.forEach((gate, gateIndex) => {
      svg.append(el(
        "text",
        { class: "case-view__map-gate", x: "728", y: String(292 + gateIndex * 22), "text-anchor": "middle" },
        gate,
      ));
    });

    project.system.forEach((_step, index) => {
      const group = el("g", {
        class: "case-view__map-node",
        "data-trace-step": String(index),
        transform: `translate(${x(index)} ${laneY(index)})`,
      });
      group.append(
        el("circle", { class: "case-view__map-node-ring", r: "27" }),
        el("text", { class: "case-view__map-node-index", y: "5", "text-anchor": "middle" }, String(index + 1).padStart(2, "0")),
        el(
          "text",
          { class: "case-view__map-node-name", y: laneY(index) === planY ? "-42" : "54", "text-anchor": "middle" },
          stepName(index),
        ),
      );
      svg.append(group);
    });

    const token = el("g", { class: "case-view__map-token", "aria-hidden": "true" });
    token.append(
      el("rect", { class: "case-view__map-token-body", x: "-32", y: "-14", width: "64", height: "28", rx: "3" }),
      el("text", { class: "case-view__map-token-label", y: "4", "text-anchor": "middle" }, "brief"),
    );
    svg.append(token);

    this.mediaStage.replaceChildren(svg);
    const flow = svg.querySelector<SVGPathElement>(".case-view__map-flow");
    if (flow !== null) this.startSystemMap(flow, token as SVGGElement);
  }

  private startSystemMap(flow: SVGPathElement, token: SVGGElement): void {
    const length = flow.getTotalLength();
    const place = (fraction: number): void => {
      const point = flow.getPointAtLength(fraction * length);
      token.setAttribute("transform", `translate(${point.x} ${point.y})`);
    };
    if (this.options.reducedMotion.matches) {
      place(0);
      return;
    }
    const period = 7_600;
    let start: number | null = null;
    let request = 0;
    const tick = (now: number): void => {
      start ??= now;
      place(((now - start) % period) / period);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    this.systemMapDispose = (): void => cancelAnimationFrame(request);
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

  private renderRegistry(project: Project): void {
    const registry = projectRegistry(project);
    if (registry === undefined) {
      this.registrySection.hidden = true;
      this.registryList.replaceChildren();
      this.registryFields.replaceChildren();
      this.registryLocus.textContent = "";
      this.activeRegistry = [];
      return;
    }

    this.registrySection.hidden = false;
    this.registrySection.dataset.registryKind = registry.kind;
    this.registryEyebrow.textContent = registry.eyebrow;
    this.registryTitle.textContent = registry.heading;
    this.registryCaption.textContent = registry.caption;
    this.activeRegistry = registry.entries;

    this.registryList.replaceChildren(...registry.entries.map((entry, index) => {
      const button = document.createElement("button");
      button.className = "case-view__registry-row";
      button.type = "button";
      button.id = `case-registry-row-${index}`;
      button.dataset.registryRow = String(index);
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "case-registry-detail");
      const tag = document.createElement("span");
      tag.className = "case-view__registry-tag";
      tag.textContent = entry.tag;
      const head = document.createElement("span");
      head.className = "case-view__registry-head";
      head.textContent = entry.head;
      const title = document.createElement("span");
      title.className = "case-view__registry-title-line";
      title.textContent = entry.title;
      const locus = document.createElement("span");
      locus.className = "case-view__registry-loc";
      locus.textContent = entry.locus;
      button.append(tag, head, title, locus);
      return button;
    }));

    this.activateRegistryEntry(0, true);
  }

  private activateRegistryEntry(index: number, initial: boolean): void {
    const entry = this.activeRegistry[index];
    if (entry === undefined) return;
    const buttons = Array.from(
      this.registryList.querySelectorAll<HTMLButtonElement>("[data-registry-row]"),
    );
    for (const [buttonIndex, button] of buttons.entries()) {
      const selected = buttonIndex === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    this.registryDetail.setAttribute("aria-labelledby", `case-registry-row-${index}`);
    this.registryLocus.textContent = entry.locus;
    this.registryFields.replaceChildren(...entry.fields.map((field) => {
      const block = document.createElement("div");
      block.className = "case-view__registry-field";
      const label = document.createElement("p");
      label.className = "case-view__registry-field-label";
      label.textContent = field.label;
      const body = document.createElement("p");
      body.className = "case-view__registry-field-body";
      body.textContent = field.body;
      block.append(label, body);
      return block;
    }));

    if (initial || this.options.reducedMotion.matches) return;
    const content = [this.registryLocus, this.registryFields];
    gsap.killTweensOf(content);
    gsap.fromTo(content, {
      autoAlpha: 0,
      y: 12,
    }, {
      autoAlpha: 1,
      y: 0,
      duration: 0.42,
      stagger: 0.05,
      ease: "power3.out",
      overwrite: true,
    });
  }

  private readonly handleRegistryClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>("[data-registry-row]");
    if (button === null) return;
    const index = Number(button.dataset.registryRow);
    if (!Number.isInteger(index)) return;
    this.activateRegistryEntry(index, false);
  };

  private readonly handleRegistryKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || target.dataset.registryRow === undefined) return;
    const buttons = Array.from(
      this.registryList.querySelectorAll<HTMLButtonElement>("[data-registry-row]"),
    );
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
    this.activateRegistryEntry(next, false);
  };

  private readonly handleViewScroll = (): void => {
    const scrolled = this.view.scrollTop > 24;
    if (scrolled === this.scrolled) return;
    this.scrolled = scrolled;
    this.view.dataset.caseScrolled = scrolled ? "true" : "false";
  };

  private startMedia(): void {
    const video = this.activeVideo;
    if (video === null || this.options.reducedMotion.matches) return;
    void video.play().catch(() => {
      video.pause();
    });
  }

  private releaseMedia(): void {
    this.systemMapDispose?.();
    this.systemMapDispose = null;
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
