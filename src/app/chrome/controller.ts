import { isUnmodifiedPrimaryClick } from "../../cases/routing";
import { bindGlyphRoll, createDecode } from "../../shared/text-motion";
import { PROJECTS } from "../../shared/projects";
import { startMenuField } from "./menu-field";
import { interruptEngineFlight, scrollToPosition } from "../../shared/page-scroll";
import { measureWorkStage, workBeatLanding, workBeatStart } from "../../shared/work-stage";
import { createContactGlyphTitle } from "./contact-title";
import { createIndexReveal } from "./index-reveal";
import { createScrollRail } from "./scroll-rail";
import { createStatusDecode } from "./status-decode";

type IndexTarget = "top" | "about" | "work" | "contact";

type ChromeState = {
  readonly section: string;
  readonly mode: string;
  readonly indexTarget: IndexTarget;
};

const JOURNEY_STATES = [
  { section: "index", mode: "glyphs", indexTarget: "top" },
  { section: "about", mode: "solid", indexTarget: "about" },
  { section: "form", mode: "wire", indexTarget: "about" },
  { section: "work", mode: "points", indexTarget: "work" },
  ...PROJECTS.map((project) => ({
    section: project.name,
    mode: project.visual.chromeMode,
    indexTarget: "work" as const,
  })),
  { section: "contact", mode: "glyphs", indexTarget: "contact" },
] satisfies readonly ChromeState[];

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function requiredElement<T extends Element>(
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing site chrome element: ${selector}`);
  return element;
}

// A section's DOCUMENT-flow top, summed up the offsetParent chain. offsetTop is
// transform-immune — sticky pinning and journey transforms never shift it — so
// this reads the real page position getBoundingClientRect would misreport while
// a body is pinned. Same idiom as work-stage.ts offset geometry.
function documentOffsetTop(element: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node !== null) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

function measureJourney(nodes: readonly HTMLElement[]): readonly number[] {
  const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  // ONE pinned work stage: the grid-stacked project articles all read the
  // same container box, so their anchors live on the container's time axis —
  // the same rule as scene/experience.ts measureJourney.
  const workStage = measureWorkStage();
  return nodes.map((node, index) => {
    if (index === 0) return 0;
    if (index === nodes.length - 1) return maximum;
    if (workStage !== null) {
      const beat = workStage.articles.indexOf(node);
      if (beat !== -1) {
        return Math.min(maximum, Math.max(0, workBeatStart(workStage, beat + 0.5)));
      }
    }
    const bounds = node.getBoundingClientRect();
    const center = window.scrollY + bounds.top + bounds.height / 2 - window.innerHeight / 2;
    return Math.min(maximum, Math.max(0, center));
  });
}

function closestJourneyIndex(scrollY: number, anchors: readonly number[]): number {
  let closestIndex = 0;
  let closestDistance = Number.POSITIVE_INFINITY;
  anchors.forEach((anchor, index) => {
    const distance = Math.abs(anchor - scrollY);
    if (distance >= closestDistance) return;
    closestIndex = index;
    closestDistance = distance;
  });
  return closestIndex;
}

// Beat sections rest wherever a landing puts them: --beat is a pure scroll
// scrub, so an edge landing is a stable half-printed composition. Land a
// third into the beat instead — the same dial the work directory uses
// (app/work/controller.ts beatLandingFor). #work resolves to the intro, beat 0 of
// the ONE pinned stage; #project-* articles are stage beats themselves. The
// private sticky-travel math below only serves the static fallback layout.
function beatLanding(destination: HTMLElement): number | null {
  const host = destination.matches(".project, .work-intro")
    ? destination
    : destination.querySelector<HTMLElement>(".work-intro");
  if (host === null) return null;
  const workStage = measureWorkStage();
  if (workStage !== null) {
    const beat = workStage.articles.indexOf(host);
    if (beat !== -1) return workBeatLanding(workStage, beat);
  }
  const body = host.querySelector<HTMLElement>(".project__body, .work-intro__copy");
  if (body === null) return null;
  const offset = Number.parseFloat(getComputedStyle(body).top) || 0;
  const travel = host.offsetHeight - body.offsetHeight;
  if (travel <= 1) return null;
  return window.scrollY + host.getBoundingClientRect().top - offset + travel * 0.35;
}

function isEndingProgressEvent(
  event: Event,
): event is CustomEvent<Readonly<{ readonly progress: number }>> {
  if (!(event instanceof CustomEvent)) return false;
  const detail = event.detail;
  return typeof detail === "object"
    && detail !== null
    && "progress" in detail
    && typeof detail.progress === "number";
}

export type DisposableHandle = { dispose(): void };

type InlinePropertyBaseline = {
  readonly value: string;
  readonly priority: string;
};

function inlinePropertyBaseline(element: HTMLElement, property: string): InlinePropertyBaseline {
  return {
    value: element.style.getPropertyValue(property),
    priority: element.style.getPropertyPriority(property),
  };
}

function restoreInlineProperty(
  element: HTMLElement,
  property: string,
  baseline: InlinePropertyBaseline,
): void {
  if (baseline.value === "") element.style.removeProperty(property);
  else element.style.setProperty(property, baseline.value, baseline.priority);
}

function restoreAttribute(element: Element, name: string, value: string | null): void {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

export function startSiteChrome(): DisposableHandle {
  const root = document.documentElement;
  const section = requiredElement("[data-chrome-section]", HTMLElement);
  const mode = requiredElement("[data-chrome-mode]", HTMLElement);
  const index = requiredElement("#site-index", HTMLDetailsElement);
  const indexToggle = requiredElement("#site-index > summary", HTMLElement);
  const indexOverlay = requiredElement("[data-index-overlay]", HTMLElement);
  const indexNav = requiredElement(".site-index__nav", HTMLElement);
  const indexNow = requiredElement("[data-index-now]", HTMLElement);
  const indexNote = requiredElement("[data-index-note-line]", HTMLElement);
  const contact = requiredElement("#contact", HTMLElement);
  const contactCopy = requiredElement(".chapter-copy--contact", HTMLElement);
  const contactTitle = requiredElement("#contact-title", HTMLHeadingElement);
  const footer = requiredElement(".site-footer", HTMLElement);
  const skipLink = requiredElement(".skip-link", HTMLAnchorElement);
  const main = requiredElement("#content", HTMLElement);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const chromeBaseline = {
    rootEndingApplied: root.getAttribute("data-ending-applied"),
    rootEndingVisible: root.getAttribute("data-ending-visible"),
    rootChromeName: root.getAttribute("data-chrome-name"),
    rootEndingProgress: inlinePropertyBaseline(root, "--ending-progress"),
    rootFooterReveal: inlinePropertyBaseline(root, "--footer-reveal"),
    footerInert: footer.getAttribute("inert"),
    footerRevealed: footer.getAttribute("data-revealed"),
    footerProgress: footer.getAttribute("data-progress"),
    footerProgressStyle: inlinePropertyBaseline(footer, "--footer-progress"),
    sectionText: section.textContent,
    modeText: mode.textContent,
    indexNowText: indexNow.textContent,
    indexNoteText: indexNote.textContent,
  };
  const indexBaseline = {
    open: index.open,
    closing: index.dataset.closing,
    rootOpen: root.dataset.indexOpen,
    ariaExpanded: indexToggle.getAttribute("aria-expanded"),
  };
  const indexLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-index-target]"));
  const indexLinkBaselines = indexLinks.map((link) => link.getAttribute("aria-current"));
  const journeyNodes = Array.from(document.querySelectorAll<HTMLElement>("[data-journey]"));
  if (journeyNodes.length !== JOURNEY_STATES.length) {
    throw new Error("Journey state and node counts differ.");
  }

  const glyphTitle = createContactGlyphTitle(contactTitle);
  glyphTitle.resize();
  const menuField = startMenuField();
  const indexReveal = createIndexReveal(index, reducedMotion);
  const footerStatus = requiredElement("[data-footer-status]", HTMLElement);
  const statusDecode = createStatusDecode(footerStatus, reducedMotion);
  const identityLine = requiredElement(".site-footer__identity", HTMLElement);
  const identitySpan = requiredElement(".site-footer__identity > span:last-child", HTMLElement);
  const identityText = identitySpan.textContent ?? "";
  const identityBaseline = {
    label: identitySpan.getAttribute("aria-label"),
    text: identitySpan.textContent,
    signed: identityLine.getAttribute("data-signed"),
  };
  // Pin the accessible name so the decode's glyph churn never reaches AT
  // (same rule as bindGlyphRoll's control pinning).
  identitySpan.setAttribute("aria-label", identityText);
  const identityDecode = createDecode(identitySpan, reducedMotion);
  let endingSigned = false;
  let disposed = false;
  let closeTimeout: number | null = null;
  let focusFrame: number | null = null;
  let focusToken = 0;
  let focusScrollBehavior: string | null = null;
  // The trailer signs off on the apply edge: the identity line re-typesets to
  // the same bytes, then data-signed lets CSS blink the block cursor twice.
  // statusDecode's hysteresis owns both edges, so the sign-off never flaps.
  const syncStatus = (progress: number): void => {
    const applied = statusDecode.update(progress);
    if (applied !== endingSigned) {
      endingSigned = applied;
      if (applied) {
        identityDecode.decodeTo(identityText, () => {
          identityLine.dataset.signed = "true";
        });
      } else {
        identityDecode.stop();
        delete identityLine.dataset.signed;
      }
    }
    root.dataset.endingApplied = String(applied);
  };
  const onEndingProgress = (event: Event): void => {
    if (!isEndingProgressEvent(event)) return;
    syncStatus(event.detail.progress);
  };
  window.addEventListener("b4r7x:ending-progress", onEndingProgress);

  let anchors = measureJourney(journeyNodes);
  let activeIndex = -1;
  let endingVisible = false;
  let materialModeOverride: string | null = null;
  let frameRequest: number | null = null;

  const scrollLimit = (): number =>
    Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const rootRail = createScrollRail(document.body, "root", {
    getScroll: () => window.scrollY,
    getLimit: scrollLimit,
    getHeight: () => window.innerHeight,
    setScroll: (top) => scrollToPosition(top, { immediate: true }),
  });
  const syncRootTicks = (): void => {
    const limit = scrollLimit();
    const ratios = anchors.map((anchor) => anchor / limit);
    // The contact anchor is pinned to max scroll for the journey math (see
    // measureJourney); the rail tick instead marks where the contact section
    // begins in the document, read from transform-immune offset geometry.
    ratios[ratios.length - 1] = documentOffsetTop(contact) / limit;
    rootRail.setTicks(ratios);
  };
  syncRootTicks();

  const caseView = requiredElement("#case-view", HTMLElement);
  const caseContent = requiredElement(".case-view__content", HTMLElement);
  const caseRail = createScrollRail(caseView, "case", {
    getScroll: () => caseView.scrollTop,
    getLimit: () => caseView.scrollHeight - caseView.clientHeight,
    getHeight: () => caseView.clientHeight,
    setScroll: (top) => {
      caseView.scrollTop = top;
    },
  });
  // Ticks at the case's section offsets; offsetTop is transform-immune, so
  // the open transition's reveal translates never skew the measurement.
  const syncCaseTicks = (): void => {
    const limit = Math.max(1, caseView.scrollHeight - caseView.clientHeight);
    const sections = Array.from(
      caseView.querySelectorAll<HTMLElement>("[data-case-section]"),
    ).filter((section) => !section.hidden);
    caseRail.setTicks(
      sections.map((section) => clamp((caseContent.offsetTop + section.offsetTop) / limit)),
    );
  };
  const onCaseScroll = (): void => caseRail.update();
  caseView.addEventListener("scroll", onCaseScroll, { passive: true });
  // Media loads reflow the case body after open; remeasure when it grows.
  const caseResize = new ResizeObserver(() => {
    if (root.dataset.caseOpen !== "true") return;
    syncCaseTicks();
    caseRail.update();
  });
  caseResize.observe(caseContent);

  // The mobile chip strips (system stages / registry entries) scroll sideways
  // and keep only the edge-fade attributes the mask reads — the horizontal
  // scroll-rail widget was retired 2026-07-17 (user-directed: its track drew
  // a second hairline under the strip's own border, "podwójne linie"); the
  // edge fades and the cut-off chips carry the scroll affordance alone.
  const stripOwners = [
    requiredElement("#case-steps", HTMLElement),
    requiredElement("#case-registry-list", HTMLElement),
  ].map((strip) => {
    const baseline = {
      atStart: strip.getAttribute("data-at-start"),
      atEnd: strip.getAttribute("data-at-end"),
    };
    const sync = (): void => {
      const limit = strip.scrollWidth - strip.clientWidth;
      strip.dataset.atStart = String(strip.scrollLeft <= 1);
      strip.dataset.atEnd = String(strip.scrollLeft >= limit - 1);
    };
    strip.addEventListener("scroll", sync, { passive: true });
    // Chips are repopulated per project without resizing the strip's own box,
    // so watch the children directly.
    const observer = new MutationObserver(sync);
    observer.observe(strip, { childList: true });
    sync();
    return { strip, sync, observer, baseline };
  });
  const syncStripRails = (): void => stripOwners.forEach(({ sync }) => sync());

  const glyphRolls = [
    ...document.querySelectorAll<HTMLElement>(".site-index__nav a > span:last-child"),
    ...document.querySelectorAll<HTMLElement>(".site-footer__actions a > span:first-child"),
  ].map((label) => bindGlyphRoll(label, reducedMotion));

  // Closing collapses the overlay back toward the toggle before the details
  // element actually shuts; reduced motion skips straight to the shut state.
  const closeIndex = (restoreFocus: boolean): void => {
    if (!index.open || index.dataset.closing === "true") return;
    const finish = (): void => {
      delete index.dataset.closing;
      index.open = false;
      if (restoreFocus) indexToggle.focus({ preventScroll: true });
    };
    if (reducedMotion.matches) {
      finish();
      return;
    }
    index.dataset.closing = "true";
    closeTimeout = window.setTimeout(() => {
      closeTimeout = null;
      finish();
    }, 340);
  };

  // The summary's native toggle would shut the details instantly; while open,
  // route it through the animated close instead.
  const onIndexToggleClick = (event: MouseEvent): void => {
    if (!index.open) return;
    event.preventDefault();
    closeIndex(false);
  };
  indexToggle.addEventListener("click", onIndexToggleClick);

  const update = (): void => {
    frameRequest = null;
    const nextIndex = closestJourneyIndex(window.scrollY, anchors);
    if (nextIndex !== activeIndex) {
      activeIndex = nextIndex;
      const state = JOURNEY_STATES[nextIndex];
      section.textContent = state.section;
      indexLinks.forEach((link) => {
        if (link.dataset.indexTarget === state.indexTarget) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }
    const journeyMode = JOURNEY_STATES[nextIndex].mode;
    mode.textContent = materialModeOverride ?? journeyMode;
    indexNow.textContent = `+ ${JOURNEY_STATES[nextIndex].section} / ${mode.textContent}`;

    if (window.scrollY > window.innerHeight * 0.32) {
      root.dataset.chromeName = "human";
    } else {
      delete root.dataset.chromeName;
    }

    const contactBounds = contact.getBoundingClientRect();
    const contactProgress = clamp(
      (window.innerHeight - contactBounds.top) / Math.max(1, window.innerHeight * 0.95),
    );
    const contactCopyBounds = contactCopy.getBoundingClientRect();
    const contactCopyHasExited = contactCopyBounds.bottom <= 0;
    const contactCopyHasReentered = contactCopyBounds.bottom > window.innerHeight * 0.08;
    if (!endingVisible && contactCopyHasExited) {
      endingVisible = true;
      root.dataset.endingVisible = "true";
    } else if (endingVisible && contactCopyHasReentered) {
      endingVisible = false;
      delete root.dataset.endingVisible;
    }
    glyphTitle.setProgress(contactProgress * 1.08, reducedMotion.matches);

    const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const reveal = Math.max(1, footer.offsetHeight);
    const footerProgress = clamp((window.scrollY - (maximum - reveal)) / reveal);
    footer.inert = root.dataset.caseOpen === "true" || !endingVisible;
    footer.dataset.revealed = String(footerProgress > 0.02);
    footer.dataset.progress = footerProgress.toFixed(2);
    footer.style.setProperty("--footer-progress", footerProgress.toFixed(3));
    root.style.setProperty("--ending-progress", footerProgress.toFixed(3));
    const statusProgress = root.dataset.experienceReady === "fallback"
      ? footerProgress
      : Number.parseFloat(root.dataset.endingProgress ?? "0") || 0;
    syncStatus(statusProgress);
    rootRail.update();
  };

  const requestUpdate = (): void => {
    if (frameRequest !== null) return;
    frameRequest = requestAnimationFrame(update);
  };

  const footerResize = new ResizeObserver(() => {
    const measured = Math.round(footer.getBoundingClientRect().height);
    root.style.setProperty("--footer-reveal", `${measured}px`);
    anchors = measureJourney(journeyNodes);
    syncRootTicks();
    requestUpdate();
  });
  footerResize.observe(footer);

  const onResize = (): void => {
    anchors = measureJourney(journeyNodes);
    syncRootTicks();
    if (root.dataset.caseOpen === "true") {
      syncCaseTicks();
      caseRail.update();
      syncStripRails();
    }
    glyphTitle.resize();
    requestUpdate();
  };
  const onMaterialPreview = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return;
    materialModeOverride = typeof event.detail === "string" ? event.detail : null;
    requestUpdate();
  };
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", onResize);
  reducedMotion.addEventListener("change", requestUpdate);
  window.addEventListener("b4r7x:material-preview", onMaterialPreview);

  const onSkipLinkClick = (): void => {
    // Native hash navigation, but instant — a smooth flight is hostile to
    // keyboard users mid-jump. A running Lenis flight would overwrite the
    // jump on its next frame, so abandon it before the default action; the
    // inline override is the same trick as restoreLocation.
    interruptEngineFlight();
    if (focusFrame !== null) cancelAnimationFrame(focusFrame);
    if (focusScrollBehavior !== null) {
      if (focusScrollBehavior === "") root.style.removeProperty("scroll-behavior");
      else root.style.setProperty("scroll-behavior", focusScrollBehavior);
    }
    const token = ++focusToken;
    focusScrollBehavior = root.style.getPropertyValue("scroll-behavior");
    root.style.setProperty("scroll-behavior", "auto");
    focusFrame = requestAnimationFrame(() => {
      if (token !== focusToken) return;
      focusFrame = null;
      const previous = focusScrollBehavior;
      focusScrollBehavior = null;
      if (previous === "") root.style.removeProperty("scroll-behavior");
      else if (previous !== null) root.style.setProperty("scroll-behavior", previous);
      main.focus({ preventScroll: true });
    });
  };
  skipLink.addEventListener("click", onSkipLinkClick);

  // Hash flights travel through the scroll engine (CSS smooth is suppressed
  // while Lenis animates); the skip-link keeps its native instant jump — a
  // long smooth flight is hostile to keyboard users.
  const onDocumentClick = (event: MouseEvent): void => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (anchor === null || anchor.classList.contains("skip-link")) return;
    const hash = anchor.getAttribute("href") ?? "";
    const destination = document.getElementById(hash.slice(1));
    if (destination === null) return;
    event.preventDefault();
    scrollToPosition(beatLanding(destination) ?? destination);
    history.pushState(null, "", hash);
  };
  document.addEventListener("click", onDocumentClick);

  const onIndexKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !index.open) return;
    event.preventDefault();
    closeIndex(true);
  };
  index.addEventListener("keydown", onIndexKeyDown);
  const restingNote = (): string => {
    const current = indexLinks.find((link) => link.hasAttribute("aria-current")) ?? indexLinks[0];
    return current?.dataset.indexNote ?? "";
  };

  const onIndexToggle = (): void => {
    if (index.open) {
      root.dataset.indexOpen = "true";
      indexNote.textContent = restingNote();
      indexReveal.play();
    } else {
      delete root.dataset.indexOpen;
      indexReveal.stop();
    }
    dispatchEvent(new Event("scroll"));
  };
  index.addEventListener("toggle", onIndexToggle);

  const indexLinkOwners = indexLinks.map((link) => {
    const close = (): void => closeIndex(false);
    const preview = (): void => {
      indexNote.textContent = link.dataset.indexNote ?? "";
    };
    link.addEventListener("click", close);
    link.addEventListener("pointerenter", preview);
    link.addEventListener("focus", preview);
    return { link, close, preview };
  });
  const onIndexNavLeave = (): void => {
    indexNote.textContent = restingNote();
  };
  indexNav.addEventListener("pointerleave", onIndexNavLeave);

  // The overlay fills the viewport, so "outside" clicks land on it; any
  // non-link press dismisses the index like the old outside-pointerdown did.
  const onIndexOverlayClick = (event: MouseEvent): void => {
    if (event.target instanceof Element && event.target.closest("a") === null) closeIndex(false);
  };
  const onIndexFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    if (!index.open || !(next instanceof Node) || index.contains(next)) return;
    closeIndex(false);
  };
  indexOverlay.addEventListener("click", onIndexOverlayClick);
  index.addEventListener("focusout", onIndexFocusOut);

  const onDocumentPointerDown = (event: PointerEvent): void => {
    const target = event.target;
    if (!(target instanceof Node) || index.contains(target)) return;
    closeIndex(false);
  };
  document.addEventListener("pointerdown", onDocumentPointerDown);

  const rootMutation = new MutationObserver(() => {
    if (root.dataset.caseOpen !== "true") return;
    closeIndex(false);
    syncCaseTicks();
    caseRail.update();
    syncStripRails();
  });
  rootMutation.observe(root, { attributes: true, attributeFilter: ["data-case-open"] });

  const canvas = document.querySelector("#experience-canvas");
  const onContextLost = (): void => glyphTitle.setProgress(1, true);
  if (canvas instanceof HTMLCanvasElement) {
    canvas.addEventListener("webglcontextlost", onContextLost);
  }

  // External /#work and /#project-* landings (deep links, modifier clicks)
  // arrive via the browser's native fragment jump, which rests the pinned
  // beat mid-print at the section edge. The browser performs (and re-anchors)
  // that jump at its own pace through the intro's layout changes; every jump
  // emits a scroll event that parks the viewport exactly at the raw edge, so
  // re-dial to the beat on that signal. Reload scroll restoration lands away
  // from the edge and stays untouched; the first real user gesture ends the
  // landing phase.
  const hashLanding = window.location.hash.length > 1 ? new AbortController() : null;
  if (hashLanding !== null) {
    const correctHashLanding = (): void => {
      const destination = document.getElementById(window.location.hash.slice(1));
      if (destination === null || root.dataset.caseOpen === "true") return;
      const landing = beatLanding(destination);
      if (landing === null) return;
      const edge = destination.getBoundingClientRect().top
        - (Number.parseFloat(getComputedStyle(destination).scrollMarginTop) || 0);
      if (Math.abs(edge) > 24) return;
      scrollToPosition(landing, { immediate: true });
    };
    window.addEventListener("scroll", correctHashLanding, {
      passive: true,
      signal: hashLanding.signal,
    });
    for (const gesture of ["wheel", "touchstart", "keydown", "pointerdown"] as const) {
      window.addEventListener(gesture, () => hashLanding.abort(), {
        once: true,
        capture: true,
        signal: hashLanding.signal,
      });
    }
  }

  update();
  return {
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const roll of glyphRolls.reverse()) roll.dispose();
      hashLanding?.abort();
      if (closeTimeout !== null) window.clearTimeout(closeTimeout);
      if (focusFrame !== null) cancelAnimationFrame(focusFrame);
      focusFrame = null;
      focusToken += 1;
      if (focusScrollBehavior !== null) {
        if (focusScrollBehavior === "") root.style.removeProperty("scroll-behavior");
        else root.style.setProperty("scroll-behavior", focusScrollBehavior);
        focusScrollBehavior = null;
      }
      if (frameRequest !== null) cancelAnimationFrame(frameRequest);
      footerResize.disconnect();
      caseResize.disconnect();
      rootMutation.disconnect();
      for (const owner of stripOwners) {
        owner.observer.disconnect();
        owner.strip.removeEventListener("scroll", owner.sync);
      }
      if (canvas instanceof HTMLCanvasElement) {
        canvas.removeEventListener("webglcontextlost", onContextLost);
      }
      document.removeEventListener("pointerdown", onDocumentPointerDown);
      index.removeEventListener("focusout", onIndexFocusOut);
      indexOverlay.removeEventListener("click", onIndexOverlayClick);
      indexNav.removeEventListener("pointerleave", onIndexNavLeave);
      for (const owner of indexLinkOwners) {
        owner.link.removeEventListener("focus", owner.preview);
        owner.link.removeEventListener("pointerenter", owner.preview);
        owner.link.removeEventListener("click", owner.close);
      }
      index.removeEventListener("toggle", onIndexToggle);
      index.removeEventListener("keydown", onIndexKeyDown);
      document.removeEventListener("click", onDocumentClick);
      skipLink.removeEventListener("click", onSkipLinkClick);
      window.removeEventListener("b4r7x:material-preview", onMaterialPreview);
      reducedMotion.removeEventListener("change", requestUpdate);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", requestUpdate);
      indexToggle.removeEventListener("click", onIndexToggleClick);
      caseView.removeEventListener("scroll", onCaseScroll);
      window.removeEventListener("b4r7x:ending-progress", onEndingProgress);
      identityDecode.stop();
      statusDecode.dispose();
      indexReveal.dispose();
      caseRail.dispose();
      rootRail.dispose();
      menuField.dispose();
      glyphTitle.dispose();
      index.open = indexBaseline.open;
      if (indexBaseline.closing === undefined) delete index.dataset.closing;
      else index.dataset.closing = indexBaseline.closing;
      if (indexBaseline.rootOpen === undefined) delete root.dataset.indexOpen;
      else root.dataset.indexOpen = indexBaseline.rootOpen;
      if (indexBaseline.ariaExpanded === null) indexToggle.removeAttribute("aria-expanded");
      else indexToggle.setAttribute("aria-expanded", indexBaseline.ariaExpanded);
      restoreAttribute(root, "data-ending-applied", chromeBaseline.rootEndingApplied);
      restoreAttribute(root, "data-ending-visible", chromeBaseline.rootEndingVisible);
      restoreAttribute(root, "data-chrome-name", chromeBaseline.rootChromeName);
      restoreInlineProperty(root, "--ending-progress", chromeBaseline.rootEndingProgress);
      restoreInlineProperty(root, "--footer-reveal", chromeBaseline.rootFooterReveal);
      restoreAttribute(footer, "inert", chromeBaseline.footerInert);
      restoreAttribute(footer, "data-revealed", chromeBaseline.footerRevealed);
      restoreAttribute(footer, "data-progress", chromeBaseline.footerProgress);
      restoreInlineProperty(footer, "--footer-progress", chromeBaseline.footerProgressStyle);
      restoreAttribute(identitySpan, "aria-label", identityBaseline.label);
      restoreAttribute(identityLine, "data-signed", identityBaseline.signed);
      identitySpan.textContent = identityBaseline.text;
      section.textContent = chromeBaseline.sectionText;
      mode.textContent = chromeBaseline.modeText;
      indexNow.textContent = chromeBaseline.indexNowText;
      indexNote.textContent = chromeBaseline.indexNoteText;
      indexLinks.forEach((link, linkIndex) => {
        restoreAttribute(link, "aria-current", indexLinkBaselines[linkIndex] ?? null);
      });
      for (const owner of stripOwners) {
        restoreAttribute(owner.strip, "data-at-start", owner.baseline.atStart);
        restoreAttribute(owner.strip, "data-at-end", owner.baseline.atEnd);
      }
    },
  };
}
