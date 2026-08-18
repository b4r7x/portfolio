import type { PortfolioProject } from "../../shared/projects";
import { createDecode, type DecodeHandle } from "../../shared/text-motion";

export type CaseSystemStepsHandle = {
  render(project: PortfolioProject): void;
  setReduced(value: boolean): void;
  reset(): void;
  dispose(): void;
};

type CaseSystemStepsOptions = {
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

const STAGE_DURATION_MS = 300;
const STAGE_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const STAGE_TICK_MS = 60;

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
  const ghost = required(options.root, "#case-step-index", HTMLElement);
  let project: PortfolioProject | null = null;
  let activeIndex = 0;
  let reduced = options.reducedMotion.matches;
  let decode: DecodeHandle | null = null;
  let carriage: Animation[] = [];
  let tick: ReturnType<typeof setInterval> | null = null;
  let disposed = false;

  const stopCarriage = (): void => {
    for (const animation of carriage) animation.cancel();
    carriage = [];
    if (tick !== null) clearInterval(tick);
    tick = null;
    // cancel() returns opacity to its CSS resting value, but the tick's
    // intermediate digits are textContent — nothing restores those.
    // Repainting the live index here keeps a tear-down mid-jump (setReduced,
    // reset, dispose) from freezing the ghost on a digit that contradicts the
    // position readout.
    ghost.textContent = String(activeIndex + 1).padStart(2, "0");
  };

  const stopMotion = (): void => {
    decode?.stop();
    decode = null;
    stopCarriage();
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
    const from = activeIndex;
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>("[data-case-step]"));
    buttons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", `case-step-${index}`);
    position.textContent = `${String(index + 1).padStart(2, "0")} / ${String(project.system.length).padStart(2, "0")}`;
    ghost.textContent = String(index + 1).padStart(2, "0");
    title.textContent = step.title;
    detail.textContent = step.detail;
    activeIndex = index;
    previous.setAttribute("aria-disabled", String(index === 0));
    next.setAttribute("aria-disabled", String(index === project.system.length - 1));
    options.onStepChanged(index);
    // A preference flipped after the case opened never reaches setReduced:
    // Chromium drops the `change` on the case controller's query list, the
    // behaviour src/cases/media/controller.ts documents and self-heals the same
    // way. The flag is reconciled from the query before it decides anything.
    reduced = options.reducedMotion.matches;
    if (!initial) recenter(buttons[index]);
    // Ahead of the gate, not behind it: the reconcile above is exactly the
    // path where setReduced never fires, so an activation that takes the early
    // return is the one that has to tear down whatever the previous lane
    // change left running — otherwise a 300ms carriage keeps animating the
    // ghost and the body under `reduce`.
    stopCarriage();
    if (initial || reduced) return;
    decode ??= createDecode(position, options.reducedMotion, { windowMs: 160 });
    decode.decodeTo(position.textContent ?? "");
    // ONE carriage on ONE clock: the ghost index and the stage copy arrive by
    // ink alone (2026-08-18 ink-only reveals: no slide-in text anywhere
    // — the sideways travel is deleted), on the same 300ms structural curve
    // the lane rule rides, so the strip and the stage cannot read as two
    // events. Opacity only: nothing can widen the view's scrollable box.
    const direction = Math.sign(index - from) || 1;
    carriage = [ghost, body].map((element) => element.animate(
      [{ opacity: 0.25 }, { opacity: 1 }],
      { duration: STAGE_DURATION_MS, easing: STAGE_EASE },
    ));
    // A multi-stage jump counts through the stages it passes, 60ms each, with
    // the first intermediate painted on the activation frame — waiting for the
    // interval's first fire lets a jump read as a straight swap to anyone
    // sampling inside the first tick.
    if (Math.abs(index - from) < 2) return;
    let counted = from + direction;
    ghost.textContent = String(counted + 1).padStart(2, "0");
    tick = setInterval(() => {
      counted += direction;
      ghost.textContent = String(counted + 1).padStart(2, "0");
      if (counted !== index || tick === null) return;
      clearInterval(tick);
      tick = null;
    }, STAGE_TICK_MS);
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
