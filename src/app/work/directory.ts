import { createDecode, DECODE_GLYPHS, type DecodeHandle } from "../../shared/text-motion";

const RESTING_GLYPHS = "index b4r7x..2026";
// One activation, one clock: the hovered row's name and the readout glyphs
// decode over the same window, left to right, one row at a time. The two are
// read as a single 360ms gesture, so they must never be tuned apart — same
// window, same house glyph set; the readout draws its glyphs at random where
// the name decodes deterministically, and pins the phrase's structural "/".
const DECODE_MS = 360;

// Entrance thresholds (2026-08-18 ink-only reveals): the rows' mono columns
// print through the house decode as each row starts its opacity entrance —
// the translate rise is gone from the CSS, so the scramble IS the arrival.
// The field window MIRRORS app/journey/work.css (--field-enter = (beat - 0.18)
// / 0.1) and the two must change together. The row stagger has ONE owner:
// this module publishes each row's --row-start and the shared --row-span
// (the heading.ts --char-step/--char-span idiom) and work.css only reads them.
const FIELD_ENTER_START = 0.18;
const FIELD_ENTER_SPAN = 0.1;
// Rows start 0.55/n apart in REVERSE DOM order — the last row lands first —
// each ramping over what is left of the field, floored at 0.2.
const ROW_STAGGER_SHARE = 0.55;
const MIN_ROW_SPAN = 0.2;

export type WorkReadout = {
  readonly root: HTMLElement;
  readonly glyphs: readonly HTMLElement[];
  readonly caption: HTMLElement;
};

export type WorkDirectoryHandle = {
  enterAt(beat: number): void;
  dispose(): void;
};

function randomGlyph(): string {
  return DECODE_GLYPHS.charAt(Math.floor(Math.random() * DECODE_GLYPHS.length));
}

function closestRow(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>("[data-directory-project]");
}

