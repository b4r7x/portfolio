import type { MaterialPreviewMode } from "../material-preview";

const MATERIAL_MODES = ["solid", "wire", "points", "glyphs"] as const;

type MaterialInstrumentOptions = {
  readonly onChange: (mode: MaterialPreviewMode | null) => void;
};

function isMaterialMode(value: unknown): value is MaterialPreviewMode {
  return typeof value === "string"
    && MATERIAL_MODES.some((mode) => mode === value);
}

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`Missing required material instrument element: ${selector}`);
  }
  return element;
}

export class MaterialInstrument {
  private readonly section = requiredElement<HTMLElement>(".chapter--xray");
  private readonly controls = requiredElement<HTMLElement>(".material-switcher");
  private readonly status = requiredElement<HTMLElement>("[data-material-status]");
  private readonly buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-material-mode]"),
  );
  private readonly observer: IntersectionObserver;
  private lockedMode: MaterialPreviewMode | null = null;
  private previewMode: MaterialPreviewMode | null = null;
  private sectionVisible = false;
  private active = false;

  constructor(private readonly options: MaterialInstrumentOptions) {
    this.observer = new IntersectionObserver(this.handleIntersection, {
      threshold: [0, 0.18, 0.5],
    });
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.controls.addEventListener("pointerover", this.handlePointerOver);
    this.controls.addEventListener("pointerleave", this.handlePointerLeave);
    this.controls.addEventListener("focusin", this.handleFocusIn);
    this.controls.addEventListener("focusout", this.handleFocusOut);
    this.controls.addEventListener("click", this.handleClick);
    this.controls.addEventListener("keydown", this.handleKeydown);
    window.addEventListener("b4r7x:webgl-fallback", this.handleWebGLFallback);
    this.observer.observe(this.section);
    this.render();
  }

  dispose(): void {
    if (!this.active) return;
    this.active = false;
    this.controls.removeEventListener("pointerover", this.handlePointerOver);
    this.controls.removeEventListener("pointerleave", this.handlePointerLeave);
    this.controls.removeEventListener("focusin", this.handleFocusIn);
    this.controls.removeEventListener("focusout", this.handleFocusOut);
    this.controls.removeEventListener("click", this.handleClick);
    this.controls.removeEventListener("keydown", this.handleKeydown);
    window.removeEventListener("b4r7x:webgl-fallback", this.handleWebGLFallback);
    this.observer.disconnect();
    this.options.onChange(null);
  }

  private readonly handleWebGLFallback = (): void => {
    this.dispose();
  };

  private readonly handleIntersection = (entries: readonly IntersectionObserverEntry[]): void => {
    const entry = entries.find((candidate) => candidate.target === this.section);
    if (entry === undefined) return;
    this.sectionVisible = entry.isIntersecting && entry.intersectionRatio >= 0.18;
    if (!this.sectionVisible) this.setPreview(null);
  };

  private readonly handlePointerOver = (event: PointerEvent): void => {
    const mode = this.modeFromTarget(event.target);
    if (mode !== null) this.setPreview(mode);
  };

  private readonly handlePointerLeave = (): void => {
    this.setPreview(this.lockedMode);
  };

  private readonly handleFocusIn = (event: FocusEvent): void => {
    const mode = this.modeFromTarget(event.target);
    if (mode !== null) this.setPreview(mode);
  };

  private readonly handleFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    if (next instanceof Node && this.controls.contains(next)) return;
    this.setPreview(this.lockedMode);
  };

  private readonly handleClick = (event: MouseEvent): void => {
    const mode = this.modeFromTarget(event.target);
    if (mode === null) return;
    this.lockedMode = this.lockedMode === mode ? null : mode;
    this.setPreview(this.lockedMode);
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    this.lockedMode = null;
    this.setPreview(null);
  };

  private modeFromTarget(target: EventTarget | null): MaterialPreviewMode | null {
    if (!(target instanceof Element)) return null;
    const button = target.closest<HTMLButtonElement>("[data-material-mode]");
    const mode = button?.dataset.materialMode;
    return isMaterialMode(mode) ? mode : null;
  }

  private setPreview(mode: MaterialPreviewMode | null): void {
    this.previewMode = this.sectionVisible ? mode : null;
    this.options.onChange(this.previewMode);
    window.dispatchEvent(new CustomEvent("b4r7x:material-preview", {
      detail: this.previewMode,
    }));
    this.render();
  }

  private render(): void {
    for (const button of this.buttons) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.materialMode === this.lockedMode),
      );
    }
    this.status.textContent = this.previewMode === null
      ? "Auto / scroll-controlled"
      : `${this.previewMode} / ${this.lockedMode === this.previewMode ? "locked" : "preview"}`;
  }
}
