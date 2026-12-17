import { projects } from "../../shared/projects";
import { entries } from "../chapters";
import { chapter, contents, formatPassage } from "../presentation";

const slots = Object.entries({
  meta: "small",
  title: "h2",
  body: ".body",
  note: ".aside",
  field: ".finding",
});
const maxFit = 3;
const eagerLimit = 12;

interface Rows {
  count: number;
  width: number;
  heights: number[];
}

function emptyRows(): Rows {
  return { count: 0, width: 0, heights: [] };
}

function shell() {
  const block = document.createElement("div");
  block.className = "leaf-ruler";
  block.inert = true;
  block.setAttribute("aria-hidden", "true");
  return block;
}

// Measure every entry in the live CSS column, including both versions of
// each finding. Reserving rows separately keeps the paragraph baseline
// fixed even when a preceding heading was two lines long.
function ruler(index: number, part: number, start: number, end: number) {
  const block = shell();
  const project = projects[index];
  for (let k = start; k < end; k++) {
    const sample = document.createElement("div");
    sample.className = "passage";
    sample.innerHTML = formatPassage(index, part, k);
    block.append(sample);
  }
  if (part === 1 && project.slug === "diffgazer" && project.registry) {
    const report = document.createElement("div");
    report.className = "report";
    for (const entry of project.registry.entries) {
      for (const field of entry.fields) {
        const finding = document.createElement("p");
        const span = document.createElement("span");
        finding.className = "finding";
        span.textContent = field.body;
        finding.append(span);
        report.append(finding);
      }
    }
    block.append(report);
  }
  return block;
}

function measure(paper: HTMLElement, index: number, part: number, rows: Rows, end: number) {
  const samples = ruler(index, part, rows.count, end);
  paper.append(samples);
  try {
    const width = paper.getBoundingClientRect().width;
    if (!width || (rows.count > 0 && rows.width !== width)) return false;
    slots.forEach(([, selector], k) => {
      let height = rows.heights[k] ?? 0;
      for (const node of samples.querySelectorAll(selector)) {
        height = Math.max(height, node.getBoundingClientRect().height);
      }
      rows.heights[k] = Math.ceil(height);
    });
    rows.width = width;
    rows.count = end;
    return true;
  } finally {
    samples.remove();
  }
}

function reserve(paper: HTMLElement, rows: Rows) {
  slots.forEach(([name], k) => paper.style.setProperty(`--leaf-${name}`, `${rows.heights[k]}px`));
}

function fitPaper(paper: HTMLElement, index: number, part: number, count: number, book: Rows[], size: number) {
  paper.dataset.fit = String(size);
  const cached = book[size];
  if (cached?.count === count) {
    reserve(paper, cached);
    const box = paper.getBoundingClientRect();
    if (cached.width === box.width) return box.height;
  }

  // A direct link or a quick turn can beat the idle passes. Complete any
  // missing rows before revealing a single line of type.
  let rows = cached && cached.count < count ? cached : undefined;
  if (!rows || !measure(paper, index, part, rows, count)) {
    rows = emptyRows();
    if (!measure(paper, index, part, rows, count)) return 0;
  }
  book[size] = rows;
  reserve(paper, rows);
  return paper.getBoundingClientRect().height;
}

function idle(run: () => void) {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(run, { timeout: 32 });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(run, 16);
  return () => window.clearTimeout(handle);
}

