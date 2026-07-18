import { isUnmodifiedPrimaryClick } from "./case-routing";
import { bindGlyphRoll, createDecode, DECODE_GLYPHS } from "./chrome-motion";
import { PROJECTS } from "./data";
import { startMenuField } from "./menu-field";
import { interruptEngineFlight, scrollToPosition } from "./scroll-engine";
import { measureWorkStage, workBeatLanding, workBeatStart } from "./work-stage";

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

type GlyphPath = {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly delay: number;
};

const TITLE_GLYPH_PATHS = [
  { x: -46, y: -250, rotation: -11, delay: 0.04 },
  { x: 18, y: -174, rotation: 8, delay: 0 },
  { x: -12, y: -292, rotation: -5, delay: 0.1 },
  { x: 34, y: -214, rotation: 12, delay: 0.06 },
  { x: -28, y: -190, rotation: -8, delay: 0.14 },
  { x: 0, y: -160, rotation: 0, delay: 0.08 },
  { x: 42, y: -278, rotation: 10, delay: 0.02 },
  { x: -20, y: -228, rotation: -7, delay: 0.13 },
  { x: 25, y: -184, rotation: 6, delay: 0.09 },
  { x: -38, y: -266, rotation: -10, delay: 0.16 },
  { x: 54, y: -320, rotation: 16, delay: 0.22 },
] satisfies readonly GlyphPath[];

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function easeOutCubic(value: number): number {
  return 1 - (1 - value) ** 3;
}

function titleGlyphPath(index: number): GlyphPath {
  return TITLE_GLYPH_PATHS[index] ?? { x: 0, y: -220, rotation: 0, delay: 0 };
}

