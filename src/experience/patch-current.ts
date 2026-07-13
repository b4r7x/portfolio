const GLYPHS = ["+", "-", "/", "\\", "{", "}", "[", "]", "0", "1", "<", ">", "#"] as const;
const TOKENS = ["diff", "commit", "patch", "fix", "feat"] as const;
const FRAME_INTERVAL = 1_000 / 24;
const STATIC_TIME = 2.75;

type CurrentSource = {
  readonly position: number;
  readonly lane: number;
  readonly phase: number;
  readonly radius: number;
  readonly speed: number;
  readonly token: string;
};

export type PatchCurrentController = {
  dispose(): void;
};

const NOOP_PATCH_CURRENT = { dispose() {} } satisfies PatchCurrentController;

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

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b_79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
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

class PatchCurrent implements PatchCurrentController {
  private readonly root = document.documentElement;
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly desktopMotion = window.matchMedia("(min-width: 52.001rem) and (hover: hover)");
  private readonly sources: readonly CurrentSource[];
  private readonly mutationObserver: MutationObserver;
  private readonly resizeObserver: ResizeObserver;
  private frameRequest: number | null = null;
  private lastDraw = 0;
  private frameCount = 0;
  private width = 1;
  private height = 1;
  private pointerX = 0.5;
  private pointerY = 0.5;
  private pointerActive = false;
  private disposed = false;