export function createLayout() {
  const narrow = matchMedia("(width < 760px), (width < calc(576px + 52.5svh))");
  const sideways = matchMedia("(height < 500px) and (orientation: landscape)");
  const registry = new Map<number, Rows[]>();
  let viewport = "";
  let fonts = document.fonts.ready;
  let revision = 0;
  let cancelIdle: (() => void) | undefined;

  function margins(file: HTMLElement) {
    const portrait = narrow.matches && !sideways.matches;
    const h = innerHeight;
    const nav = file.querySelector(".chapters")?.getBoundingClientRect();
    const stops = file.querySelector(".stations")?.getBoundingClientRect();
    const bar = document.getElementById("bar")?.getBoundingClientRect();
    const exhibit = file.querySelector("#exhibit")?.getBoundingClientRect();
    const compact = portrait && h < 478 && file.querySelector("#skill-directory");
    const floorY = compact ? h * 0.38 + 4 : portrait
      ? Math.max(stops?.bottom || 0, exhibit?.bottom || 0, h * (h < 646 ? 0.439 : 0.482)) + 3
      : Math.max(bar?.bottom || 0, 44) + (h < 350 ? 2 : 7);
    const endY = portrait || sideways.matches ? (nav?.top ?? h) - 3 : (stops?.top || h * 0.658) - 5;
    return { portrait, h, floorY, endY };
  }

  // FontFaceSet replaces its ready promise when a new set of fonts loads.
  // Cache only the rows of long, immutable registries, never their anchors.
  function ledger(index: number) {
    const view = [innerWidth, innerHeight, devicePixelRatio].join("/");
    if (viewport !== view || fonts !== document.fonts.ready) {
      registry.clear();
      viewport = view;
      fonts = document.fonts.ready;
    }
    let book = registry.get(index);
    if (!book) {
      book = [];
      registry.set(index, book);
    }
    return book;
  }

  function cancelPreparation() {
    revision++;
    cancelIdle?.();
    cancelIdle = undefined;
  }

  // Open on Overview with no synchronous probe. Each idle slice mounts a
  // few entries in an inert sibling and removes it before paint.
  function prepare(file: HTMLElement, index: number, count: number) {
    const ticket = revision;
    let fit = 0;

    function schedule() {
      if (ticket === revision) cancelIdle = idle(batch);
    }

    function batch() {
      if (ticket !== revision) return;
      cancelIdle = undefined;
      if (!file.isConnected || !file.querySelector(".facing")) return;
      if (document.fonts.status === "loading") {
        void document.fonts.ready.then(schedule);
        return;
      }
      const book = ledger(index);
      const rows = book[fit] ??= emptyRows();
      if (rows.count === count) return;
      const end = Math.min(rows.count + 6, count);
      const probe = shell();

      // Speculate about compact settings only on shallow screens. Live
      // layout still tries every size if the full page does not fit.
      const check = end === count && fit < maxFit && innerHeight < 640;
      if (check) {
        probe.innerHTML = chapter(index, 1) + contents(index, 1);
        const sample = probe.querySelector(".passage")!;
        sample.removeAttribute("aria-live");
        sample.innerHTML = formatPassage(index, 1, 0);
      } else {
        probe.innerHTML = '<div class="paper reading"></div>';
      }
      const paper = probe.firstElementChild as HTMLElement;
      paper.dataset.fit = String(fit);
      file.append(probe);
      try {
        if (!measure(paper, index, 1, rows, end)) {
          book.length = 0;
          return;
        }
        if (check) {
          reserve(paper, rows);
          const { floorY, endY } = margins(probe);
          if (paper.getBoundingClientRect().height > endY - floorY) fit++;
        }
      } finally {
        probe.remove();
      }
      if (rows.count < count || !book[fit]) schedule();
    }
    schedule();
  }

  function settleLeaf(file: HTMLElement) {
    cancelPreparation();
    const index = projects.findIndex(project => project.slug === file.dataset.project);
    if (index < 0) return;
    const part = Number(file.dataset.part);
    if (part === 0) {
      const count = entries(projects[index], 1);
      if (count > eagerLimit) prepare(file, index, count);
      return;
    }
    if (part !== 1 && part !== 2) return;
    const paper = file.querySelector<HTMLElement>(".paper.reading");
    if (!paper) return;
    const count = entries(projects[index], part);
    const cache = part === 1 && count > eagerLimit && document.fonts.status === "loaded";
    const book = cache ? ledger(index) : [];
    let height = fitPaper(paper, index, part, count, book, 0);
    if (!height) return;
    const { portrait, h, floorY, endY } = margins(file);
    paper.style.setProperty("--leaf-space", `${endY - floorY}px`);
    for (let size = 1; size <= maxFit && height > endY - floorY; size++) {
      height = fitPaper(paper, index, part, count, book, size);
    }

    // Both reading chapters share one upper edge. Allow it to rise only
    // when the available height cannot accommodate the full page.
    const aim = h * (portrait ? (h < 646 ? 0.46 : h < 760 ? 0.52 : 0.555) : 0.195);
    const top = Math.floor(Math.max(floorY, Math.min(aim, endY - height)));
    paper.style.setProperty("--leaf-top", `${top}px`);
  }

  function dispose() {
    cancelPreparation();
    registry.clear();
  }

  return { settleLeaf, dispose };
}
