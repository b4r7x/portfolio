// chrome-motion — the site's shared text-motion primitives: the glyph roll
// (hover scramble on link labels) and the decode typeset (mono text resolving
// left-to-right through a small glyph set). Extracted from site-chrome so the
// case controller runs the same physics instead of inventing a parallel one.

const ROLL_GLYPHS = "B4R7X{}[]<>/\\01_+*";

type GlyphRollOptions = {
  // Pin the nearest control's aria-label to the resting text so the roll can
  // never mutate the accessible name. Callers whose rolled element is already
  // aria-hidden (the registry loci) pass false — pinning would replace the
  // row's full name with just the rolled fragment.
  readonly pinLabel?: boolean;
  // Timing profile: char i settles once its local time passes resolveAtMs
  // (staggered by stepMs per char); the draw hard-stops at runMs. Defaults
  // preserve the original site-chrome roll exactly.
  readonly resolveAtMs?: number;
  readonly stepMs?: number;
  readonly runMs?: number;
};

export type GlyphRollHandle = { dispose(): void };

export function bindGlyphRoll(
  element: HTMLElement,
  reducedMotion: MediaQueryList,
  options: GlyphRollOptions = {},
): GlyphRollHandle {
  const { pinLabel = true, resolveAtMs = 380, stepMs = 28, runMs = 520 } = options;
  const original = element.textContent ?? "";
  const control = pinLabel ? element.closest<HTMLElement>("a, button, summary") : null;
  let installedLabel = false;
  if (control !== null && !control.hasAttribute("aria-label")) {
    control.setAttribute("aria-label", original);
    installedLabel = true;
  }
  let frame: number | null = null;

  const stop = (): void => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    element.textContent = original;
  };

  const play = (): void => {
    stop();
    if (reducedMotion.matches) return;
    const started = performance.now();
    const draw = (timestamp: number): void => {
      if (reducedMotion.matches) {
        stop();
        return;
      }
      const elapsed = timestamp - started;
      element.textContent = Array.from(original, (character, index) => {
        if (character === " ") return character;
        const local = elapsed - index * stepMs;
        if (local >= resolveAtMs) return character;
        const glyphIndex = Math.max(0, Math.floor(local / 46) + index * 3);
        return ROLL_GLYPHS[glyphIndex % ROLL_GLYPHS.length] ?? character;
      }).join("");
      if (elapsed < runMs) frame = requestAnimationFrame(draw);
      else stop();
    };
    frame = requestAnimationFrame(draw);
  };

  const owner = element.parentElement;
  owner?.addEventListener("pointerenter", play);
  owner?.addEventListener("focus", play);
  let disposed = false;
  return {
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stop();
      owner?.removeEventListener("focus", play);
      owner?.removeEventListener("pointerenter", play);
      if (installedLabel && control?.getAttribute("aria-label") === original) {
        control.removeAttribute("aria-label");
      }
    },
  };
}

export const DECODE_GLYPHS = "+-=/|:#<>~";
// Every glyph in flight flips through the set on this period.
const DECODE_FLIP_MS = 48;

// The house scramble: what an unsettled glyph shows at `elapsedMs`. `phase`
// spreads the flips so no two positions flip in unison — a glyph's index in
// its line, plus any per-line seed. Spaces never scramble. ONE formula for
// every decode on the site, including the callers whose per-span layouts
// (the contact glyph title, the site-index reveal) cannot go through
// createDecode.
export function decodeGlyphAt(character: string, phase: number, elapsedMs: number): string {
  if (character === " ") return character;
  const glyphIndex = phase * 7 + Math.floor(elapsedMs / DECODE_FLIP_MS) * 3;
  return DECODE_GLYPHS[glyphIndex % DECODE_GLYPHS.length] ?? character;
}

type DecodeOptions = {
  // Char i settles at baseMs + i * charMs — the footer-status formula. Pass
  // windowMs instead to fit the whole line into a fixed budget regardless of
  // its length (registry loci and hunk labels vary widely).
  readonly baseMs?: number;
  readonly charMs?: number;
  readonly windowMs?: number;
};

export type DecodeHandle = {
  readonly decodeTo: (text: string, onSettle?: () => void) => void;
  readonly stop: () => void;
};

// One reusable decoder per element: decodeTo scrambles toward `text` and
// settles on it exactly — onSettle fires at that moment (immediately under
// reduced motion; an interrupting decodeTo/stop forfeits it); stop cancels a
// draw mid-flight and writes the final text, so callers can always trust the
// settled textContent.
export function createDecode(
  element: HTMLElement,
  reducedMotion: MediaQueryList,
  options: DecodeOptions = {},
): DecodeHandle {
  const baseMs = options.baseMs ?? 90;
  let frame: number | null = null;
  let current = element.textContent ?? "";

  const settle = (text: string): void => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    element.textContent = text;
  };

  const decodeTo = (text: string, onSettle?: () => void): void => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    current = text;
    if (reducedMotion.matches) {
      settle(text);
      onSettle?.();
      return;
    }
    const charMs = options.windowMs !== undefined
      ? Math.max(4, (options.windowMs - baseMs) / Math.max(1, text.length - 1))
      : options.charMs ?? 24;
    const started = performance.now();
    const draw = (timestamp: number): void => {
      if (reducedMotion.matches) {
        settle(text);
        onSettle?.();
        return;
      }
      const elapsed = timestamp - started;
      element.textContent = Array.from(text, (character, position) => {
        if (elapsed >= baseMs + position * charMs) return character;
        return decodeGlyphAt(character, position, elapsed);
      }).join("");
      if (elapsed < baseMs + (text.length - 1) * charMs) frame = requestAnimationFrame(draw);
      else {
        settle(text);
        onSettle?.();
      }
    };
    frame = requestAnimationFrame(draw);
  };

  return { decodeTo, stop: () => settle(current) };
}
