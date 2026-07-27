import type { CaseMotion } from "../shared/case-motion";
import { completeCleanup } from "./construction";
import { Experience, setExperienceStartSignal } from "./experience";
import { MaterialInstrument } from "./journey/material-instrument";

export type SceneHandle = {
  setCaseMotion(motion: CaseMotion): void;
  ownsIntroScrollLock(): boolean;
  dispose(): void;
};

let startBarrier: Promise<void> = Promise.resolve();
let pendingStartAbort: AbortController | null = null;

async function start(signal: AbortSignal): Promise<SceneHandle> {
  let experience: Experience | null = null;
  let instrument: MaterialInstrument | null = null;
  const disposeOwned = (): void => completeCleanup([
    () => instrument?.dispose(),
    () => experience?.dispose(),
  ]);
  try {
    await document.fonts.ready;
    signal.throwIfAborted();
    const clearSignal = setExperienceStartSignal(signal);
    try {
      experience = await Experience.start();
    } finally {
      clearSignal();
    }
    signal.throwIfAborted();
    instrument = new MaterialInstrument({
      onChange: (mode) => experience?.setMaterialPreview(mode),
    });
    signal.throwIfAborted();
    instrument.start();
    return {
      setCaseMotion(motion): void { experience?.setCaseMotion(motion); },
      ownsIntroScrollLock(): boolean { return experience?.ownsIntroScrollLock() ?? false; },
      dispose(): void {
        disposeOwned();
        instrument = null;
        experience = null;
      },
    };
  } catch (error: unknown) {
    try {
      disposeOwned();
    } catch {
      // The startup failure stays authoritative.
    }
    throw error;
  }
}

export function cancelPendingWebGLExperience(): void {
  pendingStartAbort?.abort();
  pendingStartAbort = null;
}

export function startWebGLExperience(): Promise<SceneHandle> {
  cancelPendingWebGLExperience();
  const controller = new AbortController();
  pendingStartAbort = controller;
  const pending = startBarrier.then(() => start(controller.signal));
  startBarrier = pending.then(() => undefined, () => undefined);
  return pending.finally(() => {
    if (pendingStartAbort === controller) pendingStartAbort = null;
  });
}
