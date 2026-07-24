import { createSeededRandom } from "../../shared/deterministic-random";
import { completeCleanup, type PrimaryFailure } from "./cleanup";

const GLYPHS = ["+", "-", "=", "/", "|", ":", "#", "<", ">", "~"] as const;
const FRAME_INTERVAL = 1_000 / 24;
const STATIC_TIME = 3.4;
// Per-frame source-field work is proportional to the cell count, so the grid is
// held to this many cells; typical desktops stay well under it.
export const MAX_FIELD_CELLS = 24_000;

type FieldGrid = {
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly fontSize: number;
};

type FieldSource = {
  readonly position: number;
  readonly lane: number;
  readonly phase: number;
  readonly radius: number;
  readonly speed: number;
};

export type MenuFieldController = {
  dispose(): void;
};

const NOOP_MENU_FIELD = { dispose() {} } satisfies MenuFieldController;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(start: number, end: number, value: number): number {
  const position = clamp((value - start) / (end - start));
  return position * position * (3 - 2 * position);
}

function fract(value: number): number {
  return value - Math.floor(value);
}

function cellHash(column: number, row: number): number {
  let value = Math.imul(column + 11, 0x45d9_f3b) ^ Math.imul(row + 17, 0x119d_e1f3);
  value = Math.imul(value ^ (value >>> 16), 0x7feb_352d);
  return (value ^ (value >>> 15)) >>> 0;
}

function wrappedDistance(value: number, range: number): number {
  const absolute = Math.abs(value);
  return Math.min(absolute, range - absolute);
}

// The field is an 11x15 glyph grid (10x14 narrow). Past MAX_FIELD_CELLS the
// cell size grows with viewport area so ultrawide and 4K overlays hold the grid
// — and its per-frame cost — at the budget instead of multiplying it unbounded.
export function resolveFieldGrid(width: number, height: number): FieldGrid {
  const narrow = width < 720;
  const cellWidth = narrow ? 10 : 11;
  const cellHeight = narrow ? 14 : 15;
  const fontSize = narrow ? 8 : 9;
  const cells = (width / cellWidth) * (height / cellHeight);
  if (cells <= MAX_FIELD_CELLS) return { cellWidth, cellHeight, fontSize };
  const scale = Math.sqrt(cells / MAX_FIELD_CELLS);
  return {
    cellWidth: cellWidth * scale,
    cellHeight: cellHeight * scale,
    fontSize: fontSize * scale,
  };
}

class MenuField implements MenuFieldController {
  private readonly root = document.documentElement;
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly desktopMotion = window.matchMedia("(min-width: 52.001rem) and (hover: hover)");
  private readonly sources: readonly FieldSource[];
  private mutationObserver: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private frameRequest: number | null = null;
  private lastDraw = 0;
  private width = 1;
  private height = 1;
  private pointerX = 0.5;
  private pointerY = 0.5;
  private pointerActive = false;
  private openedAt = 0;
  private wasOpen = false;
  private disposed = false;
  private readonly canvasAttributes: readonly [string, string][];
  private readonly canvasStyle: { readonly width: string; readonly height: string };

  constructor(
    private readonly overlay: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly context: CanvasRenderingContext2D,
  ) {
    this.canvasAttributes = Array.from(
      canvas.attributes,
      ({ name, value }) => [name, value],
    );
    this.canvasStyle = { width: canvas.style.width, height: canvas.style.height };
    const random = createSeededRandom(0x1d0e_2026);
    this.sources = Array.from({ length: 8 }, (_, index) => ({
      position: index / 8 + random() * 0.07,
      lane: 0.06 + random() * 0.88,
      phase: random() * Math.PI * 2,
      radius: 0.09 + random() * 0.07,
      speed: 0.005 + random() * 0.007,
    }));
    try {
      const mutationObserver = new MutationObserver(this.sync);
      this.mutationObserver = mutationObserver;
      mutationObserver.observe(this.root, {
        attributes: true,
        attributeFilter: ["data-index-open"],
      });
      const resizeObserver = new ResizeObserver(this.resize);
      this.resizeObserver = resizeObserver;
      resizeObserver.observe(this.overlay);
      this.overlay.addEventListener("pointermove", this.handlePointerMove, { passive: true });
      this.overlay.addEventListener("pointerleave", this.handlePointerLeave);
      document.addEventListener("visibilitychange", this.sync);
      this.reducedMotion.addEventListener("change", this.sync);
      this.desktopMotion.addEventListener("change", this.sync);
      this.resize();
    } catch (error: unknown) {
      this.cleanup({ error });
    }
  }

