const CELL_W = 12;
const CELL_H = 17;
const LEVELS = 12;
const GLYPHS = "01<>/=+*#:.-";
const NOISE_LW = 6;
const NOISE_LH = 4;
const NOISE_AMP = 0.14;
const WINDOW = 0.12;
const WP_MAX = 1.35;

const INK = "35, 35, 35";
const RESOLVED_FILL = "#030303";
const PAPER_INK = "241, 240, 235";

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function easeInOutSine(x: number): number {
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

export class GlyphDrain {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly atlas: HTMLCanvasElement;
  private readonly atlasCtx: CanvasRenderingContext2D;
  private darkOrigin = false;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private cols = 0;
  private rows = 0;
  private count = 0;
  private threshold = new Float32Array(0);
  private glyphPhase = new Uint16Array(0);
  private flickerMs = new Float32Array(0);
  private originX = 0;
  private originY = 0;
  private spriteW = 0;
  private spriteH = 0;
  private readonly noise = new Float32Array((NOISE_LW + 1) * (NOISE_LH + 1));

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: true });
    if (ctx === null) throw new Error("drain: no 2d context");
    this.ctx = ctx;
    this.atlas = document.createElement("canvas");
    const atlasCtx = this.atlas.getContext("2d", { alpha: true });
    if (atlasCtx === null) throw new Error("drain: no atlas context");
    this.atlasCtx = atlasCtx;
    for (let i = 0; i < this.noise.length; i += 1) this.noise[i] = Math.random();
  }

  setDarkOrigin(dark: boolean): void {
    if (this.darkOrigin === dark) return;
    this.darkOrigin = dark;
    if (this.count > 0) this.buildAtlas();
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    const canvas = this.ctx.canvas;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.cols = Math.ceil(cssW / CELL_W);
    this.rows = Math.ceil(cssH / CELL_H);
    this.count = this.cols * this.rows;
    this.threshold = new Float32Array(this.count);
    this.glyphPhase = new Uint16Array(this.count);
    this.flickerMs = new Float32Array(this.count);
    for (let i = 0; i < this.count; i += 1) {
      this.glyphPhase[i] = (Math.random() * GLYPHS.length) | 0;
      this.flickerMs[i] = 70 + Math.random() * 120;
    }
    this.buildAtlas();
    if (this.originX === 0 && this.originY === 0) {
      this.setOrigin(cssW * 0.5, cssH * 0.5);
    } else {
      this.recomputeThresholds();
    }
  }

  private buildAtlas(): void {
    this.spriteW = Math.max(1, Math.round(CELL_W * this.dpr));
    this.spriteH = Math.max(1, Math.round(CELL_H * this.dpr));
    this.atlas.width = this.spriteW * GLYPHS.length;
    this.atlas.height = this.spriteH * LEVELS;
    const ctx = this.atlasCtx;
    ctx.clearRect(0, 0, this.atlas.width, this.atlas.height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${Math.round(CELL_H * this.dpr * 0.9)}px "Fragment Mono", ui-monospace, monospace`;
    const ink = this.darkOrigin ? PAPER_INK : INK;
    for (let level = 0; level < LEVELS; level += 1) {
      const alpha = (level + 1) / LEVELS;
      ctx.fillStyle = `rgba(${ink}, ${alpha.toFixed(3)})`;
      for (let g = 0; g < GLYPHS.length; g += 1) {
        const cx = g * this.spriteW + this.spriteW / 2;
        const cy = level * this.spriteH + this.spriteH / 2;
        ctx.fillText(GLYPHS[g], cx, cy);
      }
    }
  }

  setOrigin(x: number, y: number): void {
    this.originX = x;
    this.originY = y;
    this.recomputeThresholds();
  }

  private sampleNoise(nx: number, ny: number): number {
    const gx = nx * NOISE_LW;
    const gy = ny * NOISE_LH;
    const x0 = Math.min(NOISE_LW - 1, Math.max(0, Math.floor(gx)));
    const y0 = Math.min(NOISE_LH - 1, Math.max(0, Math.floor(gy)));
    const tx = gx - x0;
    const ty = gy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const stride = NOISE_LW + 1;
    const v00 = this.noise[y0 * stride + x0];
    const v10 = this.noise[y0 * stride + x0 + 1];
    const v01 = this.noise[(y0 + 1) * stride + x0];
    const v11 = this.noise[(y0 + 1) * stride + x0 + 1];
    const top = v00 + (v10 - v00) * sx;
    const bottom = v01 + (v11 - v01) * sx;
    return top + (bottom - top) * sy;
  }

  private recomputeThresholds(): void {
    const maxReach = Math.max(
      Math.hypot(this.originX, this.originY),
      Math.hypot(this.cssW - this.originX, this.originY),
      Math.hypot(this.originX, this.cssH - this.originY),
      Math.hypot(this.cssW - this.originX, this.cssH - this.originY),
    );
    const inv = maxReach > 0 ? 1 / maxReach : 0;
    let i = 0;
    for (let row = 0; row < this.rows; row += 1) {
      const cy = row * CELL_H + CELL_H / 2;
      for (let col = 0; col < this.cols; col += 1) {
        const cx = col * CELL_W + CELL_W / 2;
        const dist = Math.hypot(cx - this.originX, cy - this.originY) * inv;
        const n = (this.sampleNoise(cx / this.cssW, cy / this.cssH) - 0.5) * 2 * NOISE_AMP;
        this.threshold[i] = dist + n;
        i += 1;
      }
    }
  }

  coverageAt(x: number, y: number, p: number): number {
    if (this.cols === 0 || this.rows === 0) return 0;
    const wp = easeInOutSine(clamp01(p)) * WP_MAX;
    const col = Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL_W)));
    const row = Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL_H)));
    const local = (wp - this.threshold[row * this.cols + col]) / WINDOW;
    return clamp01(local);
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.cssW, this.cssH);
  }

  render(p: number, exit: number, timeMs: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    if (p <= 0 || exit >= 1) return;
    const wp = easeInOutSine(clamp01(p)) * WP_MAX;
    // The exit pass un-resolves the solid ground the wipe laid down. A dark
    // origin never lays one down — the page is already the case's ground, so
    // the fill branches below are skipped and the wipe is a bare glyph front
    // that leaves nothing behind. Running the exit anyway swept a SECOND
    // bright front back across the already-black page, after the case copy
    // had printed: the tiny-spec open read as two animations where every
    // paper open reads as one (2026-07-27). A dark origin sweeps once.
    const hasExit = !this.darkOrigin && exit > 0;
    const wpExit = hasExit ? easeInOutSine(clamp01(exit)) * WP_MAX : 0;
    const invWindow = 1 / WINDOW;

    ctx.fillStyle = RESOLVED_FILL;
    const base = this.threshold;
    const tick = timeMs;
    for (let row = 0; row < this.rows; row += 1) {
      const y = row * CELL_H;
      const rowOffset = row * this.cols;
      let runStart = -1;
      for (let col = 0; col <= this.cols; col += 1) {
        let local = -1;
        if (col < this.cols) {
          const threshold = base[rowOffset + col];
          local = (wp - threshold) * invWindow;
          if (hasExit) local = Math.min(local, 1 - (wpExit - threshold) * invWindow);
        }
        if (local >= 1) {
          if (runStart < 0) runStart = col;
          continue;
        }
        if (runStart >= 0) {
          if (!this.darkOrigin) {
            ctx.globalAlpha = 1;
            ctx.fillRect(runStart * CELL_W, y, (col - runStart) * CELL_W, CELL_H);
          }
          runStart = -1;
        }
        if (local <= 0) continue;
        const x = col * CELL_W;
        const fillA = smoothstep(0.35, 1, local);
        if (!this.darkOrigin && fillA > 0.02) {
          ctx.globalAlpha = fillA;
          ctx.fillRect(x, y, CELL_W, CELL_H);
        }
        const glyphA = smoothstep(0, 0.45, local) * (1 - smoothstep(0.62, 1, local));
        const level = (glyphA * (LEVELS - 1)) | 0;
        if (level > 0) {
          const index = rowOffset + col;
          const step = (tick / this.flickerMs[index]) | 0;
          const g = (this.glyphPhase[index] + step) % GLYPHS.length;
          ctx.globalAlpha = 1;
          ctx.drawImage(
            this.atlas,
            g * this.spriteW,
            level * this.spriteH,
            this.spriteW,
            this.spriteH,
            x,
            y,
            CELL_W,
            CELL_H,
          );
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  get metrics(): { cols: number; rows: number; count: number } {
    return { cols: this.cols, rows: this.rows, count: this.count };
  }

  alphaAt(x: number, y: number): number {
    const canvas = this.ctx.canvas;
    if (canvas.width === 0 || canvas.height === 0) return 0;
    const px = Math.min(canvas.width - 1, Math.max(0, Math.round(x * this.dpr)));
    const py = Math.min(canvas.height - 1, Math.max(0, Math.round(y * this.dpr)));
    return this.ctx.getImageData(px, py, 1, 1).data[3];
  }

  dispose(): void {
    this.clear();
    this.atlas.width = 0;
    this.atlas.height = 0;
  }
}

export { CELL_H, GLYPHS, LEVELS, clamp01, smoothstep };
