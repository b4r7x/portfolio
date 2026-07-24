const WEBGL_COPY_MARKER_OWNER = Symbol.for("b4r7x.webgl-copy-marker-owner");

const WEBGL_COPY_SELECTOR = [
  "[data-journey-copy] > .meta",
  "[data-journey-copy] > h1",
  "[data-journey-copy] > h2:not([data-dom-glyphs])",
  "[data-journey-copy] > p:not(.meta)",
  ".profile-statement > .meta",
  ".profile-statement > h2:not([data-dom-glyphs])",
  ".profile-statement > p:not(.meta)",
  ".project__meta > span",
  ".project__open > h3",
  ".project__open > .project__description",
  ".profile-facts dt",
  ".profile-facts dd",
  ".project__preview-facts dt",
  ".project__preview-facts dd",
  ".project__open-label",
  ".project__actions > .project__link",
].join(",");

export function restoreWebGLCopyMarkers(
  baselines: Map<HTMLElement, string | null>,
  owner?: object,
): void {
  for (const [element, baseline] of baselines) {
    if (owner !== undefined && Reflect.get(element, WEBGL_COPY_MARKER_OWNER) !== owner) continue;
    Reflect.deleteProperty(element, WEBGL_COPY_MARKER_OWNER);
    if (baseline === null) element.removeAttribute("data-webgl-copy");
    else element.setAttribute("data-webgl-copy", baseline);
  }
  baselines.clear();
}

export function stampWebGLCopyMarkers(
  baselines: Map<HTMLElement, string | null>,
  owner: object,
): HTMLElement[] {
  const elements = Array.from(document.querySelectorAll<HTMLElement>(WEBGL_COPY_SELECTOR));
  for (const element of elements) {
    baselines.set(element, element.getAttribute("data-webgl-copy"));
    Reflect.set(element, WEBGL_COPY_MARKER_OWNER, owner);
    element.dataset.webglCopy = "";
  }
  return elements;
}
