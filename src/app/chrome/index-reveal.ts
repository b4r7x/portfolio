import { DECODE_GLYPHS } from "../../shared/text-motion";

export type IndexRevealHandle = { play(): void; stop(): void; dispose(): void };

type DecodeTarget = {
  readonly element: HTMLElement;
  readonly text: string;
  readonly delay: number;
  readonly seed: number;
};

type RowStyleBaseline = {
  readonly element: HTMLElement;
  readonly decodeStart: string;
  readonly decodeRun: string;
};

export function createIndexReveal(
  index: HTMLDetailsElement,
  reducedMotion: MediaQueryList,
): IndexRevealHandle {
  const targets: DecodeTarget[] = [];
  const rowStyles: RowStyleBaseline[] = [];
  Array.from(index.querySelectorAll<HTMLElement>(".site-index__nav a")).forEach((row, rowIndex) => {
    rowStyles.push({
      element: row,
      decodeStart: row.style.getPropertyValue("--decode-start"),
      decodeRun: row.style.getPropertyValue("--decode-run"),
    });
    row.querySelectorAll<HTMLElement>("span").forEach((span, spanIndex) => {
      const text = span.textContent ?? "";
      const delay = 320 + rowIndex * 70 + spanIndex * 40;
      targets.push({ element: span, text, delay, seed: rowIndex * 13 + spanIndex * 5 });
      if (spanIndex === 1) {
        row.style.setProperty("--decode-start", `${delay}ms`);
        row.style.setProperty("--decode-run", `${90 + (text.length - 1) * 26}ms`);
      }
    });
  });
  const reference = index.querySelector<HTMLElement>("[data-index-decode]");
  if (reference !== null) {
    targets.push({ element: reference, text: reference.textContent ?? "", delay: 440, seed: 3 });
  }
  let frame: number | null = null;
  let disposed = false;

  const stop = (): void => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    for (const target of targets) target.element.textContent = target.text;
  };
  const play = (): void => {
    stop();
    if (disposed || reducedMotion.matches) return;
    const started = performance.now();
    const draw = (timestamp: number): void => {
      const elapsed = timestamp - started;
      let settled = true;
      for (const target of targets) {
        const local = elapsed - target.delay;
        if (local < 0) {
          settled = false;
          continue;
        }
        target.element.textContent = Array.from(target.text, (character, position) => {
          if (character === " ") return character;
          if (local >= 90 + position * 26) return character;
          const glyphIndex = target.seed + position * 7 + Math.floor(local / 48) * 3;
          return DECODE_GLYPHS[glyphIndex % DECODE_GLYPHS.length] ?? character;
        }).join("");
        if (local < 90 + (target.text.length - 1) * 26) settled = false;
      }
      if (settled) stop();
      else frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  };
  // A live preference flip must settle the reveal to its final text; a CSS
  // media rule cannot cancel this scripted RAF.
  const onReducedMotionChange = (event: MediaQueryListEvent): void => {
    if (event.matches) stop();
  };

  reducedMotion.addEventListener("change", onReducedMotionChange);

  return {
    play,
    stop,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      reducedMotion.removeEventListener("change", onReducedMotionChange);
      stop();
      for (const row of rowStyles) {
        if (row.decodeStart === "") row.element.style.removeProperty("--decode-start");
        else row.element.style.setProperty("--decode-start", row.decodeStart);
        if (row.decodeRun === "") row.element.style.removeProperty("--decode-run");
        else row.element.style.setProperty("--decode-run", row.decodeRun);
      }
    },
  };
}
