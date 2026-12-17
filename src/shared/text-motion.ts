const DECODE_GLYPHS = "+-=/|:#<>~";
export const DECODE_FLIP_MS = 48;

// Each position starts on a different sign. A space retains its advance
// even when both neighbouring glyphs are still resolving.
export function decodeGlyphAt(character: string, phase: number, elapsedMs: number): string {
  if (character === " ") return character;
  const index = phase * 7 + Math.floor(elapsedMs / DECODE_FLIP_MS) * 3;
  return DECODE_GLYPHS[index % DECODE_GLYPHS.length] ?? character;
}
