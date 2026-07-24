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

export function captureRoot(root: HTMLElement): RootBaseline {
  return {
    attributes: new Map(ROOT_ATTRIBUTES.map((name) => [name, root.getAttribute(name)])),
    properties: new Map(ROOT_PROPERTIES.map((name) => [
      name,
      [root.style.getPropertyValue(name), root.style.getPropertyPriority(name)] as const,
    ])),
    hasRail: root.classList.contains("has-rail"),
  };
}

export function restoreRoot(root: HTMLElement, baseline: RootBaseline): void {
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

export function captureOwnedDom(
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

export function restoreOwnedDom(baseline: OwnedDomBaseline): void {
  for (const { name } of Array.from(baseline.element.attributes)) {
    baseline.element.removeAttribute(name);
  }
  for (const [name, value] of baseline.attributes) baseline.element.setAttribute(name, value);
  if ("text" in baseline) baseline.element.textContent = baseline.text ?? "";
  if ("markup" in baseline) baseline.element.innerHTML = baseline.markup ?? "";
}

export function disableMaterialControls(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-material-mode]").forEach((button) => {
    button.disabled = true;
    button.setAttribute("aria-pressed", "false");
  });
  const status = document.querySelector<HTMLElement>("[data-material-status]");
  if (status !== null) status.textContent = "WebGL unavailable / projects remain available";
}
