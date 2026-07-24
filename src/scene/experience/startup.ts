import { VISUAL_LAYOUT } from "./render-context";

let startSignal: AbortSignal | null = null;

export function setExperienceStartSignal(signal: AbortSignal): () => void {
  startSignal = signal;
  return () => {
    if (startSignal === signal) startSignal = null;
  };
}

export function getExperienceStartSignal(): AbortSignal {
  return startSignal ?? new AbortController().signal;
}

export function glyphContourDiagnosticsRequested(): boolean {
  return new URLSearchParams(window.location.search).get("diagnostics") === "glyph-contour";
}

export function getExperienceElement<T extends HTMLElement>(
  id: string,
  type: abstract new (...args: never[]) => T,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Missing element: #${id}`);
  return element;
}

export function getJourneyNodes(): readonly HTMLElement[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-journey]"));
  if (nodes.length !== VISUAL_LAYOUT.journeyStateCount) {
    throw new Error(
      `Expected ${VISUAL_LAYOUT.journeyStateCount} journey moments, received ${nodes.length}.`,
    );
  }
  return nodes;
}