export function createWorkDirectory(
  directory: HTMLElement,
  readout: WorkReadout | null,
): WorkDirectoryHandle {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hoverCapable = window.matchMedia("(hover: hover)");
  // ≤52rem the scene's row cascade owns the reveal (responsive/work.css pins
  // --field-enter to 1), so the beat clock must never scramble a row that is
  // already standing.
  const smallViewport = window.matchMedia("(max-width: 52rem)");
  let decodeFrame = 0;
  let activeRow: HTMLElement | null = null;
  let hoverAttached = false;
  let disposed = false;

  const rows = Array.from(directory.querySelectorAll<HTMLElement>("[data-directory-project]"));
  const names = new Map<HTMLElement, { readonly decode: DecodeHandle; readonly text: string }>();
  for (const row of rows) {
    const name = row.querySelector<HTMLElement>(".work-directory__name");
    if (name === null) continue;
    names.set(row, {
      decode: createDecode(name, reducedMotion, { baseMs: 0, windowMs: DECODE_MS }),
      text: name.textContent ?? "",
    });
  }
  const settleName = (row: HTMLElement | null): void => {
    if (row !== null) names.get(row)?.decode.stop();
  };

  // The rows' accessible names are pinned as aria-label on each anchor
  // (app/work/project-card.ts), so the entrance scramble never flaps them.
  const rowStep = ROW_STAGGER_SHARE / rows.length;
  directory.style.setProperty(
    "--row-span",
    Math.max(MIN_ROW_SPAN, 1 - rowStep * (rows.length - 1)).toFixed(4),
  );
  const entranceRows = rows.map((row, index) => {
    const start = rowStep * (rows.length - 1 - index);
    row.style.setProperty("--row-start", start.toFixed(4));
    return {
      start,
      entered: false,
      columns: Array.from(
        row.querySelectorAll<HTMLElement>(".work-directory__index, .work-directory__status"),
        (element) => ({
          decode: createDecode(element, reducedMotion, { baseMs: 0, windowMs: DECODE_MS }),
          text: element.textContent ?? "",
        }),
      ),
    };
  });
  const enterAt = (beat: number): void => {
    if (smallViewport.matches) return;
    const field = Math.min(1, Math.max(0, (beat - FIELD_ENTER_START) / FIELD_ENTER_SPAN));
    for (const row of entranceRows) {
      const entering = field > row.start;
      if (entering === row.entered) continue;
      row.entered = entering;
      // Scrubbing back below the threshold settles instead of un-decoding:
      // the row is fading out through the same thresholds anyway, and a
      // half-scrambled line must never be what it leaves behind.
      for (const column of row.columns) {
        if (entering) column.decode.decodeTo(column.text);
        else column.decode.stop();
      }
    }
  };

  const setGlyphs = (value: string): void => {
    for (const glyphs of readout?.glyphs ?? []) glyphs.textContent = value;
  };
  const decodePhrase = (phrase: string): void => {
    cancelAnimationFrame(decodeFrame);
    if (reducedMotion.matches) {
      setGlyphs(phrase);
      return;
    }
    const start = performance.now();
    const render = (now: number): void => {
      const progress = Math.min(1, (now - start) / DECODE_MS);
      const revealed = Math.floor(progress * phrase.length);
      let output = "";
      for (let index = 0; index < phrase.length; index += 1) {
        const character = phrase.charAt(index);
        output += index < revealed || character === "/" || character === " "
          ? character
          : randomGlyph();
      }
      setGlyphs(output);
      if (progress < 1) decodeFrame = requestAnimationFrame(render);
      else setGlyphs(phrase);
    };
    decodeFrame = requestAnimationFrame(render);
  };
  const activate = (row: HTMLElement): void => {
    if (row === activeRow) return;
    // A fast sweep across the list must never leave a half-scrambled name
    // behind, so the outgoing row settles before the incoming one starts.
    settleName(activeRow);
    activeRow?.classList.remove("is-active");
    activeRow = row;
    row.classList.add("is-active");
    // Offset geometry, not rects: the scene's mobile cascade still writes
    // inline transforms on the rows (scene/journey/controller.ts) and
    // offsetTop/offsetHeight are transform-immune (the syncWorkBandTop choice).
    directory.style.setProperty("--active-y", `${row.offsetTop}px`);
    directory.style.setProperty("--active-h", `${row.offsetHeight}px`);
    directory.dataset.active = "true";
    const name = names.get(row);
    if (name !== undefined) name.decode.decodeTo(name.text);
    if (readout === null) return;
    readout.root.dataset.active = "true";
    readout.caption.textContent = row.dataset.readoutCaption ?? "";
    decodePhrase(row.dataset.readoutPhrase ?? "");
  };
  const clear = (): void => {
    settleName(activeRow);
    activeRow?.classList.remove("is-active");
    activeRow = null;
    delete directory.dataset.active;
    if (readout === null) return;
    cancelAnimationFrame(decodeFrame);
    delete readout.root.dataset.active;
    setGlyphs(RESTING_GLYPHS);
    readout.caption.textContent = "";
  };
  const onPointerOver = (event: PointerEvent): void => {
    const row = closestRow(event.target);
    if (row !== null) activate(row);
  };
  const onFocusIn = (event: FocusEvent): void => {
    const row = closestRow(event.target);
    if (row !== null) activate(row);
  };
  const onFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !directory.contains(next)) clear();
  };
  const attachHover = (): void => {
    if (hoverAttached) return;
    hoverAttached = true;
    directory.addEventListener("pointerover", onPointerOver);
    directory.addEventListener("pointerleave", clear);
  };
  const detachHover = (): void => {
    if (!hoverAttached) return;
    hoverAttached = false;
    directory.removeEventListener("pointerover", onPointerOver);
    directory.removeEventListener("pointerleave", clear);
  };
  // A live preference flip must settle the decode to its final state; a CSS
  // media rule cannot cancel this scripted RAF.
  const onReducedMotionChange = (event: MediaQueryListEvent): void => {
    if (!event.matches) return;
    cancelAnimationFrame(decodeFrame);
    settleName(activeRow);
    setGlyphs(activeRow === null ? RESTING_GLYPHS : activeRow.dataset.readoutPhrase ?? "");
  };
  // Hover capability can change in-session (hybrid/device-mode). Detach the
  // pointer handlers when it is lost and drop a hover-only activation, but keep
  // a keyboard focus that still owns the row.
  const onHoverCapabilityChange = (event: MediaQueryListEvent): void => {
    if (event.matches) {
      attachHover();
      return;
    }
    detachHover();
    if (activeRow !== null && activeRow !== document.activeElement) clear();
  };

  if (hoverCapable.matches) attachHover();
  directory.addEventListener("focusin", onFocusIn);
  directory.addEventListener("focusout", onFocusOut);
  reducedMotion.addEventListener("change", onReducedMotionChange);
  hoverCapable.addEventListener("change", onHoverCapabilityChange);
  setGlyphs(RESTING_GLYPHS);

  return {
    enterAt,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      reducedMotion.removeEventListener("change", onReducedMotionChange);
      hoverCapable.removeEventListener("change", onHoverCapabilityChange);
      detachHover();
      directory.removeEventListener("focusin", onFocusIn);
      directory.removeEventListener("focusout", onFocusOut);
      for (const entry of names.values()) entry.decode.stop();
      for (const row of entranceRows) for (const column of row.columns) column.decode.stop();
      clear();
      for (const row of rows) row.style.removeProperty("--row-start");
      directory.style.removeProperty("--row-span");
      directory.style.removeProperty("--active-y");
      directory.style.removeProperty("--active-h");
    },
  };
}
