import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/geist/wght.css";
import "@fontsource/fragment-mono/400.css";
import { renderProjectIndex } from "./experience/project-index";
import { disposeScrollEngine, startScrollEngine } from "./experience/scroll-engine";
import { startSiteChrome } from "./experience/site-chrome";

type WebGLExperience = {
  setCaseMotion(
    projectIndex: number,
    progress: number,
    bodyScroll: number,
    handoffTo?: number,
    handoffProgress?: number,
  ): void;
  dispose(): void;
};

type Disposable = {
  dispose(): void;
};

let webgl: WebGLExperience | null = null;
let cases: Disposable | null = null;
let disposed = false;
let latestCaseMotion: {
  projectIndex: number;
  progress: number;
  bodyScroll: number;
  handoffTo?: number;
  handoffProgress?: number;
} = { projectIndex: 0, progress: 0, bodyScroll: 0 };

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

window.addEventListener("b4r7x:webgl-fallback", disableMaterialControls);

async function startCaseRouting(): Promise<void> {
  const { CaseController } = await import("./experience/case-controller");
  if (disposed) return;
  const controller = new CaseController({
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)"),
    onMotion: (motion) => {
      latestCaseMotion = motion;
      webgl?.setCaseMotion(
        motion.projectIndex,
        motion.progress,
        motion.bodyScroll,
        motion.handoffTo,
        motion.handoffProgress,
      );
    },
  });
  cases = controller;
  controller.start();
}

window.addEventListener("pagehide", (event) => {
  if (event.persisted) return;
  disposed = true;
  cases?.dispose();
  webgl?.dispose();
  disposeScrollEngine();
  cases = null;
  webgl = null;
});

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  window.dispatchEvent(new Event("resize"));
  window.dispatchEvent(new Event("scroll"));
});

try {
  // Arm the pre-intro hidden states synchronously so the hero copy never flashes
  // before the run-through; reduced motion skips straight to the settled frame.
  document.documentElement.dataset.introState =
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "settled" : "armed";
  // Watchdog: if WebGL has not reported in ~3.5s, reveal the static hero so the
  // page stays readable while (or instead of) the experience keeps loading. When
  // WebGL then arrives, runIntro sees "settled" and plays an assemble-only pass.
  window.setTimeout(() => {
    if (document.documentElement.dataset.experienceReady === "false") {
      document.documentElement.dataset.introState = "settled";
      const loader = document.getElementById("loader");
      if (loader instanceof HTMLElement) loader.hidden = true;
    }
  }, 3500);
  // The site-chrome rail replaces the native scrollbar; hiding it in the same
  // synchronous pass (before first paint) means the swap never reflows.
  document.documentElement.classList.add("has-rail");
  startScrollEngine();
  renderProjectIndex();
  startSiteChrome();
  void startCaseRouting().catch((error: unknown) => {
    console.error("Project routing could not start.", error);
  });
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      void import("./experience/main")
        .then(({ startWebGLExperience }) => startWebGLExperience())
        .then((started) => {
          if (disposed) {
            started.dispose();
            return;
          }
          webgl = started;
          webgl.setCaseMotion(
            latestCaseMotion.projectIndex,
            latestCaseMotion.progress,
            latestCaseMotion.bodyScroll,
            latestCaseMotion.handoffTo,
            latestCaseMotion.handoffProgress,
          );
        })
        .catch(showFallback);
    });
  });
} catch (error: unknown) {
  showFallback(error);
}
