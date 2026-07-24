import { CaseController } from "../cases/controller";
import {
  isCaseEnhancement,
  type CaseEnhancement,
  type CaseEnhancementTargets,
} from "../cases/enhancement/contract";
import type { CaseMotion } from "../shared/case-motion";
import { acquireScrollLock, type PageScrollLock } from "../shared/page-scroll";
import { resolveProjectReturnPosition } from "../shared/work-stage";
import { importRetry, isCaseEnhancementModule } from "./fallback";

type EnhancementFactory = (targets: CaseEnhancementTargets) => unknown;

type CaseEnhancementLoader = ((targets: CaseEnhancementTargets) => Promise<CaseEnhancement>) & {
  preload(): void;
};

type CaseControllerStartup = {
  start(): void;
  setSceneAvailable(value: boolean): void;
  dispose(): void;
};

export function initializeCaseController<T extends CaseControllerStartup>(
  controller: T,
): T {
  try {
    controller.start();
    controller.setSceneAvailable(false);
    return controller;
  } catch (error: unknown) {
    try {
      controller.dispose();
    } catch {
      // A rollback disposal failure must not mask the startup error that caused it.
    }
    throw error;
  }
}

function createEnhancementLoader(
  isRetired: () => boolean,
): CaseEnhancementLoader {
  let chunkUrl: string | null = null;
  let factory: EnhancementFactory | null = null;
  let initialImport: Promise<EnhancementFactory> | null = null;
  let initialFailed = false;
  let retries = 0;

  const invoke = (
    resolvedFactory: EnhancementFactory,
    targets: CaseEnhancementTargets,
  ): Promise<CaseEnhancement> => Promise.resolve().then(() => {
    if (isRetired()) throw new DOMException("Application retired", "AbortError");
    const enhancement = resolvedFactory(targets);
    if (!isCaseEnhancement(enhancement)) {
      factory = null;
      initialImport = null;
      initialFailed = true;
      throw new TypeError("The case enhancement factory produced an incomplete handle.");
    }
    return enhancement;
  });

  const resolveChunkUrl = (): string | null => {
    const preload = document.querySelector<HTMLLinkElement>(
      'link[rel="modulepreload"][href*="controller-"]',
    );
    if (preload !== null) return preload.href;
    return performance.getEntriesByType("resource")
      .map((entry) => entry.name)
      .find((url) => /\/assets\/controller-[^/?]+\.js(?:\?|$)/.test(url)) ?? null;
  };

  const loadInitialFactory = (): Promise<EnhancementFactory> => {
    if (factory !== null) return Promise.resolve(factory);
    if (initialImport !== null) return initialImport;
    initialImport = import("../cases/enhancement/controller")
      .then((module) => {
        chunkUrl ??= resolveChunkUrl();
        if (!isCaseEnhancementModule(module)) {
          throw new TypeError("The case enhancement module has an invalid shape.");
        }
        factory = module.createCaseEnhancement;
        return factory;
      })
      .catch((error: unknown) => {
        if (factory === null && error instanceof Error) {
          chunkUrl ??= error.message.match(
            /https?:\/\/\S+\/assets\/controller-[^\s?]+\.js/,
          )?.[0] ?? null;
        }
        initialImport = null;
        initialFailed = true;
        throw error;
      });
    return initialImport;
  };

  const retryLoad = (targets: CaseEnhancementTargets): Promise<CaseEnhancement> => {
    const resolvedChunkUrl = resolveChunkUrl() ?? chunkUrl;
    if (resolvedChunkUrl === null) {
      return Promise.reject(new Error("The case enhancement chunk URL is unavailable."));
    }
    retries += 1;
    const retryUrl = new URL(resolvedChunkUrl);
    retryUrl.searchParams.set("retry", String(retries));
    return importRetry(retryUrl.href).then((module) => {
      if (!isCaseEnhancementModule(module)) {
        throw new TypeError("The case enhancement module has an invalid shape.");
      }
      factory = module.createCaseEnhancement;
      return invoke(factory, targets);
    });
  };

  const load = (targets: CaseEnhancementTargets): Promise<CaseEnhancement> => {
    if (factory !== null) return invoke(factory, targets);
    if (initialFailed) return retryLoad(targets);
    return loadInitialFactory().then((resolvedFactory) => invoke(resolvedFactory, targets));
  };

  load.preload = (): void => {
    if (factory === null && !initialFailed) void loadInitialFactory().catch(() => undefined);
  };
  return load;
}

export function startCaseController(options: {
  readonly isRetired: () => boolean;
  readonly onMotion: (motion: CaseMotion) => void;
}): CaseController {
  const loadEnhancement = createEnhancementLoader(options.isRetired);
  loadEnhancement.preload();
  let caseScrollLock: PageScrollLock | null = null;
  const controller = new CaseController({
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)"),
    loadEnhancement,
    pausePageScroll: () => { caseScrollLock ??= acquireScrollLock(); },
    resumePageScroll: () => {
      caseScrollLock?.release();
      caseScrollLock = null;
    },
    resolveProjectReturnPosition,
    onMotion: options.onMotion,
  });
  return initializeCaseController(controller);
}
