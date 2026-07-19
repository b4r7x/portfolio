import type { PortfolioProject } from "../../shared/projects";
import { createDecode, type DecodeHandle } from "../../shared/text-motion";

export type CaseSystemStepsHandle = {
  render(project: PortfolioProject): void;
  setActive(index: number): void;
  setReduced(value: boolean): void;
  reset(): void;
  dispose(): void;
};

export type CaseSystemStepsOptions = {
  readonly root: HTMLElement;
  readonly reducedMotion: MediaQueryList;
  // Focus writes stay controller-owned: children request a move, the
  // controller performs it.
  readonly moveFocus: (target: HTMLElement) => void;
  readonly onStepChanged: (index: number) => void;
};

function required<T extends HTMLElement>(root: ParentNode, selector: string, type: abstract new (...args: never[]) => T): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing system-step element: ${selector}`);
  return element;
}

export function createSystemSteps(options: CaseSystemStepsOptions): CaseSystemStepsHandle {
  const list = required(options.root, "#case-steps", HTMLElement);
  const panel = required(options.root, "#case-step-panel", HTMLElement);
  const position = required(options.root, "#case-step-position", HTMLElement);
  const nav = required(options.root, "#case-step-nav", HTMLElement);
  const previous = required(options.root, "#case-step-prev", HTMLButtonElement);
  const next = required(options.root, "#case-step-next", HTMLButtonElement);
  const status = required(options.root, "#case-step-status", HTMLElement);
  const body = required(options.root, "#case-step-body", HTMLElement);
  const title = required(options.root, "#case-step-title", HTMLElement);
  const detail = required(options.root, "#case-step-detail", HTMLElement);
  let project: PortfolioProject | null = null;
  let activeIndex = 0;
  let reduced = options.reducedMotion.matches;
  let decode: DecodeHandle | null = null;
  let bodyAnimation: Animation | null = null;
  let disposed = false;

  const stopMotion = (): void => {
    decode?.stop();
    decode = null;
    bodyAnimation?.cancel();
    bodyAnimation = null;
  };

  const recenter = (chip: HTMLElement | undefined): void => {
    if (chip === undefined || list.scrollWidth <= list.clientWidth) return;
    const inset = parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
    const limit = list.scrollWidth - list.clientWidth;
    const listBounds = list.getBoundingClientRect();
    const chipBounds = chip.getBoundingClientRect();
    const clearLeft = listBounds.left + (list.scrollLeft <= 1 ? 0 : inset);
    const clearRight = listBounds.right - (list.scrollLeft >= limit - 1 ? 0 : inset);
    if (chipBounds.left >= clearLeft && chipBounds.right <= clearRight) return;
    list.scrollTo({
      left: list.scrollLeft + chipBounds.left - listBounds.left - inset,
      behavior: reduced ? "auto" : "smooth",
    });
  };
  const activate = (index: number, initial: boolean): void => {
    const step = project?.system[index];
    if (step === undefined || project === null) return;
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>("[data-case-step]"));
    buttons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", `case-step-${index}`);
    position.textContent = `${String(index + 1).padStart(2, "0")} / ${String(project.system.length).padStart(2, "0")}`;
    title.textContent = step.title;
    detail.textContent = step.detail;
    activeIndex = index;
    previous.setAttribute("aria-disabled", String(index === 0));
    next.setAttribute("aria-disabled", String(index === project.system.length - 1));
    options.onStepChanged(index);
    if (!initial) recenter(buttons[index]);
    if (initial || reduced) return;
    decode ??= createDecode(position, options.reducedMotion, { windowMs: 160 });
    decode.decodeTo(position.textContent ?? "");
    bodyAnimation?.cancel();
    bodyAnimation = body.animate(
      [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0)" }],
      { duration: 300, easing: "ease-out" },
    );
    bodyAnimation.addEventListener("finish", () => { bodyAnimation = null; }, { once: true });
    bodyAnimation.addEventListener("cancel", () => { bodyAnimation = null; }, { once: true });
  };
  const onClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("[data-case-step]");
    const index = Number(button?.dataset.caseStep);
    if (Number.isInteger(index)) activate(index, false);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!(event.target instanceof HTMLButtonElement) || event.target.dataset.caseStep === undefined) return;
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>("[data-case-step]"));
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
    if (!(event.target instanceof Element) || project === null) return;
    const button = event.target.closest<HTMLButtonElement>("[data-step-nav]");
    if (button === null || button.getAttribute("aria-disabled") === "true") return;
    const target = activeIndex + (button.dataset.stepNav === "next" ? 1 : -1);
    if (target < 0 || target >= project.system.length) return;
    activate(target, false);
    status.textContent = `Stage ${target + 1} of ${project.system.length}: ${project.system[target]?.title ?? ""}`;
  };
  list.addEventListener("click", onClick);
  list.addEventListener("keydown", onKeyDown);
  nav.addEventListener("click", onNav);

  return {
    render(nextProject): void {
      project = nextProject;
      list.replaceChildren(...nextProject.system.map((step, index) => {
        const button = document.createElement("button");
        button.className = "case-view__step";
        button.type = "button";
        button.id = `case-step-${index}`;
        button.dataset.caseStep = String(index);
        button.setAttribute("role", "tab");
        button.setAttribute("aria-controls", "case-step-panel");
        const [number = "", key = ""] = step.label.split("/").map((part) => part.trim());
        for (const [className, value] of [["case-view__step-num", number], ["case-view__step-key", key], ["case-view__step-title", step.title]]) {
          const span = document.createElement("span");
          span.className = className;
          span.textContent = value;
          button.append(span);
        }
        return button;
      }));
      list.scrollLeft = 0;
      activate(0, true);
    },
    setActive(index): void { activate(index, false); },
    setReduced(value): void { reduced = value; if (value) stopMotion(); },
    reset(): void { stopMotion(); project = null; list.replaceChildren(); },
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
