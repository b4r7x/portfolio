// The static links stay usable if this initial DOM contract is incomplete.
export function documentElements() {
  function element(id: string) {
    const node = document.getElementById(id);
    if (!node) throw new Error("Missing portfolio element #" + id);
    return node;
  }
  const canvas = element("etch");
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Missing scene surface");
  return {
    canvas,
    header: element("bar"),
    main: element("content"),
    page: element("page"),
    dialog: element("case-view"),
    file: element("case"),
    menu: element("index"),
  };
}

export function followPointer(signal: AbortSignal) {
  const pointer = { x: -9999, y: -9999, active: false };
  window.addEventListener(
    "pointermove",
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    },
    { signal, passive: true },
  );
  const leave = () => {
    pointer.active = false;
  };
  window.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerType !== "mouse") leave();
    },
    { signal },
  );
  window.addEventListener("pointercancel", leave, { signal });
  document.documentElement.addEventListener("pointerleave", leave, { signal });
  return pointer;
}

export async function loadFonts(signal: AbortSignal) {
  // Include Latin Extended for the name and location. A missing face must
  // not prevent the reader from settling against its fallback metrics.
  const loaded = Promise.allSettled(
    [
      '400 16px "Fragment Mono"',
      '400 16px "IBM Plex Mono"',
      '400 16px "Archivo Variable"',
      '800 16px "Archivo Variable"',
    ].map((face) => document.fonts.load(face, "Łódź ↗")),
  ).then(() => document.fonts.ready);
  // The GPU atlas and the reader must agree when to accept fallback fonts.
  // The reader also remeasures on loadingdone if the font arrives later.
  let timer: number | undefined;
  const fallback = new Promise<void>((resolve) => {
    timer = window.setTimeout(resolve, 4000);
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
  await Promise.race([loaded, fallback]);
  clearTimeout(timer);
}
