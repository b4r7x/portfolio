const DECODE_GLYPHS = "</>=~#+:*.-|\\";
const RESTING_GLYPHS = "index b4r7x..2026";

export type WorkReadout = {
  readonly root: HTMLElement;
  readonly glyphs: readonly HTMLElement[];
  readonly caption: HTMLElement;
};

type DisposableHandle = { dispose(): void };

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
): DisposableHandle {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hoverCapable = window.matchMedia("(hover: hover)");
  let decodeFrame = 0;
  let activeRow: HTMLElement | null = null;
  let hoverAttached = false;
  let disposed = false;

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
      const progress = Math.min(1, (now - start) / 360);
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
    activeRow?.classList.remove("is-active");
    activeRow = row;
    row.classList.add("is-active");
    directory.style.setProperty("--active-y", `${row.offsetTop}px`);
    directory.style.setProperty("--active-h", `${row.offsetHeight}px`);
    directory.dataset.active = "true";
    if (readout === null) return;
    readout.root.dataset.active = "true";
    readout.caption.textContent = row.dataset.readoutCaption ?? "";
    decodePhrase(row.dataset.readoutPhrase ?? "");
  };
  const clear = (): void => {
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
    dispose(): void {
      if (disposed) return;
      disposed = true;
      reducedMotion.removeEventListener("change", onReducedMotionChange);
      hoverCapable.removeEventListener("change", onHoverCapabilityChange);
      detachHover();
      directory.removeEventListener("focusin", onFocusIn);
      directory.removeEventListener("focusout", onFocusOut);
      clear();
      directory.style.removeProperty("--active-y");
      directory.style.removeProperty("--active-h");
    },
  };
}
