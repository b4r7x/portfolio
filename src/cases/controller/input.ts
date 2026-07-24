import type { ProjectSlug } from "../../shared/projects";
import { isProjectSlug } from "../routing";
import type { CaseHandoffHandle } from "../handoff";

const PREPARE_HOVER_MS = 120;

export type CaseInputHandle = {
  readonly handleTriggerIntent: (event: Event) => void;
  readonly handleTriggerIntentEnd: (event: Event) => void;
  readonly handleDialogKeydown: (event: KeyboardEvent) => void;
  dispose(): void;
};

type CaseInputOptions = {
  readonly view: HTMLElement;
  readonly handoff: CaseHandoffHandle;
  readonly prePopulate: (slug: ProjectSlug) => void;
  readonly close: () => void;
};

export function createCaseInput(options: CaseInputOptions): CaseInputHandle {
  let prepareTimer = 0;

  const handleTriggerIntent = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLAnchorElement>("[data-case-trigger]");
    const slug = trigger?.dataset.caseTrigger;
    if (!isProjectSlug(slug)) return;
    window.clearTimeout(prepareTimer);
    if (event.type === "focusin") {
      options.prePopulate(slug);
      return;
    }
    prepareTimer = window.setTimeout(() => options.prePopulate(slug), PREPARE_HOVER_MS);
  };

  const handleTriggerIntentEnd = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest("[data-case-trigger]");
    if (trigger === null) return;
    const related = event instanceof PointerEvent ? event.relatedTarget : null;
    if (related instanceof Node && trigger.contains(related)) return;
    window.clearTimeout(prepareTimer);
  };

  const handleDialogKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      const state = options.handoff.inspect().state;
      if (state === "armed") options.handoff.reset();
      else if (state !== "committed") options.close();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      options.view.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    ).filter((element) => element.getClientRects().length > 0 && !element.inert);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (first === undefined || last === undefined) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !options.view.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !options.view.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  return {
    handleTriggerIntent,
    handleTriggerIntentEnd,
    handleDialogKeydown,
    dispose(): void {
      window.clearTimeout(prepareTimer);
    },
  };
}
