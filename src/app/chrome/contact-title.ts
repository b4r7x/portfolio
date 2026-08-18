import { decodeGlyphAt } from "../../shared/text-motion";

export type ContactTitleHandle = {
  resize(): void;
  setEntered(entered: boolean, staticMotion: boolean): void;
  dispose(): void;
};

// The title's entrance is fade + decode per glyph (2026-08-18 ink-only
// reveals: chrome text resolves by decode, never by travelling in). The rhythm
// is the old fly-in's per-glyph offsets kept as time: glyph i begins
// TITLE_GLYPH_RHYTHM[i] * STAGGER_MS after the title enters, so "Still" leads,
// "here" follows and "?" lands last. Each glyph fades over FADE_MS while it
// flips through the house decode set (text-motion.ts decodeGlyphAt), and
// rests on its letter at DECODE_MS.
const TITLE_GLYPH_RHYTHM = [0.04, 0, 0.1, 0.06, 0.14, 0.08, 0.02, 0.13, 0.09, 0.16, 0.22];
const STAGGER_MS = 1400;
const FADE_MS = 220;
const DECODE_MS = 420;

// The absolute glyph layer decodes here instead of through createDecode: that
// primitive owns one element's whole textContent, while this title is a row of
// positioned spans on one clock that need per-position phase (glyph index as
// the decode phase) so no two letters flip in unison.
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
  const characters = Array.from(text);
  const glyphs = characters.map((character) => {
    const glyph = document.createElement("span");
    glyph.className = "glyph-title__glyph";
    glyph.dataset.glyph = character;
    glyph.textContent = character;
    layer.append(glyph);
    return glyph;
  });
  layout.append(probe, layer);
  element.replaceChildren(semantic, layout);
  const painted = characters.map((character) => ({ text: character, opacity: "" }));
  let disposed = false;
  let entered: boolean | null = null;
  let startedAt: number | null = null;
  let frame: number | null = null;

  const paint = (index: number, glyphText: string, opacity: string): void => {
    const glyph = glyphs[index];
    const last = painted[index];
    if (glyph === undefined || last === undefined) return;
    if (last.text !== glyphText) {
      last.text = glyphText;
      glyph.textContent = glyphText;
    }
    if (last.opacity !== opacity) {
      last.opacity = opacity;
      glyph.style.opacity = opacity;
    }
  };
  const settle = (opacity: "0" | "1"): void => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    startedAt = null;
    characters.forEach((character, index) => paint(index, character, opacity));
  };
  const draw = (timestamp: number): void => {
    frame = null;
    startedAt ??= timestamp;
    const elapsed = timestamp - startedAt;
    let pending = false;
    characters.forEach((character, index) => {
      const local = elapsed - (TITLE_GLYPH_RHYTHM[index] ?? 0) * STAGGER_MS;
      if (local >= DECODE_MS) {
        paint(index, character, "1");
        return;
      }
      pending = true;
      if (local < 0) {
        paint(index, character, "0");
        return;
      }
      paint(
        index,
        decodeGlyphAt(character, index, local),
        local >= FADE_MS ? "1" : (local / FADE_MS).toFixed(3),
      );
    });
    if (pending) frame = requestAnimationFrame(draw);
  };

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
    setEntered(next: boolean, staticMotion: boolean): void {
      if (disposed) return;
      if (next && staticMotion) {
        entered = true;
        settle("1");
        return;
      }
      if (next === entered) return;
      entered = next;
      if (!next) {
        settle("0");
        return;
      }
      startedAt = null;
      if (frame === null) frame = requestAnimationFrame(draw);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      element.textContent = text;
    },
  };
}
