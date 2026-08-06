const CELL_H = 17;
const LEVELS = 12;
const GLYPHS = "01<>/=+*#:.-";

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// The cut cover owns the landing⇄case swap (2026-08-06, transition/shutter.ts):
// blades carry the ink over the page, so no wipe paints into the case's own
// drain canvas any more. What survives is the canvas itself — the case keeps a
// 2D surface under its content that outlives WebGL context loss — and this
// class owns exactly its backing-store size and its clearing. The glyph cell
// metric below is still the paper edge's grammar (paper-edge.ts).
export class GlyphDrain {
  private readonly ctx: CanvasRenderingContext2D;
  private cssW = 0;
  private cssH = 0;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: true });
    if (ctx === null) throw new Error("drain: no 2d context");
    this.ctx = ctx;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.cssW = cssW;
    this.cssH = cssH;
    const canvas = this.ctx.canvas;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.cssW, this.cssH);
  }

  dispose(): void {
    this.clear();
  }
}

export { CELL_H, GLYPHS, LEVELS, clamp01, smoothstep };
