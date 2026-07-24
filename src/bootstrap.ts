import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/geist/wght.css";
import "@fontsource/fragment-mono/400.css";
import { startSiteChrome } from "./app/chrome/controller";
import { startWorkIndex } from "./app/work/controller";
import { CaseController } from "./cases/controller";
import {
  disposeScrollEngine,
  startScrollEngine,
} from "./shared/page-scroll";
import type { CaseMotion } from "./shared/case-motion";
import type { SceneHandle } from "./scene/start";
import {
  captureOwnedDom,
  captureRoot,
  disableMaterialControls,
  restoreOwnedDom,
  restoreRoot,
} from "./bootstrap/baseline";
import { showFallback } from "./bootstrap/fallback";
import { startCaseController } from "./bootstrap/case-loader";

type DisposableHandle = { dispose(): void };

const APPLICATION_OWNER = Symbol.for("b4r7x.application-owner");
type ApplicationOwnership = {
  readonly dispose: () => void;
};

function startApplication(): DisposableHandle {
  const previousOwnership = Reflect.get(window, APPLICATION_OWNER);
  if (
    typeof previousOwnership === "object"
    && previousOwnership !== null
    && "dispose" in previousOwnership
    && typeof previousOwnership.dispose === "function"
  ) {
    previousOwnership.dispose();
  }
  let disposeOwnedApplication = (): void => {};
  const ownership: ApplicationOwnership = {
    dispose: () => disposeOwnedApplication(),
  };
  Reflect.set(window, APPLICATION_OWNER, ownership);
  const ownsApplication = (): boolean => Reflect.get(window, APPLICATION_OWNER) === ownership;
  const sceneAbort = new AbortController();
  let cancelSceneStart: (() => void) | null = null;
  let scene: SceneHandle | null = null;
  let firstStartupFrame: number | null = null;
  let secondStartupFrame: number | null = null;
  let watchdog: number | null = null;
  let disposed = false;
  let latestCaseMotion: CaseMotion = { kind: "index" };
  const root = document.documentElement;
  const loader = document.getElementById("loader");
  const canvas = document.getElementById("experience-canvas");
  const caseView = document.getElementById("case-view");
  const materialStatus = document.querySelector<HTMLElement>("[data-material-status]");
  const materialControls = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-material-mode]"),
  );
  const journeyMotionNodes = Array.from(document.querySelectorAll<HTMLElement>([
    "[data-journey-copy]",
    ".profile-statement",
    ".profile-record",
  ].join(",")));
  const rootBaseline = captureRoot(root);
  const applicationBaseline = [
    ...(loader instanceof HTMLElement ? [captureOwnedDom(loader)] : []),
    ...(canvas instanceof HTMLElement ? [captureOwnedDom(canvas)] : []),
    ...materialControls.map((control) => captureOwnedDom(control)),
    ...(materialStatus === null ? [] : [captureOwnedDom(materialStatus, "text")]),
    ...(caseView instanceof HTMLElement ? [captureOwnedDom(caseView, "markup")] : []),
    ...journeyMotionNodes.map((node) => captureOwnedDom(node)),
  ];
  const restoreApplicationBaseline = (): void => {
    for (const baseline of applicationBaseline) restoreOwnedDom(baseline);
    restoreRoot(root, rootBaseline);
  };

  root.dataset.introState =
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "settled" : "armed";
  root.classList.add("has-rail");
  let work: ReturnType<typeof startWorkIndex> | null = null;
  let chrome: ReturnType<typeof startSiteChrome> | null = null;
  let cases: CaseController | null = null;
  try {
    startScrollEngine();
    work = startWorkIndex();
    chrome = startSiteChrome();
    cases = startCaseController({
      isRetired: () => !ownsApplication() || sceneAbort.signal.aborted,
      onMotion: (motion) => {
        latestCaseMotion = motion;
        scene?.setCaseMotion(motion);
      },
    });
  } catch (error: unknown) {
    sceneAbort.abort();
    const ownsApp = ownsApplication();
    if (ownsApp) Reflect.deleteProperty(window, APPLICATION_OWNER);
    for (const cleanup of [
      () => cases?.dispose(),
      () => chrome?.dispose(),
      () => work?.dispose(),
      disposeScrollEngine,
      ...(ownsApp ? [restoreApplicationBaseline] : []),
    ]) {
      try {
        cleanup();
      } catch {
        // The startup failure stays authoritative.
      }
    }
    throw error;
  }
  const caseController = cases;
  const workController = work;
  const chromeController = chrome;

  const onFallback = (): void => {
    if (!ownsApplication()) return;
    caseController.setSceneAvailable(false);
    disableMaterialControls();
  };
  const onPageShow = (event: PageTransitionEvent): void => {
    if (!event.persisted) return;
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("scroll"));
  };
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    const restoreBaseline = ownsApplication();
    if (restoreBaseline) Reflect.deleteProperty(window, APPLICATION_OWNER);
    sceneAbort.abort();
    cancelSceneStart?.();
    caseController.setSceneAvailable(false);
    if (watchdog !== null) window.clearTimeout(watchdog);
    if (firstStartupFrame !== null) cancelAnimationFrame(firstStartupFrame);
    if (secondStartupFrame !== null) cancelAnimationFrame(secondStartupFrame);
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("pageshow", onPageShow);
    window.removeEventListener("b4r7x:webgl-fallback", onFallback);
    let failure: { readonly error: unknown } | undefined;
    const release = (cleanup: () => void): void => {
      try {
        cleanup();
      } catch (error: unknown) {
        failure ??= { error };
      }
    };
    release(() => scene?.dispose());
    scene = null;
    release(() => caseController.dispose());
    release(() => chromeController.dispose());
    release(() => workController.dispose());
    release(disposeScrollEngine);
    if (restoreBaseline) release(restoreApplicationBaseline);
    if (failure !== undefined) throw failure.error;
  };
  disposeOwnedApplication = dispose;
  const onPageHide = (event: PageTransitionEvent): void => {
    if (!event.persisted) dispose();
  };

  window.addEventListener("b4r7x:webgl-fallback", onFallback);
  window.addEventListener("pageshow", onPageShow);
  window.addEventListener("pagehide", onPageHide);
  watchdog = window.setTimeout(() => {
    watchdog = null;
    if (document.documentElement.dataset.experienceReady !== "false") return;
    document.documentElement.dataset.introState = "settled";
    const loader = document.getElementById("loader");
    if (loader instanceof HTMLElement) loader.hidden = true;
  }, 3500);
  firstStartupFrame = requestAnimationFrame(() => {
    firstStartupFrame = null;
    secondStartupFrame = requestAnimationFrame(() => {
      secondStartupFrame = null;
      void import("./scene/start")
        .then(({ cancelPendingWebGLExperience, startWebGLExperience }) => {
          cancelSceneStart = cancelPendingWebGLExperience;
          if (!ownsApplication() || sceneAbort.signal.aborted) return null;
          return startWebGLExperience();
        })
        .then((started) => {
          if (started === null) return;
          if (!ownsApplication() || sceneAbort.signal.aborted) {
            started.dispose();
            return;
          }
          scene = started;
          scene.setCaseMotion(latestCaseMotion);
          caseController.setSceneAvailable(true);
        })
        .catch((error: unknown) => {
          if (!ownsApplication() || sceneAbort.signal.aborted) return;
          caseController.setSceneAvailable(false);
          showFallback(error);
        });
    });
  });

  return { dispose };
}

startApplication();
