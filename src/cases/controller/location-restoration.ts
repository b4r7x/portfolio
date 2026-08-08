import { interruptEngineFlight } from "../../shared/page-scroll";

type PendingScrollBehavior = Readonly<{
  root: HTMLElement;
  value: string;
  token: number;
}>;

export type CaseLocationRestorationHandle = {
  cancel(token?: number): void;
  restore(
    returnY: number,
    target: HTMLAnchorElement | null,
    token: number,
    quietFocus: boolean,
  ): void;
  parkAt(returnY: number): void;
  dispose(): void;
};

type CaseLocationRestorationOptions = {
  readonly isCurrent: (token: number) => boolean;
  readonly onReadyToFocus: (target: HTMLAnchorElement, quietFocus: boolean) => void;
};

export function createCaseLocationRestoration(
  options: CaseLocationRestorationOptions,
): CaseLocationRestorationHandle {
  let outerRaf = 0;
  let innerRaf = 0;
  let pendingScrollBehavior: PendingScrollBehavior | null = null;

  const cancel = (token?: number): void => {
    if (token !== undefined && pendingScrollBehavior?.token !== token) return;
    cancelAnimationFrame(outerRaf);
    cancelAnimationFrame(innerRaf);
    outerRaf = 0;
    innerRaf = 0;
    const pending = pendingScrollBehavior;
    pendingScrollBehavior = null;
    if (pending !== null) pending.root.style.scrollBehavior = pending.value;
  };

  const restore = (
    returnY: number,
    target: HTMLAnchorElement | null,
    token: number,
    quietFocus: boolean,
  ): void => {
    cancel();
    const root = document.documentElement;
    pendingScrollBehavior = {
      root,
      value: root.style.scrollBehavior,
      token,
    };
    root.style.scrollBehavior = "auto";
    window.scrollTo({ left: 0, top: returnY, behavior: "auto" });
    outerRaf = requestAnimationFrame(() => {
      if (!options.isCurrent(token)) {
        cancel(token);
        return;
      }
      outerRaf = 0;
      innerRaf = requestAnimationFrame(() => {
        if (!options.isCurrent(token)) {
          cancel(token);
          return;
        }
        innerRaf = 0;
        const pending = pendingScrollBehavior;
        if (pending?.token !== token) return;
        pendingScrollBehavior = null;
        pending.root.style.scrollBehavior = pending.value;
        if (target === null) return;
        options.onReadyToFocus(target, quietFocus);
        // The close must LEAVE the page on its return anchor: focusing the
        // card re-enters the work index's focusin correction, which glides
        // the page to the card's beat whenever the anchor sits outside it — a
        // whole-beat drift the user watches right after the blades lift
        // (2026-08-08). That correction serves USER focus travel; a restored
        // focus never needs it (a keyboard open glided into the slice before
        // Enter, so its return anchor is already inside). Kill the glide
        // before its first frame and re-pin unconditionally — "instant"
        // because the inline scroll-behavior override was handed back two
        // lines up, so "auto" would defer to the stylesheet's smooth.
        interruptEngineFlight();
        window.scrollTo({ left: 0, top: returnY, behavior: "instant" });
      });
    });
  };

  // The close re-pins the landing from inside its fully-closed hold, where the
  // scroll write is ALL that is wanted: the completion-time restore() a few
  // beats later still owns focus and the settling frames, and supersedes
  // anything armed here (2026-08-09). Nothing spans a frame, so the inline
  // scroll-behavior override is handed straight back rather than parked as
  // pending state for cancel() to unwind.
  const parkAt = (returnY: number): void => {
    const root = document.documentElement;
    const scrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo({ left: 0, top: returnY, behavior: "auto" });
    root.style.scrollBehavior = scrollBehavior;
  };

  return {
    cancel,
    restore,
    parkAt,
    dispose(): void {
      cancel();
    },
  };
}
