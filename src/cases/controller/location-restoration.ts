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
      });
    });
  };

  return {
    cancel,
    restore,
    dispose(): void {
      cancel();
    },
  };
}
