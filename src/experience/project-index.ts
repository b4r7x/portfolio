import { buildProjectUrl, isUnmodifiedPrimaryClick } from "./case-routing";
import { PROJECTS } from "./data";
import { scrollToPosition } from "./scroll-engine";
import {
  measureWorkStage,
  workBeatLanding,
  workBeatOf,
  workBeatStart,
} from "./work-stage";

const DECODE_GLYPHS = "</>=~#+:*.-|\\";
const RESTING_GLYPHS = "index b4r7x..2026";

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing element: #${id}`);
  return element;
}

function randomGlyph(): string {
  return DECODE_GLYPHS[Math.floor(Math.random() * DECODE_GLYPHS.length)] ?? "#";
}

function closestRow(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>("[data-directory-project]");
}

type Readout = {
  readonly root: HTMLElement;
  readonly glyphs: HTMLElement;
  readonly caption: HTMLElement;
};

function findReadout(): Readout | null {
  const root = document.querySelector<HTMLElement>("[data-work-readout]");
  const glyphs = document.querySelector<HTMLElement>("[data-work-glyphs]");
  const caption = document.querySelector<HTMLElement>("[data-work-caption]");
  if (root === null || glyphs === null || caption === null) return null;
  return { root, glyphs, caption };
}

// The directory reads as a registry: one shared highlight bar slides to the
// hovered/focused row and a readout ASCII-decodes that project's glyph phrase.
function wireDirectory(directory: HTMLElement, readout: Readout | null): void {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hoverCapable = window.matchMedia("(hover: hover)");
  let decodeFrame = 0;
  let activeRow: HTMLElement | null = null;

  const decodePhrase = (phrase: string): void => {
    if (readout === null) return;
    cancelAnimationFrame(decodeFrame);
    if (reducedMotion.matches) {
      readout.glyphs.textContent = phrase;
      return;
    }
    const start = performance.now();
    const duration = 360;
    const render = (now: number): void => {
      const progress = Math.min(1, (now - start) / duration);
      const revealed = Math.floor(progress * phrase.length);
      let out = "";
      for (let index = 0; index < phrase.length; index += 1) {
        const char = phrase[index] ?? "";
        out += index < revealed || char === "/" || char === " " ? char : randomGlyph();
      }
      readout.glyphs.textContent = out;
      if (progress < 1) decodeFrame = requestAnimationFrame(render);
      else readout.glyphs.textContent = phrase;
    };
    decodeFrame = requestAnimationFrame(render);
  };

  const activate = (row: HTMLElement): void => {
    if (row === activeRow) return;
    activeRow?.classList.remove("is-active");
    activeRow = row;
    row.classList.add("is-active");
    directory.style.setProperty("--active-y", `${row.offsetTop}px`);
    directory.style.setProperty("--active-h", `${row.offsetHeight}px`);
    directory.dataset.active = "true";
    if (readout !== null) {
      readout.root.dataset.active = "true";
      readout.caption.textContent = row.dataset.readoutCaption ?? "";
      decodePhrase(row.dataset.readoutPhrase ?? "");
    }
  };

  const clear = (): void => {
    if (activeRow === null) return;
    activeRow.classList.remove("is-active");
    activeRow = null;
    delete directory.dataset.active;
    if (readout !== null) {
      cancelAnimationFrame(decodeFrame);
      delete readout.root.dataset.active;
      readout.glyphs.textContent = RESTING_GLYPHS;
      readout.caption.textContent = "";
    }
  };

  if (hoverCapable.matches) {
    directory.addEventListener("pointerover", (event) => {
      const row = closestRow(event.target);
      if (row !== null) activate(row);
    });
    directory.addEventListener("pointerleave", clear);
  }

  directory.addEventListener("focusin", (event) => {
    const row = closestRow(event.target);
    if (row !== null) activate(row);
  });
  directory.addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !directory.contains(next)) clear();
  });

  if (readout !== null) readout.glyphs.textContent = RESTING_GLYPHS;
}

type Beat = {
  readonly root: HTMLElement;
  start: number;
  span: number;
  value: number;
};

