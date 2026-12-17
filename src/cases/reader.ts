import { Lifetime } from "../shared/lifetime";
import { number, projects } from "../shared/projects";
import { createCatalogue } from "./catalogue";
import { book, chapterAt, chapters, entries, locationOf, manualSkills, passageAt } from "./chapters";
import { createMedia } from "./media/exhibit";
import { chapter, contents, formatFinding, formatPassage, stationFor } from "./presentation";
import { bindScrolling } from "./scrolling";
import { createLayout } from "./typography/layout";
import { createTransition } from "./typography/transition";

type ReaderOptions = {
  dialog: HTMLElement;
  file: HTMLElement;
  reduced: boolean;
  coarse: boolean;
  attach: (file: HTMLElement) => void;
  pulse: () => void;
};

type ReaderState = {
  active: number;
  viewPage: number;
  pick: number;
  piece: number;
  position: number;
  passage: number;
  carrying: number;
  direction: number;
  advance: number;
};

type StepSource = "control" | "scroll";

export type Reader = ReturnType<typeof createReader>;

const restingPlaces = [0, 1.15, 2.38, 4.14];

function clamp(value: number) {
  return Math.max(0, Math.min(value, 1));
}

function smooth(start: number, end: number, value: number) {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

export function createReader(options: ReaderOptions) {
  const lifetime = new Lifetime();
  try {
    return connectReader(options, lifetime);
  } catch (error) {
    lifetime.rollback();
    throw error;
  }
}

function connectReader({ dialog, file, reduced, coarse, attach, pulse }: ReaderOptions, lifetime: Lifetime) {
  const travel = dialog.querySelector<HTMLElement>("#case-travel");
  if (!travel) throw new Error("Missing project scroll range");
  const travelStyle = travel.style;
  const layout = lifetime.own(createLayout());
  const transition = lifetime.own(createTransition());
  const media = lifetime.own(createMedia());
  const catalogue = createCatalogue(file);
  const state: ReaderState = {
    active: -1,
    viewPage: -1,
    pick: 0,
    piece: 0,
    position: 0,
    passage: 0,
    carrying: 0,
    direction: 1,
    advance: 0,
  };

  let viewport = window.innerHeight;
  let range: ReturnType<typeof book> | undefined;
  let depth = 0;
  let seekVersion = 0;
  let lastTop = 0;
  let origin = -1;
  let quiet = 0;
  let field = 0;
  let exhibit: ReturnType<typeof media.createExhibit> | undefined;

  const events = new AbortController();
  lifetime.defer(() => events.abort());
  const resetInput = bindScrolling(dialog, () => range?.stride ?? viewport, events.signal);

  function measureBook() {
    range = state.active < 0 ? undefined : book(projects[state.active], viewport, coarse);
    const extent = range?.extent ?? Math.round(chapters[4] * viewport);
    travelStyle.height = extent + "px";
  }

  // Audio samples native progress before the reader updates its motion.
  // During rotation the browser can clamp the old offset before resize runs.
  function sample() {
    if (!range) return;
    const top = dialog.scrollTop;
    state.position = top / range.extent;
    if (viewport === window.innerHeight) depth = range.position(top);
  }

  function settleLeaf() {
    if (state.active >= 0) layout.settleLeaf(file);
  }

  function resize(height: number) {
    const changed = viewport !== height;
    viewport = height;
    measureBook();
    if (!range) return;
    if (changed) {
      // Leave room before the end so rotation cannot open another project.
      dialog.scrollTop = Math.min(range.pixels(depth), range.extent - 2);
      lastTop = origin = dialog.scrollTop;
    }
    settleLeaf();
    catalogue.resizeDirectory();
  }

  function seekCase(position: number, next = false) {
    if (!range) return;
    resetInput(next);
    dialog.dataset.seek = String(++seekVersion);
    dialog.scrollTo({ top: range.pixels(position), behavior: "instant" });
    // A touch can trigger resize before the next animation frame.
    depth = range.position(dialog.scrollTop);
  }

  function readChapter(page: number) {
    if (!range) return;
    seekCase(locationOf(projects[state.active], page));
    pulse();
  }

  function report(index: number, source: StepSource | "field" = "field") {
    const host = file.querySelector<HTMLElement>(".report");
    if (!host) return;
    const finding = host.querySelector<HTMLElement>(".finding")!;
    // A change of passage already captures the old finding in the same turn.
    const reveal = source === "field" && finding.hasChildNodes() ? transition.turnLeaf(file) : undefined;
    field = index;
    const entry = projects[state.active].registry!.entries[state.pick];
    finding.innerHTML = formatFinding(entry.fields[field].body, source !== "scroll");
    host.querySelectorAll("button").forEach((button, k) => {
      button.setAttribute("aria-pressed", String(field === k));
    });
    reveal?.();
  }

  function step(index: number, source: StepSource = "control") {
    const { active, viewPage } = state;
    if (viewPage !== 1 && viewPage !== 2) return;
    const project = projects[active];
    const size = entries(project, viewPage);
    const pick = (index + size) % size;
    const seat = stationFor(active, viewPage, pick);
    const directory = manualSkills(project, viewPage);

    if (directory) catalogue.remember(project, pick);
    else if (source === "control" && pick !== state.pick) {
      seekCase(locationOf(project, viewPage, pick));
      lastTop = dialog.scrollTop;
    }
    state.pick = pick;
    state.piece = project.slug === "nuke-skills" && viewPage === 1 ? seat : pick;

    const area = file.querySelector<HTMLElement>(".passage")!;
    const reveal = area.childElementCount ? transition.turnLeaf(file) : undefined;
    if (directory) catalogue.closeDirectory();
    area.innerHTML = formatPassage(active, viewPage, pick);
    file.querySelectorAll("[data-station]").forEach((button, k) => {
      button.setAttribute("aria-pressed", String(k === seat));
    });
    file.querySelector(".pager span")!.textContent = number(pick) + " / " + number(size - 1);
    if (project.slug === "diffgazer" && viewPage === 1) report(field, source);
    exhibit?.setActive(pick);
    reveal?.();
  }

  function clearExhibit() {
    const current = exhibit;
    exhibit = undefined;
    current?.destroy();
  }

  function paintCase(page: number, position: number) {
    if (state.viewPage === page) return;
    const reveal = document.documentElement.dataset.ready && file.childElementCount
      ? transition.turnLeaf(file)
      : undefined;
    const keepFocus = file.contains(document.activeElement) && document.activeElement?.matches(":focus-visible");
    catalogue.closeDirectory(false);
    clearExhibit();
    const i = state.active;
    const project = projects[i];
    state.viewPage = page;
    state.piece = page === 0 ? -1 : 0;
    field = 0;
    file.dataset.part = String(page);
    file.dataset.project = project.slug;
    file.innerHTML = chapter(i, page) + contents(i, page);
    attach(file);

    if (page === 1 || page === 2) {
      const dock = file.querySelector<HTMLElement>("#exhibit");
      if (dock) exhibit = media.createExhibit(dock, project, step);
      const initial = manualSkills(project, page)
        ? catalogue.lastSkill(project)
        : passageAt(project, page, position);
      step(initial, "scroll");
    }

    settleLeaf();
    reveal?.();
    if (keepFocus) {
      file.querySelector<HTMLButtonElement>(".chapters [aria-current=true]")?.focus({ preventScroll: true });
    }
  }

  function open(index: number, next = false) {
    state.active = index;
    state.viewPage = -1;
    measureBook();
    seekCase(0, next);
    lastTop = state.position = state.passage = state.advance = 0;
    paintCase(0, depth);
  }

  function close() {
    transition.cancelLeaf();
    catalogue.closeDirectory(false);
    clearExhibit();
    if (state.viewPage === 0) state.piece = 0;
    state.active = state.viewPage = -1;
    range = undefined;
    delete file.dataset.turned;
  }

  function turn(by: number) {
    step(state.pick + by);
  }

  function arrow(direction: number) {
    const page = state.viewPage;
    if (page === 1 || page === 2) turn(direction);
    else readChapter(Math.max(0, Math.min(3, page + direction)));
  }

  function click(target: HTMLElement) {
    if (!range) return false;
    const data = target.dataset;
    if (data.chapter !== undefined) readChapter(Number(data.chapter));
    else if (data.enter !== undefined) readChapter(1);
    else if (data.browse !== undefined) {
      transition.cancelLeaf();
      catalogue.browse(projects[state.active].registry!.entries, state.pick, step);
    } else if (data.field !== undefined) report(Number(data.field));
    else if (data.station !== undefined) {
      step(Number(data.station));
      pulse();
    } else if (data.turn !== undefined) {
      turn(Number(data.turn));
      pulse();
    } else return false;
    return true;
  }

  // The text tracks the current stride exactly. Only the scene settles
  // toward a resting place when the reader stops scrolling.
  function update(dt: number) {
    if (!range) return false;
    const top = dialog.scrollTop;
    if (top > 0 && top >= dialog.scrollHeight - dialog.clientHeight - 1) return true;

    const change = top - lastTop;
    state.direction = Math.sign(change) || state.direction;
    lastTop = top;
    const speed = Math.min(1, Math.abs(change) / Math.max(1, 5200 * dt));
    state.carrying += (speed - state.carrying) * (change ? 0.46 : 0.12);

    const position = range.position(top);
    const page = chapterAt(position);
    paintCase(page, position);
    if (page === 1 || page === 2) {
      const project = projects[state.active];
      if (!manualSkills(project, page)) {
        const pick = passageAt(project, page, position);
        if (state.pick !== pick) step(pick, "scroll");
      }
      if (top !== origin || file.dataset.turned !== String(page)) {
        file.dataset.turned = String(page);
        const progress = (dialog.scrollTop % range.stride) / range.stride;
        file.querySelector<HTMLElement>(".pager span")!.style.setProperty("--read", String(progress));
      }
    } else if (file.dataset.turned) delete file.dataset.turned;

    if (top !== origin) {
      quiet = 0;
      origin = top;
    } else quiet += dt;
    const rest = page === 3 ? Math.max(position, restingPlaces[page]) : restingPlaces[page];
    const target = position + (rest - position) * smooth(0.32, 1.15, quiet);
    state.passage = reduced
      ? target
      : state.passage + (target - state.passage) * (1 - Math.exp(-dt * 13));
    state.advance = smooth(2.94, 4.1, state.passage);
    if (page === 3) {
      const progress = clamp((position - chapters[3]) / (chapters[4] - chapters[3]));
      file.querySelector<HTMLElement>(".continue i")!.style.setProperty("--progress", String(progress));
    }
    transition.draw();
    return false;
  }

  lifetime.defer(() => catalogue.closeDirectory(false));
  lifetime.defer(clearExhibit);

  return {
    state: state as Readonly<ReaderState>,
    media,
    open,
    close,
    sample,
    update,
    resize,
    readChapter,
    turn,
    step,
    arrow,
    click,
    settleLeaf,
    cancelLeaf: transition.cancelLeaf,
    closeDirectory: catalogue.closeDirectory,
    dispose: () => lifetime.dispose(),
  };
}
