import type {
  CaseEnhancementViewport,
} from "../enhancement/contract";

export function measureEnhancementViewport(
  view: HTMLElement,
  figFrame: HTMLElement,
): CaseEnhancementViewport {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const fig = figFrame.getBoundingClientRect();
  return {
    width,
    height,
    dpr,
    exclusion: new DOMRectReadOnly(
      fig.left,
      fig.top + view.scrollTop,
      fig.width,
      fig.height,
    ),
  };
}