  constructor(
    private readonly footer: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly context: CanvasRenderingContext2D,
  ) {
    const random = createRandom(0xb4a7_2026);
    this.sources = Array.from({ length: 7 }, (_, index) => ({
      position: index / 7 + random() * 0.08,
      lane: random() * 2 - 1,
      phase: random() * Math.PI * 2,
      radius: 0.13 + random() * 0.1,
      speed: 0.006 + random() * 0.006,
      token: TOKENS[index % TOKENS.length] ?? "patch",
    }));
    this.mutationObserver = new MutationObserver(this.sync);
    this.mutationObserver.observe(this.footer, {
      attributes: true,
      attributeFilter: ["data-revealed"],
    });
    this.mutationObserver.observe(this.root, {
      attributes: true,
      attributeFilter: ["data-case-open"],
    });
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.footer);
    this.footer.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    this.footer.addEventListener("pointerleave", this.handlePointerLeave);
    document.addEventListener("visibilitychange", this.sync);
    this.reducedMotion.addEventListener("change", this.sync);
    this.desktopMotion.addEventListener("change", this.sync);
    this.resize();
    this.sync();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelFrame();
    this.mutationObserver.disconnect();
    this.resizeObserver.disconnect();
    this.footer.removeEventListener("pointermove", this.handlePointerMove);
    this.footer.removeEventListener("pointerleave", this.handlePointerLeave);
    document.removeEventListener("visibilitychange", this.sync);
    this.reducedMotion.removeEventListener("change", this.sync);
    this.desktopMotion.removeEventListener("change", this.sync);
  }

  private readonly resize = (): void => {
    const bounds = this.footer.getBoundingClientRect();
    this.width = Math.max(1, Math.round(bounds.width));
    this.height = Math.max(1, Math.round(bounds.height));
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
    const revealed = this.footer.dataset.revealed === "true";
    const paused = document.hidden || this.root.dataset.caseOpen === "true";
    if (!revealed || paused) {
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
    const bounds = this.footer.getBoundingClientRect();
    this.pointerX = clamp((event.clientX - bounds.left) / Math.max(1, bounds.width));
    this.pointerY = clamp((event.clientY - bounds.top) / Math.max(1, bounds.height));
    this.pointerActive = true;
    this.canvas.dataset.interaction = "active";
    if (this.footer.dataset.revealed === "true") {
      this.requestFrame();
    }
  };

  private readonly handlePointerLeave = (): void => {
    this.pointerActive = false;
    this.canvas.dataset.interaction = "idle";
  };

  private resetPointer(): void {
    this.pointerX = 0.5;
    this.pointerY = 0.5;
    this.pointerActive = false;
    this.canvas.dataset.interaction = "idle";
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
      this.footer.dataset.revealed !== "true"
      || this.root.dataset.caseOpen === "true"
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
    const cellWidth = width < 720 ? 9 : 10;
    const cellHeight = width < 720 ? 12 : 13;
    const fontSize = width < 720 ? 8 : 9;
    const pointerX = this.pointerX * width;
    const pointerY = this.pointerY * height;
    const positions = this.sources.map((source, index) => {
      const x = fract(source.position + time * source.speed) * width;
      const mergePulse = smoothstep(-0.1, 0.85, Math.sin(time * 0.18 + source.phase));
      const lane = source.lane * (1 - mergePulse * 0.58);
      let y = height * (
        0.38
        + lane * 0.16
        + Math.sin(time * (0.22 + index * 0.011) + source.phase) * 0.055
      );
      let resolvedX = x;
      if (this.pointerActive) {
        const dx = wrappedDistance(x - pointerX, width);
        const dy = y - pointerY;
        const force = smoothstep(height * 0.42, 0, Math.hypot(dx, dy));
        const direction = x < pointerX ? -1 : 1;
        resolvedX = fract((x + direction * force * 24) / width) * width;
        y += Math.sign(dy || source.lane || 1) * force * 18;
      }
      return {
        x: resolvedX,
        y,
        // radius squared, hoisted out of the per-cell field loop below.
        radiusSq: (source.radius * height * 1.25) ** 2,
        token: source.token,
      };
    });

    context.font = `${fontSize}px "Fragment Mono", ui-monospace, monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (let y = cellHeight / 2, row = 0; y < height; y += cellHeight, row += 1) {
      const lowerFade = 1 - smoothstep(height * 0.56, height * 0.8, y);
      for (let x = cellWidth / 2, column = 0; x < width; x += cellWidth, column += 1) {
        let field = 0;
        for (const source of positions) {
          const dx = wrappedDistance(x - source.x, width);
          const dy = y - source.y;
          field += source.radiusSq / (dx * dx + dy * dy + source.radiusSq * 0.16);
        }
        if (this.pointerActive) {
          const dx = x - pointerX;
          const dy = y - pointerY;
          const radius = height * 0.21;
          field += radius ** 2 / (dx * dx + dy * dy + radius ** 2 * 0.2) * 0.34;
        }
        const body = smoothstep(0.7, 1.52, field) * lowerFade;
        if (body < 0.025) continue;
        const glyph = GLYPHS[cellHash(column, row) % GLYPHS.length] ?? "+";
        const alpha = (0.04 + body * 0.66) * lowerFade;
        const pointerDistance = Math.hypot(x - pointerX, y - pointerY);
        const interaction = this.pointerActive
          ? smoothstep(height * 0.34, 0, pointerDistance)
          : 0;
        const edge = 1 - smoothstep(0.18, 0.78, body);
        const fringe = interaction * edge * alpha;
        if (fringe > 0.012) {
          context.fillStyle = `rgb(0 200 220 / ${Math.min(0.42, fringe * 0.75)})`;
          context.fillText(glyph, x - 1.4, y);
          context.fillStyle = `rgb(235 0 145 / ${Math.min(0.36, fringe * 0.68)})`;
          context.fillText(glyph, x + 1.4, y - 0.3);
          context.fillStyle = `rgb(255 205 0 / ${Math.min(0.28, fringe * 0.52)})`;
          context.fillText(glyph, x, y + 1.2);
        }
        context.fillStyle = `rgb(255 255 255 / ${alpha})`;
        context.fillText(glyph, x, y);
      }
    }

    context.font = `${Math.max(8, fontSize - 1)}px "Fragment Mono", ui-monospace, monospace`;
    for (const [index, source] of positions.entries()) {
      context.fillStyle = `rgb(255 255 255 / ${0.12 + (index % 3) * 0.025})`;
      context.fillText(`${source.token}/${String(index + 1).padStart(2, "0")}`, source.x, source.y);
    }
    this.frameCount += 1;
    this.canvas.dataset.frame = String(this.frameCount);
  }
}

export function startPatchCurrent(): PatchCurrentController {
  const footer = document.querySelector<HTMLElement>(".site-footer");
  if (footer === null) return NOOP_PATCH_CURRENT;
  const canvas = footer.querySelector<HTMLCanvasElement>("[data-patch-current]");
  if (canvas === null) return NOOP_PATCH_CURRENT;
  const context = canvas.getContext("2d", { alpha: true });
  if (context === null) return NOOP_PATCH_CURRENT;
  return new PatchCurrent(footer, canvas, context);
}
