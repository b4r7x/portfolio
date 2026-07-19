import { gsap } from "gsap";
import type { PortfolioProject, RegistryEntry } from "../../shared/projects";
import { bindGlyphRoll, createDecode, type DecodeHandle, type GlyphRollHandle } from "../../shared/text-motion";

export type CaseRegistryHandle = {
  render(project: PortfolioProject): void;
  setActive(index: number): void;
  setReduced(value: boolean): void;
  reset(): void;
  dispose(): void;
};

export type CaseRegistryOptions = {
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

export function createCaseRegistry(options: CaseRegistryOptions): CaseRegistryHandle {
  const list = required(options.root, "#case-registry-list", HTMLElement);
  const detail = required(options.root, "#case-registry-detail", HTMLElement);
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
  let entries: readonly RegistryEntry[] = [];
  let activeIndex = 0;
  let reduced = options.reducedMotion.matches;
  let decodes: DecodeHandle[] = [];
  let glyphRolls: GlyphRollHandle[] = [];
  let printTween: gsap.core.Tween | null = null;
  let disposed = false;

  const stopMotion = (): void => {
    printTween?.kill();
    printTween = null;
    for (const decode of decodes) decode.stop();
    decodes = [];
    for (const roll of glyphRolls) roll.dispose();
    glyphRolls = [];
  };
  const bindRolls = (): void => {
    for (const element of list.querySelectorAll<HTMLElement>(".case-view__registry-loc")) {
      glyphRolls.push(bindGlyphRoll(element, options.reducedMotion, {
        pinLabel: false,
        resolveAtMs: 150,
        stepMs: 8,
        runMs: 470,
      }));
    }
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
    const head = document.createElement("span");
    head.className = "case-view__registry-locus-head";
    head.textContent = entry.head;
    const path = document.createElement("span");
    path.className = "case-view__registry-locus-path";
    path.textContent = entry.locus;
    const provenance = document.createElement("span");
    provenance.className = "case-view__registry-provenance";
    provenance.dataset.registryProvenance = entry.status ?? "unversioned";
    provenance.textContent = entry.status === undefined || entry.asOf === undefined ? "" : `${entry.status} · as of ${entry.asOf}`;
    locus.replaceChildren(chip, head, path, provenance);
    fields.replaceChildren(...entry.fields.map((field) => {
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
    if (!initial) recenter(buttons[index]);
    if (initial || reduced) return;
    printTween?.kill();
    printTween = gsap.fromTo(fields, { "--print-y": 0 }, {
      "--print-y": 1,
      duration: 0.3,
      ease: "expo.out",
      overwrite: true,
      onComplete: () => { printTween = null; },
      onInterrupt: () => { printTween = null; },
    });
    for (const decode of decodes) decode.stop();
    decodes = [head, path, position].map((element) => createDecode(element, options.reducedMotion, { windowMs: 160 }));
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
      options.root.dataset.registryKind = registry.kind;
      eyebrow.textContent = registry.eyebrow;
      title.textContent = registry.heading;
      caption.textContent = registry.caption;
      entries = registry.entries;
      stopMotion();
      list.replaceChildren(...entries.map((entry, index) => {
        const button = document.createElement("button");
        button.className = "case-view__registry-row";
        button.type = "button";
        button.id = `case-registry-row-${index}`;
        button.dataset.registryRow = String(index);
        button.setAttribute("role", "tab");
        button.setAttribute("aria-controls", "case-registry-detail");
        if (entry.status !== undefined) button.dataset.registryStatus = entry.status;
        const values = [entry.tag, entry.head, entry.title, entry.locus];
        values.forEach((value, valueIndex) => {
          const span = document.createElement("span");
          span.className = ["case-view__registry-tag", "case-view__registry-head", "case-view__registry-title-line", "case-view__registry-loc"][valueIndex] ?? "";
          span.textContent = value;
          button.append(span);
        });
        return button;
      }));
      if (!reduced) bindRolls();
      list.scrollLeft = 0;
      activate(0, true);
    },
    setActive(index): void { activate(index, false); },
    setReduced(value): void {
      reduced = value;
      stopMotion();
      if (!value) bindRolls();
    },
    reset(): void {
      stopMotion();
      entries = [];
      activeIndex = 0;
      list.replaceChildren();
      fields.replaceChildren();
      locus.replaceChildren();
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
