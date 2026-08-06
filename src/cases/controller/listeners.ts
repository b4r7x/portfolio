export type CaseControllerListenersHandle = {
  start(): void;
  dispose(): void;
};

type CaseControllerListenersOptions = {
  readonly view: HTMLElement;
  readonly closeButton: HTMLButtonElement;
  readonly reducedMotion: MediaQueryList;
  readonly onDocumentClick: (event: MouseEvent) => void;
  readonly onPopState: () => void;
  readonly onResize: () => void;
  readonly onReducedMotionChange: () => void;
  readonly onCloseClick: (event?: MouseEvent) => void;
  readonly onDialogKeydown: (event: KeyboardEvent) => void;
  readonly onViewScroll: () => void;
  readonly onTriggerIntent: (event: Event) => void;
  readonly onTriggerIntentEnd: (event: Event) => void;
  readonly onFontsReady: () => void;
  readonly installDiagnostics: () => { dispose(): void };
};

export function createCaseControllerListeners(
  options: CaseControllerListenersOptions,
): CaseControllerListenersHandle {
  let started = false;
  let generation = 0;
  let diagnostics: { dispose(): void } | null = null;
  return {
    start(): void {
      if (started) return;
      started = true;
      const currentGeneration = generation;
      document.addEventListener("click", options.onDocumentClick);
      window.addEventListener("popstate", options.onPopState);
      window.addEventListener("resize", options.onResize, { passive: true });
      options.reducedMotion.addEventListener("change", options.onReducedMotionChange);
      options.closeButton.addEventListener("click", options.onCloseClick);
      options.view.addEventListener("keydown", options.onDialogKeydown);
      options.view.addEventListener("scroll", options.onViewScroll, { passive: true });
      document.addEventListener("pointerover", options.onTriggerIntent, { passive: true });
      document.addEventListener("pointerout", options.onTriggerIntentEnd, { passive: true });
      document.addEventListener("focusin", options.onTriggerIntent);
      void document.fonts.ready.then(() => {
        if (!started || currentGeneration !== generation) return;
        options.onFontsReady();
      });
      diagnostics = options.installDiagnostics();
    },
    dispose(): void {
      if (!started) return;
      started = false;
      generation += 1;
      document.removeEventListener("click", options.onDocumentClick);
      window.removeEventListener("popstate", options.onPopState);
      window.removeEventListener("resize", options.onResize);
      options.reducedMotion.removeEventListener("change", options.onReducedMotionChange);
      options.closeButton.removeEventListener("click", options.onCloseClick);
      options.view.removeEventListener("keydown", options.onDialogKeydown);
      options.view.removeEventListener("scroll", options.onViewScroll);
      document.removeEventListener("pointerover", options.onTriggerIntent);
      document.removeEventListener("pointerout", options.onTriggerIntentEnd);
      document.removeEventListener("focusin", options.onTriggerIntent);
      diagnostics?.dispose();
      diagnostics = null;
    },
  };
}