// Beat scrub: scroll scrubs `--beat` (0..1 across each beat's travel) on the
// root. The work-intro and the project articles are stacked layers inside
// the ONE pinned work stage, so each root's travel is its slice of the
// container's time axis (work-stage.ts; the intro is beat 0). The private
// sticky-travel branch below only serves the static fallback layout, where
// the intro still owns its own N6 pin. The copy reveal itself is the shared
// journey fade (journey-copy-motion.ts) — the same grammar as the
// material-instrument beat, mirrored into the Troika mask per frame —
// `--beat` is the observable travel channel the beat probes read. Reduced
// motion never engages: the copy is simply present.
function wireBeatScrub(roots: readonly HTMLElement[]): void {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let beats: Beat[] = [];
  let frame = 0;

  const measure = (): void => {
    const geometry = measureWorkStage();
    beats = roots.flatMap((root) => {
      const beat = geometry === null ? -1 : geometry.articles.indexOf(root);
      if (beat !== -1 && geometry !== null) {
        return [{ root, start: workBeatStart(geometry, beat), span: geometry.slice, value: -1 }];
      }
      const body = root.querySelector<HTMLElement>(".work-intro__copy");
      if (body === null) return [];
      const offset = Number.parseFloat(getComputedStyle(body).top) || 0;
      const travel = root.offsetHeight - body.offsetHeight;
      if (travel <= 1) return [];
      const start = window.scrollY + root.getBoundingClientRect().top - offset;
      return [{ root, start, span: travel, value: -1 }];
    });
  };

  const apply = (): void => {
    frame = 0;
    const y = window.scrollY;
    for (const beat of beats) {
      const value = Math.min(1, Math.max(0, (y - beat.start) / beat.span));
      if (Math.abs(value - beat.value) < 0.002) continue;
      beat.value = value;
      beat.root.style.setProperty("--beat", value.toFixed(3));
    }
  };

  const schedule = (): void => {
    if (frame === 0) frame = requestAnimationFrame(apply);
  };
  const remeasure = (): void => {
    measure();
    schedule();
  };

  const start = (): void => {
    measure();
    apply();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure);
  };
  const stop = (): void => {
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", remeasure);
    cancelAnimationFrame(frame);
    frame = 0;
    for (const root of roots) root.style.removeProperty("--beat");
  };

  reducedMotion.addEventListener("change", (event) => {
    if (event.matches) stop();
    else start();
  });
  if (!reducedMotion.matches) start();
}

// The directory dials into the BEAT on the stage's time axis, not the
// section edge: a plain anchor jump would land at the container top, where
// only the first beat has engaged. Land a third into the beat's slice —
// title and lede printed, facts still arriving under the scrub. href keeps
// the native fallback; the static fallback layout centers the article.
function beatLandingFor(slug: string): number | null {
  const geometry = measureWorkStage();
  if (geometry !== null) {
    const beat = workBeatOf(geometry, slug);
    if (beat !== null) return workBeatLanding(geometry, beat);
  }
  const article = document.getElementById(`project-${slug}`);
  if (!(article instanceof HTMLElement)) return null;
  const top = window.scrollY + article.getBoundingClientRect().top;
  return Math.max(0, top - (window.innerHeight - article.offsetHeight) / 2);
}

