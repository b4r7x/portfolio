import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/geist/wght.css";
import "@fontsource/fragment-mono/400.css";
import { startSiteChrome } from "./app/chrome/controller";
import { startWorkIndex } from "./app/work/controller";
import { CaseController } from "./cases/controller";
import type {
  CaseEnhancement,
  CaseEnhancementTargets,
} from "./cases/enhancement/controller";
import {
  acquireScrollLock,
  disposeScrollEngine,
  startScrollEngine,
  type PageScrollLock,
} from "./shared/page-scroll";
import type { CaseMotion } from "./shared/case-motion";
import type { SceneHandle } from "./scene/start";
import { resolveProjectReturnPosition } from "./shared/work-stage";

export type DisposableHandle = { dispose(): void };

const APPLICATION_OWNER = Symbol.for("b4r7x.application-owner");
type ApplicationOwnership = {
  readonly dispose: () => void;
};

type OwnedDomBaseline = {
  readonly element: HTMLElement;
  readonly attributes: readonly [string, string][];
  readonly text?: string | null;
  readonly markup?: string;
};

const ROOT_ATTRIBUTES = [
  "data-experience-ready",
  "data-hero-blend",
  "data-intro-state",
  "data-trail-mode",
  "data-webgl-copy-ready",
] as const;
const ROOT_PROPERTIES = [
  "--hero-exit",
  "--hero-print",
  "--hero-pulse",
  "--hero-register",
  "--hero-reveal",
  "--hero-veil",
  "--page-bg",
  "--page-fg",
  "overflow",
] as const;

type RootBaseline = {
  readonly attributes: ReadonlyMap<string, string | null>;
  readonly properties: ReadonlyMap<string, readonly [string, string]>;
  readonly hasRail: boolean;
};

function captureRoot(root: HTMLElement): RootBaseline {
  return {
    attributes: new Map(ROOT_ATTRIBUTES.map((name) => [name, root.getAttribute(name)])),
    properties: new Map(ROOT_PROPERTIES.map((name) => [
      name,
      [root.style.getPropertyValue(name), root.style.getPropertyPriority(name)] as const,
    ])),
    hasRail: root.classList.contains("has-rail"),
  };
}

function restoreRoot(root: HTMLElement, baseline: RootBaseline): void {
  for (const [name, value] of baseline.attributes) {
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  }
  for (const [name, [value, priority]] of baseline.properties) {
    if (value === "") root.style.removeProperty(name);
    else root.style.setProperty(name, value, priority);
  }
  root.classList.toggle("has-rail", baseline.hasRail);
}

function captureOwnedDom(
  element: HTMLElement,
  content: "none" | "text" | "markup" = "none",
): OwnedDomBaseline {
  return {
    element,
    attributes: Array.from(element.attributes, ({ name, value }) => [name, value]),
    ...(content === "text" ? { text: element.textContent } : {}),
    ...(content === "markup" ? { markup: element.innerHTML } : {}),
  };
}

function restoreOwnedDom(baseline: OwnedDomBaseline): void {
  for (const { name } of Array.from(baseline.element.attributes)) {
    baseline.element.removeAttribute(name);
  }
  for (const [name, value] of baseline.attributes) baseline.element.setAttribute(name, value);
  if ("text" in baseline) baseline.element.textContent = baseline.text ?? "";
  if ("markup" in baseline) baseline.element.innerHTML = baseline.markup ?? "";
}

type CaseEnhancementModule = {
  createCaseEnhancement(targets: CaseEnhancementTargets): CaseEnhancement;
};

type CaseEnhancementFactory = CaseEnhancementModule["createCaseEnhancement"];

function disableMaterialControls(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-material-mode]").forEach((button) => {
    button.disabled = true;
    button.setAttribute("aria-pressed", "false");
  });
  const status = document.querySelector<HTMLElement>("[data-material-status]");
  if (status !== null) status.textContent = "WebGL unavailable / projects remain available";
}

