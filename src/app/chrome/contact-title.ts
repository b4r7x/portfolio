export type ContactTitleHandle = {
  resize(): void;
  setProgress(progress: number, staticMotion: boolean): void;
  dispose(): void;
};

type GlyphPath = {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly delay: number;
};

const TITLE_GLYPH_PATHS = [
  { x: -46, y: -250, rotation: -11, delay: 0.04 },
  { x: 18, y: -174, rotation: 8, delay: 0 },
  { x: -12, y: -292, rotation: -5, delay: 0.1 },
  { x: 34, y: -214, rotation: 12, delay: 0.06 },
  { x: -28, y: -190, rotation: -8, delay: 0.14 },
  { x: 0, y: -160, rotation: 0, delay: 0.08 },
  { x: 42, y: -278, rotation: 10, delay: 0.02 },
  { x: -20, y: -228, rotation: -7, delay: 0.13 },
  { x: 25, y: -184, rotation: 6, delay: 0.09 },
  { x: -38, y: -266, rotation: -10, delay: 0.16 },
  { x: 54, y: -320, rotation: 16, delay: 0.22 },
] satisfies readonly GlyphPath[];

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function createContactGlyphTitle(element: HTMLHeadingElement): ContactTitleHandle {
  const text = element.textContent ?? "";
  const semantic = document.createElement("span");
  semantic.className = "visually-hidden";
  semantic.textContent = text;
  const layout = document.createElement("span");
  layout.className = "glyph-title__layout";
  layout.setAttribute("aria-hidden", "true");
  const probe = document.createElement("span");
  probe.className = "glyph-title__probe";
  const textNode = document.createTextNode(text);
  probe.append(textNode);
  const layer = document.createElement("span");
  layer.className = "glyph-title__layer";
  const glyphs = Array.from(text, (character) => {
    const glyph = document.createElement("span");
    glyph.className = "glyph-title__glyph";
    glyph.textContent = character;
    layer.append(glyph);
    return glyph;
  });
  layout.append(probe, layer);
  element.replaceChildren(semantic, layout);
  let disposed = false;
  let lastResolved = Number.NaN;

  return {
    resize(): void {
      if (disposed) return;
      const origin = probe.getBoundingClientRect();
      glyphs.forEach((glyph, index) => {
        const range = document.createRange();
        range.setStart(textNode, index);
        range.setEnd(textNode, index + 1);
        const bounds = range.getBoundingClientRect();
        glyph.style.left = `${bounds.left - origin.left}px`;
        glyph.style.top = `${bounds.top - origin.top}px`;
        glyph.style.width = `${bounds.width}px`;
        glyph.style.height = `${bounds.height}px`;
      });
    },
    setProgress(progress: number, staticMotion: boolean): void {
      if (disposed) return;
      const resolved = staticMotion ? 1 : clamp(progress);
      // The glyph styles are a pure function of the resolved progress, so a
      // clamped terminal plateau (0 or 1) that repeats across scroll frames
      // cannot produce a different frame — skip the loop until it moves again.
      if (resolved === lastResolved) return;
      lastResolved = resolved;
      glyphs.forEach((glyph, index) => {
        const path = TITLE_GLYPH_PATHS[index] ?? { x: 0, y: -220, rotation: 0, delay: 0 };
        const local = clamp((resolved - path.delay) / (1 - path.delay));
        const eased = 1 - (1 - local) ** 3;
        glyph.style.opacity = local >= 0.999 ? "1" : clamp(local / 0.18).toFixed(3);
        glyph.style.transform = local >= 0.999
          ? "none"
          : `translate3d(${(path.x * (1 - eased)).toFixed(2)}px, ${(path.y * (1 - eased)).toFixed(2)}px, 0) rotate(${(path.rotation * (1 - eased)).toFixed(2)}deg)`;
        glyph.style.willChange = local >= 0.999 ? "auto" : "transform, opacity";
      });
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      element.textContent = text;
    },
  };
}
