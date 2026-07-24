import type { Page } from "@playwright/test";

type LifecycleResourceSnapshot = {
  readonly diagnosticOwners: number;
  readonly rendererTextures: number;
  readonly canvases: number;
  readonly rails: number;
};

export async function lifecycleResourceSnapshot(page: Page): Promise<LifecycleResourceSnapshot> {
  return page.evaluate(() => {
    const diagnostics = window.__portfolioDiagnostics;
    if (diagnostics === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    return {
      diagnosticOwners: [
        window.__portfolioDiagnostics,
        window.__caseTransition,
        window.__caseHandoff,
      ].filter((owner) => owner !== undefined).length,
      rendererTextures: diagnostics.getRendererTextureCount(),
      canvases: document.querySelectorAll("canvas").length,
      rails: document.querySelectorAll(".scroll-rail").length,
    };
  });
}

export async function disposedLifecycleSnapshot(
  page: Page,
): Promise<Readonly<{ diagnosticOwners: number; rails: number }>> {
  return page.evaluate(() => ({
    diagnosticOwners: [
      window.__portfolioDiagnostics,
      window.__caseTransition,
      window.__caseHandoff,
    ].filter((owner) => owner !== undefined).length,
    rails: document.querySelectorAll(".scroll-rail").length,
  }));
}

export async function retainCurrentDiagnostics(page: Page): Promise<void> {
  await page.evaluate(() => {
    const diagnostics = window.__portfolioDiagnostics;
    if (diagnostics === undefined) throw new Error("Portfolio diagnostics are unavailable.");
    Reflect.set(window, "__retiredPortfolioDiagnostics", diagnostics);
  });
}

export async function retiredRendererTextureCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const diagnostics = Reflect.get(window, "__retiredPortfolioDiagnostics") as unknown;
    if (typeof diagnostics !== "object" || diagnostics === null) {
      throw new Error("Retained retired diagnostics handle is unavailable.");
    }
    const getter = Reflect.get(diagnostics, "getRendererTextureCount") as unknown;
    if (typeof getter !== "function") {
      throw new Error("Retired diagnostics is missing getRendererTextureCount().");
    }
    const count = Number(Reflect.apply(getter, diagnostics, []));
    if (!Number.isFinite(count) || count < 0) {
      throw new Error(`Retired renderer texture count is not observable: ${count}.`);
    }
    return count;
  });
}

type WebglCopyMarker = {
  readonly identity: readonly [string, string, string, string | null, number];
  readonly value: string | null;
};

type OwnedApplicationState = {
  readonly rootAttributes: readonly (readonly [string, string])[];
  readonly loader: string | null;
  readonly experienceCanvas: string | null;
  readonly materialSwitcher: string | null;
  readonly workIndex: string | null;
  readonly workDirectory: string | null;
  readonly workReadout: string | null;
  readonly siteIndex: string | null;
  readonly footer: string | null;
  readonly journeyCopyStyles: readonly (string | null)[];
  readonly rails: number;
  readonly projectChildren: number;
  readonly directoryChildren: number;
  readonly projects: number;
  readonly bars: number;
  readonly webglCopyMarkers: readonly WebglCopyMarker[];
};

export async function ownedApplicationState(page: Page): Promise<OwnedApplicationState> {
  return page.evaluate(() => {
    const markup = (selector: string): string | null =>
      document.querySelector<HTMLElement>(selector)?.outerHTML ?? null;
    return {
      rootAttributes: Array.from(
        document.documentElement.attributes,
        ({ name, value }): [string, string] => [name, value],
      ),
      loader: markup("#loader"),
      experienceCanvas: markup("#experience-canvas"),
      materialSwitcher: markup(".material-switcher"),
      workIndex: markup("#project-index"),
      workDirectory: markup("#work-directory"),
      workReadout: markup("[data-work-readout]"),
      siteIndex: markup("#site-index"),
      footer: markup(".site-footer"),
      journeyCopyStyles: Array.from(
        document.querySelectorAll<HTMLElement>("[data-journey-copy]"),
        (element) => element.getAttribute("style"),
      ),
      rails: document.querySelectorAll(".scroll-rail").length,
      projectChildren: document.querySelector("#project-index")?.childElementCount ?? -1,
      directoryChildren: document.querySelector("#work-directory")?.childElementCount ?? -1,
      projects: document.querySelectorAll("#project-index > .project").length,
      bars: document.querySelectorAll(".work-directory__bar").length,
      webglCopyMarkers: Array.from(
        document.querySelectorAll<HTMLElement>("[data-webgl-copy]"),
        (element): WebglCopyMarker => ({
          identity: [
            element.tagName,
            element.id,
            Array.from(element.classList).join("."),
            element.dataset.journeyCopy ?? null,
            Array.from(element.parentElement?.children ?? []).indexOf(element),
          ],
          value: element.getAttribute("data-webgl-copy"),
        }),
      ),
    } satisfies OwnedApplicationState;
  });
}
