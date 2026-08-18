export function textBounds(element: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(element);
  const bounds = range.getBoundingClientRect();
  const rect = bounds.width > 0 && bounds.height > 0
    ? bounds
    : element.getBoundingClientRect();
  // The scene's journey copy motion holds an exit translate on the card body
  // (scene/journey/copy-motion.ts EXIT_DISTANCE_PX / PIN_EXIT_DISTANCE_PX):
  // a released band STANDS at the full offset, and a crossing decays it only
  // over the settle tween. The rect's contract is the ENGAGED card — the
  // close's reverse FLIP parks the clone on it whole beats later, when the
  // engaged offset is zero — so a read taken off-window or mid-settle must
  // shed the live offset or the clone parks beside the real title and the
  // swap shows the difference as a terminal jump (2026-08-08). The open's
  // takeoff pays the same correction — its clone departs from the settled
  // point rather than a mid-settle transient, a ≤24px difference alive for
  // one settle tween at most. Only the scene's inline writes come off, and
  // only their translation: the chain carries no stylesheet transforms and
  // the scene never writes scale.
  const copy = element.closest<HTMLElement>("[data-journey-copy]");
  if (copy === null) return rect;
  let offsetX = 0;
  let offsetY = 0;
  let node: HTMLElement | null = element;
  while (node !== null) {
    if (node.style.transform !== "") {
      const computed = getComputedStyle(node).transform;
      if (computed !== "none") {
        const matrix = new DOMMatrixReadOnly(computed);
        offsetX += matrix.e;
        offsetY += matrix.f;
      }
    }
    if (node === copy) break;
    node = node.parentElement;
  }
  return new DOMRect(rect.x - offsetX, rect.y - offsetY, rect.width, rect.height);
}

export type TitleFlight = {
  readonly element: HTMLElement;
  readonly from: { x: number; y: number; scaleX: number; scaleY: number };
};

// Ink: plain colors, deliberately NOT difference-blended mid-flight — a
// blended plate inherits every pixel of the glyph noise it crosses (canvas
// strokes, blade edge bands) inverted into its own letterforms, and the name
// kept vanishing "under the pixels".
export const LANDING_INK = "rgb(15, 16, 22)";

export type ShutterWipeHandle = {
  readonly update: () => void;
  readonly park: () => void;
};

// A clock ramp could only approximate the cover: it recolored the WHOLE plate
// on the timeline's schedule, so any frame where a blade edge actually sat
// across the glyphs printed the wrong contrast on one side of it — the name
// flashed invisible whenever the ramp ran ahead of, or behind, the blade
// really crossing the text (2026-08-08). The wipe makes the cover side a
// per-pixel fact instead: one superimposed copy of the plate per blade,
// clipped every frame to that blade's live footprint in plate-local space and
// colored for the blade ground, while the plate underneath keeps the page
// ground's color. Both grounds are flat fills, so flat ink is the exact
// rendering — the noise hazard above never applies to a blade body. The 12px
// glyph edge bands get the body's color for the frames they cross the text;
// they are noise bands by design and sweep a given line in under two frames.
export function createShutterWipe(
  element: HTMLElement,
  panels: readonly { readonly node: HTMLElement }[],
  darkLanding: boolean,
): ShutterWipeHandle {
  // Read once, before the first overlay lands: element.textContent
  // concatenates appended overlays too, so a per-iteration read would double
  // the name on every subsequent copy.
  const text = element.textContent;
  const overlays = panels.map(({ node }) => {
    const overlay = document.createElement("span");
    overlay.textContent = text;
    Object.assign(overlay.style, {
      position: "absolute",
      left: "0",
      top: "0",
      whiteSpace: "pre",
      // Ink blades carry the case white; inverted (paper) blades carry the
      // landing's ink.
      color: darkLanding ? LANDING_INK : "#fff",
      clipPath: "inset(0 0 100% 0)",
    });
    element.append(overlay);
    return { node, overlay };
  });
  // The plate's untransformed size never changes mid-flight (fixed position,
  // pre-wrapped line), so it is read once here — fractional, not the rounded
  // offset pair — and each frame is one read pass over the live rects, then
  // one write pass over the clips: interleaving them forced a layout per
  // blade on a page already paying for the canvas.
  const local = element.getBoundingClientRect();
  const width = local.width;
  const height = local.height;
  let parked = false;
  return {
    update(): void {
      if (parked || width <= 0 || height <= 0) return;
      const plate = element.getBoundingClientRect();
      if (plate.width <= 0 || plate.height <= 0) return;
      // clip-path lives in the plate's untransformed local space; the flight
      // scales it, so viewport intersections map back through the live scale.
      const scaleX = plate.width / width;
      const scaleY = plate.height / height;
      const blades = overlays.map(({ node }) => node.getBoundingClientRect());
      overlays.forEach(({ overlay }, index) => {
        const blade = blades[index];
        if (blade === undefined) return;
        const top = Math.max(0, (blade.top - plate.top) / scaleY);
        const right = Math.max(0, (plate.right - blade.right) / scaleX);
        const bottom = Math.max(0, (plate.bottom - blade.bottom) / scaleY);
        const left = Math.max(0, (blade.left - plate.left) / scaleX);
        overlay.style.clipPath = top + bottom >= height || left + right >= width
          ? "inset(0 0 100% 0)"
          : `inset(${top}px ${right}px ${bottom}px ${left}px)`;
      });
    },
    park(): void {
      parked = true;
      for (const { overlay } of overlays) overlay.remove();
    },
  };
}

// The clone carries the hero title's computed type at FULL size and starts
// scaled DOWN to the card rect (downscaled glyphs stay crisp; upscaling the
// card's smaller type would land blurry). Text rects, not line boxes, are the
// contract on both ends: the inset correction pins the clone's text rect onto
// the hero's, and the transform origin is that same text corner so the flight
// maps text-corner to text-corner exactly despite line-height slack. z 22:
// above the shutter field (z 20), below the skip link (z 30). The close
// reuses the same clone geometry with from/to swapped.
export function createTitleFlight(
  source: DOMRectReadOnly,
  title: HTMLHeadingElement,
): TitleFlight | null {
  const target = textBounds(title);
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
    // Copied from the heading rather than left on the UA default: if the
    // clone's kerning or ligature setting drifted from the target's, the
    // plate would print a different measure from the name it is pinned to and
    // the handoff from plate to heading would read as a jump on the last
    // glyphs. Nothing asserts this — flipLandingError measures the heading
    // against a centre read off the heading — so the clone's measure has to
    // be right by construction.
    fontKerning: style.fontKerning,
    fontVariantLigatures: style.fontVariantLigatures,
    color: "#fff",
    willChange: "transform",
  });
  document.body.append(element);
  const inset = textBounds(element);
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
