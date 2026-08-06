import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/geist/wght.css";
import "@fontsource/fragment-mono/400.css";
import { startSiteChrome } from "./app/chrome/controller";
import { startWorkIndex } from "./app/work/controller";
import { CaseController } from "./cases/controller";
import { parseRoute } from "./cases/routing";
import {
  acquireScrollLock,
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
  const scrollRestorationBaseline = history.scrollRestoration;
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
    // history.scrollRestoration is page-global, not a root attribute: hand the
    // browser default back at teardown (it runs after the case controller's
    // own restore, so this write is the final word).
    history.scrollRestoration = scrollRestorationBaseline;
  };

  // Journey landings always start at the hero: browser scroll restoration
  // re-enters mid-document, where the armed intro settles silently and the
  // first scroll event disposes it — the hero copy never prints and the page
  // rests mid-journey. Hash landings keep the fragment re-dial owned by
  // app/chrome/controller/hash-navigation.ts; ?project= deep links keep
  // cases/controller/location-restoration.ts ownership (the case controller
  // snapshots history.scrollRestoration after this write, so "manual" is the
  // baseline it restores while the application lives; restoreApplicationBaseline
  // returns the pre-boot value at teardown). The deep-link test is the
  // authoritative parseRoute, the same one the controller restores from: an
  // unknown or duplicated ?project= is an index landing here too, so it takes
  // the hero reset instead of waiting for a case that never opens.
  const deepLinkedCase = parseRoute(new URL(window.location.href)).kind === "case";
  if (window.location.hash === "" && !deepLinkedCase) {
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
  }
  // The loader overlay is pointer-events: none and the intro's own lock only
  // arrives with the scene (double rAF + dynamic import + GLB fetch), so the
  // black boot screen would scroll natively until then — especially iOS
  // touch, which the Lenis engine (syncTouch: false) never intercepts. Pin
  // the page from boot until the scene hands over, the watchdog settles, or
  // startup fails; a missed release would freeze the whole page.
  const blockTouchScroll = (event: TouchEvent): void => {
    event.preventDefault();
  };
  const startupScrollHold = acquireScrollLock();
  root.style.overflow = "hidden";
  root.style.touchAction = "none";
  window.addEventListener("touchmove", blockTouchScroll, { passive: false });
  let startupHoldReleased = false;
  const releaseStartupScrollHold = (introOwnsLock: boolean): void => {
    if (startupHoldReleased) return;
    startupHoldReleased = true;
    window.removeEventListener("touchmove", blockTouchScroll);
    // At scene handover a live intro run already holds the same inline
    // styles and releases them when it settles; stripping them here would
    // unlock the page mid-run.
    if (!introOwnsLock) {
      root.style.removeProperty("overflow");
      root.style.removeProperty("touch-action");
    }
    startupScrollHold.release();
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
    // On a ?project= boot the case entry IS the entrance (2026-08-06): the
    // controller opens synchronously inside startCaseController and its 1.1s
    // timeline holds the blades closed, ticks the leader readout, then
    // releases onto the register passes, fig-lock and title arrival — all of
    // which paint below the loader's z-20. The loader otherwise dismisses only
    // once the scene has started (double rAF, dynamic import, GLB fetch), so
    // on a cold load that reveal would play behind a black screen. Dismiss it
    // before the entry builds: the blades mount in this same task, so no frame
    // renders in the gap. Index boots keep the loader until the scene's own
    // fade, which is still their assembly.
    if (deepLinkedCase && loader instanceof HTMLElement) loader.hidden = true;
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
      () => releaseStartupScrollHold(false),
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
    release(() => releaseStartupScrollHold(false));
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
    // Release before marking settled so the static page is scrollable the
    // moment the hero shows.
    releaseStartupScrollHold(false);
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
          releaseStartupScrollHold(scene.ownsIntroScrollLock());
          scene.setCaseMotion(latestCaseMotion);
          caseController.setSceneAvailable(true);
        })
        .catch((error: unknown) => {
          if (!ownsApplication() || sceneAbort.signal.aborted) return;
          releaseStartupScrollHold(false);
          caseController.setSceneAvailable(false);
          showFallback(error);
        });
    });
  });

  return { dispose };
}

startApplication();