function createContactGlyphTitle(element: HTMLHeadingElement) {
  const text = element.textContent ?? "";
  const semantic = document.createElement("span");
  semantic.className = "visually-hidden";
  semantic.textContent = text;

  const layout = document.createElement("span");
  layout.className = "glyph-title__layout";
  layout.setAttribute("aria-hidden", "true");

  const probe = document.createElement("span");
  probe.className = "glyph-title__probe";
  const textNode = document.createTextNode(text);
  probe.append(textNode);

  const layer = document.createElement("span");
  layer.className = "glyph-title__layer";
  const glyphs = Array.from(text, (character) => {
    const glyph = document.createElement("span");
    glyph.className = "glyph-title__glyph";
    glyph.textContent = character;
    layer.append(glyph);
    return glyph;
  });

  layout.append(probe, layer);
  element.replaceChildren(semantic, layout);

  const resize = (): void => {
    const origin = probe.getBoundingClientRect();
    glyphs.forEach((glyph, index) => {
      const range = document.createRange();
      range.setStart(textNode, index);
      range.setEnd(textNode, index + 1);
      const bounds = range.getBoundingClientRect();
      glyph.style.left = `${bounds.left - origin.left}px`;
      glyph.style.top = `${bounds.top - origin.top}px`;
      glyph.style.width = `${bounds.width}px`;
      glyph.style.height = `${bounds.height}px`;
    });
  };

  const setProgress = (progress: number, staticMotion: boolean): void => {
    const resolved = staticMotion ? 1 : clamp(progress);
    glyphs.forEach((glyph, index) => {
      const path = titleGlyphPath(index);
      const local = clamp((resolved - path.delay) / (1 - path.delay));
      const eased = easeOutCubic(local);
      if (local >= 0.999) {
        glyph.style.opacity = "1";
        glyph.style.transform = "none";
        glyph.style.willChange = "auto";
        return;
      }
      glyph.style.opacity = clamp(local / 0.18).toFixed(3);
      glyph.style.transform = `translate3d(${(path.x * (1 - eased)).toFixed(2)}px, ${(path.y * (1 - eased)).toFixed(2)}px, 0) rotate(${(path.rotation * (1 - eased)).toFixed(2)}deg)`;
      glyph.style.willChange = "transform, opacity";
    });
  };

  resize();
  return { resize, setProgress };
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
  // the same rule as main.ts measureJourney.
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

type DecodeTarget = {
  readonly element: HTMLElement;
  readonly text: string;
  readonly delay: number;
  readonly seed: number;
};

function createIndexReveal(index: HTMLDetailsElement, reducedMotion: MediaQueryList) {
  const targets: DecodeTarget[] = [];
  Array.from(index.querySelectorAll<HTMLElement>(".site-index__nav a")).forEach((row, rowIndex) => {
    row.querySelectorAll<HTMLElement>("span").forEach((span, spanIndex) => {
      const text = span.textContent ?? "";
      const delay = 320 + rowIndex * 70 + spanIndex * 40;
      targets.push({ element: span, text, delay, seed: rowIndex * 13 + spanIndex * 5 });
      // The row's hairline and highlight bar are timed by this decode; publish
      // the label's schedule so CSS draws them in lockstep with the text.
      if (spanIndex === 1) {
        row.style.setProperty("--decode-start", `${delay}ms`);
        row.style.setProperty("--decode-run", `${90 + (text.length - 1) * 26}ms`);
      }
    });
  });
  const ref = index.querySelector<HTMLElement>("[data-index-decode]");
  if (ref !== null) targets.push({ element: ref, text: ref.textContent ?? "", delay: 440, seed: 3 });
  let frame: number | null = null;

  const stop = (): void => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    targets.forEach((target) => {
      target.element.textContent = target.text;
    });
  };

  const play = (): void => {
    stop();
    if (reducedMotion.matches) return;
    const started = performance.now();
    const draw = (timestamp: number): void => {
      const elapsed = timestamp - started;
      let settled = true;
      for (const target of targets) {
        const local = elapsed - target.delay;
        if (local < 0) {
          settled = false;
          continue;
        }
        target.element.textContent = Array.from(target.text, (character, position) => {
          if (character === " ") return character;
          if (local >= 90 + position * 26) return character;
          const glyphIndex = target.seed + position * 7 + Math.floor(local / 48) * 3;
          return DECODE_GLYPHS[glyphIndex % DECODE_GLYPHS.length] ?? character;
        }).join("");
        if (local < 90 + (target.text.length - 1) * 26) settled = false;
      }
      if (settled) stop();
      else frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  };

  return { play, stop };
}

const STATUS_RESOLVED = "patch applied cleanly";

function createStatusDecode(element: HTMLElement, reducedMotion: MediaQueryList) {
  const resting = element.textContent ?? "";
  const decode = createDecode(element, reducedMotion);
  let applied = false;

  return {
    // Hysteresis so the caption doesn't flap at the threshold.
    update(progress: number): boolean {
      if (!applied && progress > 0.82) {
        applied = true;
        decode.decodeTo(STATUS_RESOLVED);
      } else if (applied && progress < 0.62) {
        applied = false;
        decode.decodeTo(resting);
      }
      return applied;
    },
  };
}

type ScrollRailHooks = {
  readonly getScroll: () => number;
  readonly getLimit: () => number;
  readonly getHeight: () => number;
  readonly setScroll: (top: number) => void;
};

// The diff gutter rail: hairline track, ticks, EOF double-tick, a 3px thumb
// that is a pure function of the scroll position, and a mono ±percent label
// while hovered/dragged. Decoration for AT (aria-hidden); every native scroll
// mechanism keeps working underneath. Vertical for the document and case-view
// scrollers; axis "x" lays the same grammar under the mobile chip strips.
function createScrollRail(
  host: HTMLElement,
  variant: string,
  hooks: ScrollRailHooks,
  axis: "x" | "y" = "y",
) {
  const rail = document.createElement("div");
  rail.className = `scroll-rail scroll-rail--${variant}`;
  rail.setAttribute("aria-hidden", "true");
  const eof = document.createElement("span");
  eof.className = "scroll-rail__eof";
  const thumb = document.createElement("span");
  thumb.className = "scroll-rail__thumb";
  const label = document.createElement("span");
  label.className = "scroll-rail__label";
  rail.append(eof, thumb, label);
  host.append(rail);

  let ticks: HTMLElement[] = [];
  let thumbHeight = 0;
  let lastScroll = 0;
  let lastLabel = "";
  let sign = "+";
  let hovered = false;
  let dragging = false;

  const setTicks = (ratios: readonly number[]): void => {
    for (const tick of ticks) tick.remove();
    ticks = [];
    for (const ratio of ratios) {
      // The end-of-track anchor is drawn by the EOF double-tick already.
      if (ratio >= 0.999) continue;
      const tick = document.createElement("span");
      tick.className = "scroll-rail__tick";
      tick.style[axis === "y" ? "top" : "left"] = `${(ratio * 100).toFixed(3)}%`;
      rail.insertBefore(tick, eof);
      ticks.push(tick);
    }
  };

  const update = (): void => {
    const limit = Math.max(1, hooks.getLimit());
    const height = hooks.getHeight();
    const scroll = Math.min(limit, Math.max(0, hooks.getScroll()));
    const nextThumbHeight = Math.max(28, Math.round((height / (limit + height)) * height));
    if (nextThumbHeight !== thumbHeight) {
      thumbHeight = nextThumbHeight;
      thumb.style[axis === "y" ? "height" : "width"] = `${thumbHeight}px`;
    }
    const y = (scroll / limit) * (height - thumbHeight);
    const transform = axis === "y"
      ? `translate3d(0, ${y.toFixed(1)}px, 0)`
      : `translate3d(${y.toFixed(1)}px, 0, 0)`;
    thumb.style.transform = transform;
    if (scroll !== lastScroll) sign = scroll > lastScroll ? "+" : "-";
    lastScroll = scroll;
    // Quiet diff semantics: percent scrolled, sign from scroll direction.
    // Updated only while visible and only on change.
    if (!hovered && !dragging) return;
    label.style.transform = transform;
    const text = sign + String(Math.round((scroll / limit) * 100)).padStart(3, "0");
    if (text !== lastLabel) {
      lastLabel = text;
      label.textContent = text;
    }
  };

  // Drag is 1:1 under the pointer — the engine applies immediate scrolls
  // synchronously, so update() right after reads the settled position.
  const applyPointer = (client: number): void => {
    const bounds = rail.getBoundingClientRect();
    const along = axis === "y" ? bounds.height : bounds.width;
    const start = axis === "y" ? bounds.top : bounds.left;
    const travel = Math.max(1, along - thumbHeight);
    const ratio = clamp((client - start - thumbHeight / 2) / travel);
    hooks.setScroll(ratio * Math.max(1, hooks.getLimit()));
    update();
  };

  rail.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging = true;
    rail.dataset.dragging = "true";
    rail.setPointerCapture(event.pointerId);
    applyPointer(axis === "y" ? event.clientY : event.clientX);
  });
  rail.addEventListener("pointermove", (event) => {
    if (dragging) applyPointer(axis === "y" ? event.clientY : event.clientX);
  });
  const release = (): void => {
    dragging = false;
    delete rail.dataset.dragging;
  };
  rail.addEventListener("pointerup", release);
  rail.addEventListener("pointercancel", release);
  rail.addEventListener("pointerenter", () => {
    hovered = true;
    update();
  });
  rail.addEventListener("pointerleave", () => {
    hovered = false;
  });

  update();
  return { update, setTicks, element: rail };
}