export function renderProjectIndex(): void {
  const index = requiredElement("project-index");
  const directory = requiredElement("work-directory");
  // Layer 0 of the pinned stage — it must survive the article render below.
  const intro = index.querySelector<HTMLElement>(".work-intro");

  const bar = document.createElement("span");
  bar.className = "work-directory__bar";
  bar.setAttribute("aria-hidden", "true");

  const directoryLinks = PROJECTS.map((project, projectIndex) => {
    const link = document.createElement("a");
    link.href = `#project-${project.slug}`;
    link.dataset.directoryProject = project.slug;
    link.dataset.readoutPhrase = project.visual.phrase;
    link.dataset.readoutCaption = project.description;

    const position = document.createElement("span");
    position.className = "work-directory__index";
    position.textContent = String(projectIndex + 1).padStart(2, "0");

    const entry = document.createElement("span");
    entry.className = "work-directory__entry";
    const name = document.createElement("strong");
    name.className = "work-directory__name";
    name.textContent = project.name;
    const leader = document.createElement("span");
    leader.className = "work-directory__leader";
    leader.setAttribute("aria-hidden", "true");
    const status = document.createElement("span");
    status.className = "work-directory__status";
    status.textContent = `${project.status} / ${project.year}`;
    entry.append(name, leader, status);

    link.append(position, entry);
    return link;
  });
  const articles = PROJECTS.map((project, projectIndex) => {
    const article = document.createElement("article");
    article.className = "project";
    article.id = `project-${project.slug}`;
    article.dataset.project = project.slug;
    article.dataset.journey = "";

    const body = document.createElement("div");
    body.className = "project__body";
    body.dataset.journeyCopy = "";

    const open = document.createElement("a");
    open.className = "project__open";
    open.href = buildProjectUrl(project.slug).toString();
    open.dataset.caseTrigger = project.slug;

    const meta = document.createElement("p");
    meta.className = "project__meta";
    const serial = document.createElement("span");
    serial.textContent = `${String(projectIndex + 1).padStart(2, "0")} / ${String(PROJECTS.length).padStart(2, "0")}`;
    const year = document.createElement("span");
    year.textContent = project.year;
    const status = document.createElement("span");
    status.textContent = project.status;
    meta.append(serial, year, status);

    const title = document.createElement("h3");
    title.textContent = project.name;
    const description = document.createElement("p");
    description.className = "project__description";
    description.textContent = project.description;

    const facts = document.createElement("dl");
    facts.className = "project__preview-facts";
    for (const [term, value] of project.facts) {
      const fact = document.createElement("div");
      const name = document.createElement("dt");
      name.textContent = term;
      const detail = document.createElement("dd");
      detail.textContent = value;
      fact.append(name, detail);
      facts.append(fact);
    }
    open.append(meta, title, description, facts);

    const actions = document.createElement("div");
    actions.className = "project__actions";
    const openLabel = document.createElement("a");
    openLabel.className = "project__open-label";
    openLabel.href = buildProjectUrl(project.slug).toString();
    openLabel.textContent = "Open project +";
    // No data-case-trigger here: the close-restore focus target and the e2e
    // locators expect exactly one trigger per slug (the card). Unmodified
    // primary clicks are forwarded to the card so the label opens the case
    // in-page; modifier clicks keep native link behavior.
    openLabel.addEventListener("click", (event) => {
      if (!isUnmodifiedPrimaryClick(event)) return;
      event.preventDefault();
      open.click();
    });
    actions.append(openLabel);

    if (project.href !== null) {
      const source = document.createElement("a");
      source.className = "project__link";
      source.href = project.href;
      source.target = "_blank";
      source.rel = "noreferrer";
      source.textContent = "Source +";
      actions.append(source);
    }
    // Reserved machine band (W2 lineage): on mobile the WebGL machine
    // contain-fits this rect. On the live pinned stage every body's band
    // takes IDENTICAL absolute geometry (work-stage.ts syncWorkBandTop), so
    // the machine slot never moves between beats; the static fallback keeps
    // it as a flow band under the copy. Desktop hides it.
    const stage = document.createElement("div");
    stage.className = "project__stage";
    stage.setAttribute("aria-hidden", "true");
    body.append(open, actions, stage);
    article.append(body);
    return article;
  });
  directory.replaceChildren(bar, ...directoryLinks);
  index.replaceChildren(...(intro === null ? articles : [intro, ...articles]));

  directory.addEventListener("click", (event) => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    const row = closestRow(event.target);
    const slug = row?.dataset.directoryProject;
    if (slug === undefined) return;
    const landing = beatLandingFor(slug);
    if (landing === null) return;
    event.preventDefault();
    scrollToPosition(landing);
  });

  // Keyboard access to the stacked layers: tabbing into a beat that is
  // elsewhere on the time axis dials the stage there (the directory grammar),
  // so focus never sits on invisible copy — the intro's directory rows
  // included, since its copy now pins across the whole axis. A focus landing
  // inside the beat's own slice (the case close restoring its trigger) never
  // re-scrolls.
  index.addEventListener("focusin", (event) => {
    if (!(event.target instanceof Element)) return;
    const layer = event.target.closest<HTMLElement>(".project, .work-intro");
    if (layer === null) return;
    const geometry = measureWorkStage();
    if (geometry === null) return;
    const beat = geometry.articles.indexOf(layer);
    if (beat === -1) return;
    const start = workBeatStart(geometry, beat);
    if (window.scrollY >= start && window.scrollY <= start + geometry.slice) return;
    scrollToPosition(workBeatLanding(geometry, beat));
  });

  wireDirectory(directory, findReadout());
  wireBeatScrub(intro === null ? articles : [intro, ...articles]);
}
