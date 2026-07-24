import { disableMaterialControls } from "./baseline";

export function showFallback(error: unknown): void {
  console.error("The WebGL thread could not start.", error);
  document.documentElement.dataset.experienceReady = "fallback";
  document.documentElement.dataset.introState = "settled";
  disableMaterialControls();
  const loader = document.getElementById("loader");
  if (loader instanceof HTMLElement) loader.hidden = true;
}

export function isCaseEnhancementModule(value: unknown): value is {
  createCaseEnhancement: (targets: unknown) => unknown;
} {
  return typeof value === "object"
    && value !== null
    && "createCaseEnhancement" in value
    && typeof value.createCaseEnhancement === "function";
}

export function importRetry(specifier: string): Promise<unknown> {
  return import(/* @vite-ignore */ specifier);
}
