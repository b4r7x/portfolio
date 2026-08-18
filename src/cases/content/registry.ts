import { gsap } from "gsap";
import type { PortfolioProject, RegistryEntry } from "../../shared/projects";
import { bindGlyphRoll, createDecode, type DecodeHandle, type GlyphRollHandle } from "../../shared/text-motion";

export type CaseRegistryHandle = {
  render(project: PortfolioProject): void;
  setReduced(value: boolean): void;
  reset(): void;
  dispose(): void;
};

type CaseRegistryOptions = {
  readonly root: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  // Focus writes stay controller-owned: children request a move, the
  // controller performs it.
  readonly moveFocus: (target: HTMLElement) => void;
};

function registryOf(project: PortfolioProject) {
  return "registry" in project ? project.registry : undefined;
}

function required<T extends HTMLElement>(root: ParentNode, selector: string, type: abstract new (...args: never[]) => T): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing registry element: ${selector}`);
  return element;
}

type RegistryRun = { readonly tag: string; readonly start: number; length: number };

// Contiguous runs of one tag, in source order. Contiguity — not a keyed merge —
// is what keeps DOM row order identical to entry order; activate() and the
// mobile stepper both index rows positionally.
function registryRuns(entries: readonly RegistryEntry[]): RegistryRun[] {
  const runs: RegistryRun[] = [];
  entries.forEach((entry, index) => {
    const open = runs.at(-1);
    if (open !== undefined && open.tag === entry.tag) open.length += 1;
    else runs.push({ tag: entry.tag, start: index, length: 1 });
  });
  return runs;
}

export function createCaseRegistry(options: CaseRegistryOptions): CaseRegistryHandle {
  const list = required(options.root, "#case-registry-list", HTMLElement);
  const detail = required(options.root, "#case-registry-detail", HTMLElement);
  const name = required(options.root, "#case-registry-name", HTMLElement);
  const locus = required(options.root, "#case-registry-locus", HTMLElement);
  const fields = required(options.root, "#case-registry-fields", HTMLElement);
  const position = required(options.root, "#case-registry-position", HTMLElement);
  const previous = required(options.root, "#case-registry-prev", HTMLButtonElement);
  const next = required(options.root, "#case-registry-next", HTMLButtonElement);
  const status = required(options.root, "#case-registry-status", HTMLElement);
  const eyebrow = required(options.root, "#case-registry-eyebrow", HTMLElement);
  const title = required(options.root, "#case-registry-title", HTMLElement);
  const caption = required(options.root, "#case-registry-caption", HTMLElement);
  const nav = required(options.root, "#case-registry-nav", HTMLElement);
  // The locus roll is a hover affordance, and a touch has no hover: there
  // pointerenter arrives with the tap that selects the chip, so the roll would
  // scramble the label under the finger — the chip's second line, and part of
  // the row's accessible name — for its whole 470ms run.
  const hoverCapable = window.matchMedia("(hover: hover)");
  let entries: readonly RegistryEntry[] = [];
  let activeIndex = 0;
  let grouped = false;
  let reduced = options.reducedMotion.matches;
  let decodes: DecodeHandle[] = [];
  let glyphRolls: GlyphRollHandle[] = [];
  let printTween: gsap.core.Tween | null = null;
  let disposed = false;

  const stopMotion = (): void => {
    if (printTween !== null) {
      printTween.kill();
      printTween = null;
      // kill() abandons the fade wherever it stood, and only onComplete runs
      // clearProps — a tear-down mid-arrival (setReduced, reset, dispose)
      // would otherwise freeze the panel translucent.
      fields.style.removeProperty("opacity");
    }
    for (const decode of decodes) decode.stop();
    decodes = [];
    for (const roll of glyphRolls) roll.dispose();
    glyphRolls = [];
  };
  const bindRolls = (): void => {
    if (!hoverCapable.matches) return;
    for (const element of list.querySelectorAll<HTMLElement>(".case-view__registry-loc")) {
      glyphRolls.push(bindGlyphRoll(element, options.reducedMotion, {
        pinLabel: false,
        resolveAtMs: 150,
        stepMs: 8,
        runMs: 470,
      }));
    }
  };

  const createRow = (entry: RegistryEntry, index: number): HTMLButtonElement => {
    const button = document.createElement("button");
    button.className = "case-view__registry-row";
    button.type = "button";
    button.id = `case-registry-row-${index}`;
    button.dataset.registryRow = String(index);
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", "case-registry-detail");
    if (entry.status !== undefined) button.dataset.registryStatus = entry.status;
    const plate = document.createElement("span");
    plate.className = "case-view__registry-plate";
    plate.setAttribute("aria-hidden", "true");
    button.append(plate);
    if (!grouped) {
      const tag = document.createElement("span");
      tag.className = "case-view__registry-tag";
      tag.textContent = entry.tag;
      button.append(tag);
    }
    const head = document.createElement("span");
    head.className = "case-view__registry-head";
    head.textContent = entry.head;
    // Empty: the dots are a background (registry.css), the same dot engine as
    // the work directory's and the footer's leaders.
    const leader = document.createElement("span");
    leader.className = "case-view__registry-leader";
    leader.setAttribute("aria-hidden", "true");
    const loc = document.createElement("span");
    loc.className = "case-view__registry-loc";
    loc.textContent = entry.locus;
    button.append(head, leader, loc);
    return button;
  };

  const recenter = (chip: HTMLElement | undefined): void => {
    if (chip === undefined || list.scrollWidth <= list.clientWidth) return;
    const inset = parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
    list.scrollTo({ left: chip.offsetLeft - inset, behavior: reduced ? "auto" : "smooth" });
  };
  const activate = (index: number, initial: boolean): void => {
    const entry = entries[index];
    if (entry === undefined) return;
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>("[data-registry-row]"));
    buttons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    detail.setAttribute("aria-labelledby", `case-registry-row-${index}`);
    const chip = document.createElement("span");
    chip.className = "case-view__registry-locus-tag";
    chip.textContent = entry.tag;
    const path = document.createElement("span");
    path.className = "case-view__registry-locus-path";
    path.textContent = entry.locus;
    const provenance = document.createElement("span");
    provenance.className = "case-view__registry-provenance";
    provenance.dataset.registryProvenance = entry.status ?? "unversioned";
    provenance.textContent = entry.status === undefined || entry.asOf === undefined ? "" : `${entry.status} · as of ${entry.asOf}`;
    name.textContent = entry.head;
    locus.replaceChildren(chip, path, provenance);
    const summary = document.createElement("p");
    summary.className = "case-view__registry-summary";
    summary.textContent = entry.title;
    fields.replaceChildren(summary, ...entry.fields.map((field) => {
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
    activeIndex = index;
    const value = `${String(index + 1).padStart(2, "0")} / ${String(entries.length).padStart(2, "0")}`;
    position.textContent = value;
    previous.setAttribute("aria-disabled", String(index === 0));
    next.setAttribute("aria-disabled", String(index === entries.length - 1));
    // A preference flipped after the case opened never reaches setReduced:
    // Chromium drops the `change` on the case controller's query list, the
    // behaviour src/cases/media/controller.ts documents and self-heals the same
    // way. The flag is reconciled from the query before it decides anything.
    reduced = options.reducedMotion.matches;
    if (!initial) recenter(buttons[index]);
    if (initial || reduced) return;
    printTween?.kill();
    // The panel arrives by ink, not by an edge (2026-08-17, the wipe became a
    // fade — after the hero blocks, controller/presentation.ts): a sweep
    // rule racing down the card on every arrow tap of the mobile stepper read
    // as a cursor of its own. Same 300ms clock as the decodes below, so the
    // switch stays one event; clearProps leaves the settled panel free of
    // inline paint.
    printTween = gsap.fromTo(fields, { opacity: 0 }, {
      opacity: 1,
      duration: 0.3,
      ease: "expo.out",
      clearProps: "opacity",
      overwrite: true,
      onComplete: () => { printTween = null; },
      onInterrupt: () => { printTween = null; },
    });
    for (const decode of decodes) decode.stop();
    decodes = [name, path, position].map((element) => createDecode(element, options.reducedMotion, { windowMs: 160 }));
    decodes[0]?.decodeTo(entry.head);
    decodes[1]?.decodeTo(entry.locus);
    decodes[2]?.decodeTo(value);
  };
  const onClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("[data-registry-row]");
    if (button === null) return;
    const index = Number(button.dataset.registryRow);
    if (Number.isInteger(index)) activate(index, false);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!(event.target instanceof HTMLButtonElement) || event.target.dataset.registryRow === undefined) return;
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>("[data-registry-row]"));
    const current = buttons.indexOf(event.target);
    let target = current;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") target = (current + 1) % buttons.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") target = (current - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = buttons.length - 1;
    else return;
    event.preventDefault();
    const targetButton = buttons[target];
    if (targetButton !== undefined) options.moveFocus(targetButton);
    activate(target, false);
  };
  const onNav = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("[data-registry-nav]");
    if (button === null || button.getAttribute("aria-disabled") === "true") return;
    const target = activeIndex + (button.dataset.registryNav === "next" ? 1 : -1);
    if (target < 0 || target >= entries.length) return;
    activate(target, false);
    status.textContent = `Entry ${target + 1} of ${entries.length}: ${entries[target]?.head ?? ""}`;
  };
  list.addEventListener("click", onClick);
  list.addEventListener("keydown", onKeyDown);
  nav.addEventListener("click", onNav);

  return {
    render(project): void {
      const registry = registryOf(project);
      if (registry === undefined) {
        options.root.hidden = true;
        entries = [];
        list.replaceChildren();
        return;
      }
      options.root.hidden = false;
      eyebrow.textContent = registry.eyebrow;
      title.textContent = registry.heading;
      caption.textContent = registry.caption;
      entries = registry.entries;
      stopMotion();
      const runs = registryRuns(entries);
      // Headers only earn their line when a run actually collects rows; a
      // registry whose every entry has its own tag (diffgazer's five lenses)
      // renders flat and keeps the tag inside the row.
      grouped = runs.length < entries.length;
      const nodes: HTMLElement[] = [];
      for (const run of runs) {
        if (grouped) {
          const header = document.createElement("p");
          header.className = "case-view__registry-group";
          header.dataset.registryGroup = run.tag;
          header.setAttribute("role", "presentation");
          header.setAttribute("aria-hidden", "true");
          header.textContent = `${run.tag} · ${String(run.length).padStart(2, "0")}`;
          nodes.push(header);
        }
        for (let index = run.start; index < run.start + run.length; index += 1) nodes.push(createRow(entries[index], index));
      }
      list.replaceChildren(...nodes);
      if (!reduced) bindRolls();
      list.scrollLeft = 0;
      activate(0, true);
    },
    setReduced(value): void {
      reduced = value;
      stopMotion();
      if (!value) bindRolls();
    },
    reset(): void {
      stopMotion();
      entries = [];
      activeIndex = 0;
      grouped = false;
      list.replaceChildren();
      fields.replaceChildren();
      locus.replaceChildren();
      name.textContent = "";
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      nav.removeEventListener("click", onNav);
      list.removeEventListener("keydown", onKeyDown);
      list.removeEventListener("click", onClick);
      stopMotion();
    },
  };
}
