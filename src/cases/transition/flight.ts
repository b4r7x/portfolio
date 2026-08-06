function titleBounds(title: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(title);
  const bounds = range.getBoundingClientRect();
  return bounds.width > 0 && bounds.height > 0 ? bounds : title.getBoundingClientRect();
}

export type TitleFlight = {
  readonly element: HTMLElement;
  readonly from: { x: number; y: number; scaleX: number; scaleY: number };
};

// The clone carries the hero title's computed type at FULL size and starts
// scaled DOWN to the card rect (downscaled glyphs stay crisp; upscaling the
// card's smaller type would land blurry). Text rects, not line boxes, are the
// contract on both ends: the inset correction pins the clone's text rect onto
// the hero's, and the transform origin is that same text corner so the flight
// maps text-corner to text-corner exactly despite line-height slack. z 22:
// above the shutter field (z 20), below the skip link (z 30). The close
// reuses the same clone geometry with from/to swapped.
// Ink: a plain color the flight choreography ramps between LANDING_INK (what
// the difference-blended card visually renders on paper) and the case white.
// Deliberately NOT difference-blended itself: a blended clone inverts to
// black against every light blade edge it crosses — the name kept vanishing
// "under the pixels" mid-flight.
// cover 0 = the landing card's visual ink, cover 1 = case white. A dark
// landing sits under INVERTED (paper) blades, so its plate runs the opposite
// ramp — white on its dark ground, ink while the paper cover holds, and back
// to case white as `uncover` reports the release opening onto the black page.
export function createInkRamp(
  darkLanding: boolean,
): (cover: number, uncover?: number) => string {
  const clamp = (value: number): number => Math.min(1, Math.max(0, value));
  const lerp = (m: number): string =>
    `rgb(${Math.round(15 + 240 * m)}, ${Math.round(16 + 239 * m)}, ${Math.round(22 + 233 * m)})`;
  if (darkLanding) return (cover, uncover = 0) => lerp(1 - clamp(cover) * (1 - clamp(uncover)));
  return (cover) => lerp(clamp(cover));
}

export function createTitleFlight(
  source: DOMRectReadOnly,
  title: HTMLHeadingElement,
): TitleFlight | null {
  const target = titleBounds(title);
  if (target.width <= 0 || target.height <= 0 || source.width <= 0 || source.height <= 0) {
    return null;
  }
  const style = getComputedStyle(title);
  for (const stale of document.querySelectorAll("[data-case-title-flight]")) stale.remove();
  const element = document.createElement("div");
  element.dataset.caseTitleFlight = "true";
  element.textContent = title.textContent;
  element.setAttribute("aria-hidden", "true");
  Object.assign(element.style, {
    position: "fixed",
    left: "0",
    top: "0",
    zIndex: "22",
    margin: "0",
    whiteSpace: "pre",
    pointerEvents: "none",
    fontFamily: style.fontFamily,
    fontWeight: style.fontWeight,
    fontSize: style.fontSize,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    color: "#fff",
    willChange: "transform",
  });
  document.body.append(element);
  const inset = titleBounds(element);
  element.style.left = `${target.left - inset.left}px`;
  element.style.top = `${target.top - inset.top}px`;
  element.style.transformOrigin = `${inset.left}px ${inset.top}px`;
  return {
    element,
    from: {
      x: source.left - target.left,
      y: source.top - target.top,
      scaleX: source.width / target.width,
      scaleY: source.height / target.height,
    },
  };
}

export { titleBounds };