function showFallback(error: unknown): void {
  console.error("The WebGL thread could not start.", error);
  document.documentElement.dataset.experienceReady = "fallback";
  document.documentElement.dataset.introState = "settled";
  disableMaterialControls();
  const loader = document.getElementById("loader");
  if (loader instanceof HTMLElement) loader.hidden = true;
}

function isCaseEnhancementModule(value: unknown): value is CaseEnhancementModule {
  return typeof value === "object"
    && value !== null
    && "createCaseEnhancement" in value
    && typeof value.createCaseEnhancement === "function";
}

function importRetry(specifier: string): Promise<unknown> {
  return import(/* @vite-ignore */ specifier);
}

function createScrollLeaseControls(): Readonly<{
  pause: () => void;
  resume: () => void;
}> {
  let lock: PageScrollLock | null = null;
  return {
    pause: () => { lock ??= acquireScrollLock(); },
    resume: () => {
      lock?.release();
      lock = null;
    },
  };
}

function createEnhancementLoader(
  isRetired: () => boolean,
): (targets: CaseEnhancementTargets) => Promise<CaseEnhancement> {
  let attempt = 0;
  let chunkUrl: string | null = null;
  let factory: CaseEnhancementFactory | null = null;

  const invoke = (
    resolvedFactory: CaseEnhancementFactory,
    targets: CaseEnhancementTargets,
  ): Promise<CaseEnhancement> => Promise.resolve().then(() => {
    if (isRetired()) throw new DOMException("Application retired", "AbortError");
    return resolvedFactory(targets);
  });

  return (targets) => {
    if (factory !== null) return invoke(factory, targets);
    const currentAttempt = attempt;
    attempt += 1;
    if (currentAttempt === 0) {
      return import("./cases/enhancement/controller")
        .then((module: unknown) => {
          if (!isCaseEnhancementModule(module)) {
            throw new TypeError("The case enhancement module has an invalid shape.");
          }
          factory = module.createCaseEnhancement;
          return invoke(factory, targets);
        })
        .catch((error: unknown) => {
          if (factory === null && error instanceof Error) {
            chunkUrl = error.message.match(
              /https?:\/\/\S+\/assets\/controller-[^\s?]+\.js/,
            )?.[0] ?? null;
          }
          throw error;
        });
    }
    const preload = document.querySelector<HTMLLinkElement>(
      'link[rel="modulepreload"][href*="controller-"]',
    );
    const resolvedChunkUrl = preload?.href ?? chunkUrl;
    if (resolvedChunkUrl === null) {
      return Promise.reject(new Error("The case enhancement chunk URL is unavailable."));
    }
    const retryUrl = new URL(resolvedChunkUrl);
    retryUrl.searchParams.set("retry", String(currentAttempt));
    return importRetry(retryUrl.href).then((module) => {
      if (!isCaseEnhancementModule(module)) {
        throw new TypeError("The case enhancement module has an invalid shape.");
      }
      factory = module.createCaseEnhancement;
      return invoke(factory, targets);
    });
  };
}

export function startApplication(): DisposableHandle {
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
    const caseScroll = createScrollLeaseControls();
    cases = new CaseController({
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)"),
      loadEnhancement: createEnhancementLoader(
        () => !ownsApplication() || sceneAbort.signal.aborted,
      ),
      pausePageScroll: caseScroll.pause,
      resumePageScroll: caseScroll.resume,
      resolveProjectReturnPosition,
      onMotion: (motion) => {
        latestCaseMotion = motion;
        scene?.setCaseMotion(motion);
      },
    });
    cases.start();
    cases.setSceneAvailable(false);
  } catch (error: unknown) {
    sceneAbort.abort();
    cases?.dispose();
    chrome?.dispose();
    work?.dispose();
    disposeScrollEngine();
    if (ownsApplication()) {
      Reflect.deleteProperty(window, APPLICATION_OWNER);
      restoreApplicationBaseline();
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
    scene?.dispose();
    scene = null;
    caseController.dispose();
    chromeController.dispose();
    workController.dispose();
    disposeScrollEngine();
    if (restoreBaseline) restoreApplicationBaseline();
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