  dispose(): void {
    this.cleanup();
  }

  private cleanup(primaryFailure?: PrimaryFailure): void {
    if (this.disposed) {
      if (primaryFailure !== undefined) throw primaryFailure.error;
      return;
    }
    this.disposed = true;
    completeCleanup([
      () => this.cancelFrame(),
      () => this.desktopMotion.removeEventListener("change", this.sync),
      () => this.reducedMotion.removeEventListener("change", this.sync),
      () => document.removeEventListener("visibilitychange", this.sync),
      () => this.overlay.removeEventListener("pointerleave", this.handlePointerLeave),
      () => this.overlay.removeEventListener("pointermove", this.handlePointerMove),
      () => this.resizeObserver?.disconnect(),
      () => this.mutationObserver?.disconnect(),
      () => {
        for (const { name } of Array.from(this.canvas.attributes)) this.canvas.removeAttribute(name);
        for (const [name, value] of this.canvasAttributes) this.canvas.setAttribute(name, value);
        // Opening measures the field, writing an inline pixel box; teardown must
        // restore the authored inline size so the DOM returns to static markup.
        this.canvas.style.width = this.canvasStyle.width;
        this.canvas.style.height = this.canvasStyle.height;
      },
    ], primaryFailure);
  }

  private readonly resize = (): void => {
    const bounds = this.overlay.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return;
    this.width = Math.round(bounds.width);
    this.height = Math.round(bounds.height);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.round(this.width * pixelRatio);
    const height = Math.round(this.height * pixelRatio);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
    }
    this.context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    this.sync();
  };

  private readonly sync = (): void => {
    if (this.disposed) return;
    const open = this.root.dataset.indexOpen === "true";
    if (open && !this.wasOpen) this.openedAt = performance.now() / 1_000;
    this.wasOpen = open;
    if (!open || document.hidden) {
      this.cancelFrame();
      this.canvas.dataset.motion = "paused";
      return;
    }
    if (this.reducedMotion.matches || !this.desktopMotion.matches) {
      this.cancelFrame();
      this.resetPointer();
      this.canvas.dataset.motion = "static";
      this.draw(STATIC_TIME);
      return;
    }
    this.canvas.dataset.motion = "animated";
    this.requestFrame();
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.reducedMotion.matches || !this.desktopMotion.matches) return;
    const bounds = this.overlay.getBoundingClientRect();
    this.pointerX = clamp((event.clientX - bounds.left) / Math.max(1, bounds.width));
    this.pointerY = clamp((event.clientY - bounds.top) / Math.max(1, bounds.height));
    this.pointerActive = true;
    if (this.root.dataset.indexOpen === "true") {
      this.requestFrame();
    }
  };

  private readonly handlePointerLeave = (): void => {
    this.pointerActive = false;
  };

  private resetPointer(): void {
    this.pointerX = 0.5;
    this.pointerY = 0.5;
    this.pointerActive = false;
  }

  private requestFrame(): void {
    if (this.frameRequest !== null || this.disposed) return;
    this.frameRequest = requestAnimationFrame(this.animate);
  }

  private cancelFrame(): void {
    if (this.frameRequest !== null) cancelAnimationFrame(this.frameRequest);
    this.frameRequest = null;
  }

  private readonly animate = (timestamp: number): void => {
    this.frameRequest = null;
    if (
      this.root.dataset.indexOpen !== "true"
      || document.hidden
      || this.reducedMotion.matches
      || !this.desktopMotion.matches
    ) {
      this.sync();
      return;
    }
    if (timestamp - this.lastDraw >= FRAME_INTERVAL) {
      this.lastDraw = timestamp;
      this.draw(timestamp / 1_000);
    }
    this.requestFrame();
  };

  private draw(time: number): void {
    const { context, width, height } = this;
    context.clearRect(0, 0, width, height);
    // The overlay's unfurl reveals the field as a dense glyph wash that
    // drains into the composed state; static frames skip straight to it.
    const settle = this.canvas.dataset.motion === "static"
      ? 1
      : smoothstep(0.05, 0.7, time - this.openedAt);
    const { cellWidth, cellHeight, fontSize } = resolveFieldGrid(width, height);
    const pointerX = this.pointerX * width;
    const pointerY = this.pointerY * height;
    const positions = this.sources.map((source, index) => {
      const radius = source.radius * height * 1.15;
      return {
        x: fract(source.position + time * source.speed) * width,
        y: height * (source.lane + Math.sin(time * (0.16 + index * 0.013) + source.phase) * 0.05),
        // radius squared, hoisted out of the per-cell field loop below.
        radiusSq: radius ** 2,
      };
    });

    context.font = `${fontSize}px "Fragment Mono", ui-monospace, monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (let y = cellHeight / 2, row = 0; y < height; y += cellHeight, row += 1) {
      for (let x = cellWidth / 2, column = 0; x < width; x += cellWidth, column += 1) {
        // The reading band stays near-black: currents run along the top and
        // bottom of the frame with thin side rails, and only the pointer can
        // stir the quiet middle open. Narrow layouts park the spec column at
        // the bottom, so the lower current yields to it there.
        const edgeTop = 1 - smoothstep(0.05, 0.17, y / height);
        const edgeBottom = (1 - smoothstep(0.05, 0.17, 1 - y / height)) * (width < 720 ? 0.25 : 1);
        const edgeY = Math.max(edgeTop, edgeBottom);
        const edgeX = 1 - smoothstep(0.015, 0.05, Math.min(x / width, 1 - x / width));
        const interaction = this.pointerActive
          ? smoothstep(height * 0.28, 0, Math.hypot(x - pointerX, y - pointerY))
          : 0;
        let weight = 0.05 + 0.95 * Math.max(edgeY, edgeX * 0.55);
        weight += (1 - weight) * Math.max(interaction * 0.85, (1 - settle) * 0.9);
        const hash = cellHash(column, row);
        let field = 0;
        for (const source of positions) {
          const dx = wrappedDistance(x - source.x, width);
          const dy = y - source.y;
          field += source.radiusSq / (dx * dx + dy * dy + source.radiusSq * 0.18);
        }
        field += interaction * 0.9;
        const body = smoothstep(0.85, 1.7, field);
        const sprinkle = hash % 17 === 0 ? 0.1 + (hash % 5) * 0.02 : 0;
        const wash = (1 - settle) * (0.05 + (hash % 7) * 0.028);
        const alpha = (body * 0.48 + sprinkle + wash) * weight;
        if (alpha < 0.02) continue;
        const flicker = body > 0.4 ? Math.floor(time * 1.6 + hash % 7) : 0;
        const glyph = GLYPHS[(hash + flicker) % GLYPHS.length];
        const fringe = interaction * (1 - smoothstep(0.2, 0.8, body)) * alpha;
        if (fringe > 0.012) {
          context.fillStyle = `rgb(0 200 220 / ${Math.min(0.42, fringe * 0.75)})`;
          context.fillText(glyph, x - 1.4, y);
          context.fillStyle = `rgb(235 0 145 / ${Math.min(0.36, fringe * 0.68)})`;
          context.fillText(glyph, x + 1.4, y - 0.3);
          context.fillStyle = `rgb(255 205 0 / ${Math.min(0.28, fringe * 0.52)})`;
          context.fillText(glyph, x, y + 1.2);
        }
        context.fillStyle = `rgb(255 255 255 / ${Math.min(0.5, alpha)})`;
        context.fillText(glyph, x, y);
      }
    }
  }
}

export function startMenuField(overlay: HTMLElement): MenuFieldController {
  const canvas = overlay.querySelector<HTMLCanvasElement>("[data-index-field]");
  if (canvas === null) return NOOP_MENU_FIELD;
  const context = canvas.getContext("2d", { alpha: true });
  if (context === null) return NOOP_MENU_FIELD;
  return new MenuField(overlay, canvas, context);
}