// Beat sections rest wherever a landing puts them: --beat is a pure scroll
// scrub, so an edge landing is a stable half-printed composition. Land a
// third into the beat instead — the same dial the work directory uses
// (project-index.ts beatLandingFor). #work resolves to the intro, beat 0 of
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

export function startSiteChrome(): void {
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
  const glyphTitle = createContactGlyphTitle(contactTitle);
  const indexLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-index-target]"));
  const journeyNodes = Array.from(document.querySelectorAll<HTMLElement>("[data-journey]"));
  if (journeyNodes.length !== JOURNEY_STATES.length) return;

  startMenuField();
  const indexReveal = createIndexReveal(index, reducedMotion);
  const footerStatus = requiredElement("[data-footer-status]", HTMLElement);
  const statusDecode = createStatusDecode(footerStatus, reducedMotion);
  const identityLine = requiredElement(".site-footer__identity", HTMLElement);
  const identitySpan = requiredElement(".site-footer__identity > span:last-child", HTMLElement);
  const identityText = identitySpan.textContent ?? "";
  // Pin the accessible name so the decode's glyph churn never reaches AT
  // (same rule as bindGlyphRoll's control pinning).
  identitySpan.setAttribute("aria-label", identityText);
  const identityDecode = createDecode(identitySpan, reducedMotion);
  let endingSigned = false;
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
  window.addEventListener("b4r7x:ending-progress", (event) => {
    if (!isEndingProgressEvent(event)) return;
    syncStatus(event.detail.progress);
  });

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
  caseView.addEventListener("scroll", () => caseRail.update(), { passive: true });
  // Media loads reflow the case body after open; remeasure when it grows.
  new ResizeObserver(() => {
    if (root.dataset.caseOpen !== "true") return;
    syncCaseTicks();
    caseRail.update();
  }).observe(caseContent);

  // The mobile chip strips (system stages / registry entries) scroll sideways
  // and keep only the edge-fade attributes the mask reads — the horizontal
  // scroll-rail widget was retired 2026-07-17 (user-directed: its track drew
  // a second hairline under the strip's own border, "podwójne linie"); the
  // edge fades and the cut-off chips carry the scroll affordance alone.
  const stripSyncs = [
    requiredElement("#case-steps", HTMLElement),
    requiredElement("#case-registry-list", HTMLElement),
  ].map((strip) => {
    const sync = (): void => {
      const limit = strip.scrollWidth - strip.clientWidth;
      strip.dataset.atStart = String(strip.scrollLeft <= 1);
      strip.dataset.atEnd = String(strip.scrollLeft >= limit - 1);
    };
    strip.addEventListener("scroll", sync, { passive: true });
    // Chips are repopulated per project without resizing the strip's own box,
    // so watch the children directly.
    new MutationObserver(sync).observe(strip, { childList: true });
    sync();
    return sync;
  });
  const syncStripRails = (): void => stripSyncs.forEach((sync) => sync());

  document.querySelectorAll<HTMLElement>(".site-index__nav a > span:last-child")
    .forEach((label) => bindGlyphRoll(label, reducedMotion));
  document.querySelectorAll<HTMLElement>(".site-footer__actions a > span:first-child")
    .forEach((label) => bindGlyphRoll(label, reducedMotion));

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
    window.setTimeout(finish, 340);
  };

  // The summary's native toggle would shut the details instantly; while open,
  // route it through the animated close instead.
  indexToggle.addEventListener("click", (event) => {
    if (!index.open) return;
    event.preventDefault();
    closeIndex(false);
  });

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

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", () => {
    anchors = measureJourney(journeyNodes);
    syncRootTicks();
    if (root.dataset.caseOpen === "true") {
      syncCaseTicks();
      caseRail.update();
      syncStripRails();
    }
    glyphTitle.resize();
    requestUpdate();
  });
  reducedMotion.addEventListener("change", requestUpdate);
  window.addEventListener("b4r7x:material-preview", (event) => {
    if (!(event instanceof CustomEvent)) return;
    materialModeOverride = typeof event.detail === "string" ? event.detail : null;
    requestUpdate();
  });

  skipLink.addEventListener("click", () => {
    // Native hash navigation, but instant — a smooth flight is hostile to
    // keyboard users mid-jump. A running Lenis flight would overwrite the
    // jump on its next frame, so abandon it before the default action; the
    // inline override is the same trick as restoreLocation.
    interruptEngineFlight();
    root.style.scrollBehavior = "auto";
    requestAnimationFrame(() => {
      root.style.removeProperty("scroll-behavior");
      main.focus({ preventScroll: true });
    });
  });

  // Hash flights travel through the scroll engine (CSS smooth is suppressed
  // while Lenis animates); the skip-link keeps its native instant jump — a
  // long smooth flight is hostile to keyboard users.
  document.addEventListener("click", (event) => {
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
  });

  index.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !index.open) return;
    event.preventDefault();
    closeIndex(true);
  });
  const restingNote = (): string => {
    const current = indexLinks.find((link) => link.hasAttribute("aria-current")) ?? indexLinks[0];
    return current?.dataset.indexNote ?? "";
  };

  index.addEventListener("toggle", () => {
    if (index.open) {
      root.dataset.indexOpen = "true";
      indexNote.textContent = restingNote();
      indexReveal.play();
    } else {
      delete root.dataset.indexOpen;
      indexReveal.stop();
    }
    dispatchEvent(new Event("scroll"));
  });

  indexLinks.forEach((link) => {
    link.addEventListener("click", () => closeIndex(false));
    const preview = (): void => {
      indexNote.textContent = link.dataset.indexNote ?? "";
    };
    link.addEventListener("pointerenter", preview);
    link.addEventListener("focus", preview);
  });
  indexNav.addEventListener("pointerleave", () => {
    indexNote.textContent = restingNote();
  });

  // The overlay fills the viewport, so "outside" clicks land on it; any
  // non-link press dismisses the index like the old outside-pointerdown did.
  indexOverlay.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a") === null) closeIndex(false);
  });
  index.addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (!index.open || !(next instanceof Node) || index.contains(next)) return;
    closeIndex(false);
  });

  document.addEventListener("pointerdown", (event) => {
    const target = event.target;
    if (!(target instanceof Node) || index.contains(target)) return;
    closeIndex(false);
  });

  new MutationObserver(() => {
    if (root.dataset.caseOpen !== "true") return;
    closeIndex(false);
    syncCaseTicks();
    caseRail.update();
    syncStripRails();
  }).observe(root, { attributes: true, attributeFilter: ["data-case-open"] });

  const canvas = document.querySelector("#experience-canvas");
  if (canvas instanceof HTMLCanvasElement) {
    canvas.addEventListener("webglcontextlost", () => {
      glyphTitle.setProgress(1, true);
    });
  }

  // External /#work and /#project-* landings (deep links, modifier clicks)
  // arrive via the browser's native fragment jump, which rests the pinned
  // beat mid-print at the section edge. The browser performs (and re-anchors)
  // that jump at its own pace through the intro's layout changes; every jump
  // emits a scroll event that parks the viewport exactly at the raw edge, so
  // re-dial to the beat on that signal. Reload scroll restoration lands away
  // from the edge and stays untouched; the first real user gesture ends the
  // landing phase.
  if (window.location.hash.length > 1) {
    const disarm = new AbortController();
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
      signal: disarm.signal,
    });
    for (const gesture of ["wheel", "touchstart", "keydown", "pointerdown"] as const) {
      window.addEventListener(gesture, () => disarm.abort(), { once: true, capture: true });
    }
  }

  update();
}
