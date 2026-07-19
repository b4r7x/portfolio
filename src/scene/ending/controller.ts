import type { WolfAssetState } from "./glyph-deer";
import { EndingStateMachine, type EndingStateKind } from "./state-machine";

export type EndingControllerInput = {
  readonly now: number;
  readonly atDocumentEnd: boolean;
  readonly enabled: boolean;
  readonly wolfAsset: WolfAssetState;
};
export type EndingControllerSnapshot = Readonly<{
  kind: EndingStateKind | "asset-failed";
  progress: number;
  needsFrame: boolean;
}>;
export type EndingControllerOptions = {
  readonly documentRoot: HTMLElement;
  readonly footer: HTMLElement | null;
  readonly eventTarget: Window;
};
export type EndingControllerHandle = {
  update(input: EndingControllerInput): EndingControllerSnapshot;
  onVisibilityChange(hidden: boolean, now: number): void;
  dispose(): void;
};

export function createEndingController(options: EndingControllerOptions): EndingControllerHandle {
  const machine = new EndingStateMachine();
  const status = options.footer?.querySelector<HTMLElement>("[data-footer-status]") ?? null;
  const previousStatus = status?.textContent ?? null;
  const previousFooterKind = options.footer?.dataset.endingState;
  const previousFooterProgress = options.footer?.dataset.endingProgress;
  let publishedKind: EndingControllerSnapshot["kind"] | null = null;
  let publishedBucket = -1;
  let publishedMorph = -1;
  let disposed = false;
  const onBandMeasure = (event: Event): void => {
    const value = (event as CustomEvent<string | null>).detail;
    if (value === null) delete options.documentRoot.dataset.endingBand;
    else options.documentRoot.dataset.endingBand = value;
  };
  options.eventTarget.addEventListener("b4r7x:ending-band-measure", onBandMeasure);

  const publish = (snapshot: EndingControllerSnapshot): void => {
    if (snapshot.progress !== publishedMorph) {
      publishedMorph = snapshot.progress;
      options.documentRoot.style.setProperty("--ending-morph", snapshot.progress.toFixed(3));
    }
    const bucket = snapshot.progress >= 0.82 ? 2 : snapshot.progress < 0.62 ? 0 : 1;
    if (snapshot.kind === publishedKind && bucket === publishedBucket) return;
    const previousKind = publishedKind;
    publishedKind = snapshot.kind;
    publishedBucket = bucket;
    const progress = snapshot.progress.toFixed(3);
    options.documentRoot.dataset.endingState = snapshot.kind;
    options.documentRoot.dataset.endingProgress = progress;
    if (options.footer !== null) {
      options.footer.dataset.endingState = snapshot.kind;
      options.footer.dataset.endingProgress = progress;
    }
    if (snapshot.kind === "asset-failed") {
      if (status !== null) status.textContent = "wolf asset unavailable / deer retained";
    } else if (previousKind === "asset-failed" && status !== null) {
      status.textContent = "unstaged changes / deer -> wolf";
    }
    options.eventTarget.dispatchEvent(new CustomEvent("b4r7x:ending-progress", {
      detail: { kind: snapshot.kind, progress: snapshot.progress },
    }));
  };

  return {
    update(input): EndingControllerSnapshot {
      const snapshot: EndingControllerSnapshot = input.wolfAsset === "ready"
        ? machine.update(input.now, input.atDocumentEnd, input.enabled)
        : input.wolfAsset === "failed" && input.atDocumentEnd && input.enabled
          ? { kind: "asset-failed", progress: 0, needsFrame: false }
          : machine.update(input.now, false, false);
      publish(snapshot);
      return snapshot;
    },
    onVisibilityChange(hidden, now): void { machine.onVisibilityChange(hidden, now); },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      machine.reset();
      options.eventTarget.removeEventListener("b4r7x:ending-band-measure", onBandMeasure);
      options.documentRoot.style.removeProperty("--ending-morph");
      delete options.documentRoot.dataset.endingState;
      delete options.documentRoot.dataset.endingProgress;
      delete options.documentRoot.dataset.endingBand;
      if (options.footer !== null) {
        if (previousFooterKind === undefined) delete options.footer.dataset.endingState;
        else options.footer.dataset.endingState = previousFooterKind;
        if (previousFooterProgress === undefined) delete options.footer.dataset.endingProgress;
        else options.footer.dataset.endingProgress = previousFooterProgress;
      }
      if (status !== null && previousStatus !== null) status.textContent = previousStatus;
      publishedKind = null;
      publishedBucket = -1;
      publishedMorph = -1;
    },
  };
}
