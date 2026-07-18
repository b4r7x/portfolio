// Cell-quantized glyph drain: the paper->black theme wipe rendered in the
// project's own glyph material, replacing the opaque case curtain. It emanates
// radially from the clicked row with a smooth 2D value-noise edge so the front
// reads as a cloud, not a line. Every visual is a pure function of two wipe
// scalars (derived from the transition progress) plus a free-running clock for
// per-cell flicker — so the whole thing is scrub-safe and the close is the
// exact reverse film of the open. The second scalar is the exit: once the wipe
// has resolved, cells un-resolve origin-outward through the same stages in
// reverse (solid -> glyph band -> transparent), so the drain leaves in its own
// grammar instead of a whole-canvas fade. A 2D canvas (no WebGL) so it
// survives context loss and is the fallback floor.
//
// Ported from `.nuke/prototypes/2026-07-15-case-continuity/drain.ts` (verbatim
// algorithm; production adds resize/dispose lifecycle). Spec transcribed from
// the editorial reference site's shipped transition:
//   cell 12x17 CSS px · per-cell resolve window = 12% of global progress ·
//   6x4 value-noise lattice (smoothstepped) · per-cell flicker 70-190ms ·
//   pre-rendered 12-level alpha glyph atlas (zero per-frame fillText) · DPR cap 2.

const CELL_W = 12;
const CELL_H = 17;
const LEVELS = 12;
const GLYPHS = "01<>/=+*#:.-";
const NOISE_LW = 6;
const NOISE_LH = 4;
const NOISE_AMP = 0.14;
const WINDOW = 0.12;
// wp is pushed past 1 so the farthest corner cell (dist 1 + noise + window)
// still fully resolves to solid black before p reaches 1.
const WP_MAX = 1.35;

// The paper ink (rgb 35,35,35) drawn into the glyph atlas; the resolved fill is
// near-black so the drain lands on the same tone as the settled case background.
// A dark origin (the live page already black at open) flips the atlas to
// paper-toned glyphs and skips the fill entirely — the wipe becomes a pure
// light-glyph front, since there is no theme change left to drain.
const INK = "35, 35, 35";
const RESOLVED_FILL = "#030303";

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
  private glyphPhase = new Uint16Array(0); // base glyph offset per cell
  private flickerMs = new Float32Array(0); // 70..190 per cell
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

  // Origin-aware palette, sampled by the controller from the live page theme at
  // open. Rebuilds the atlas in paper ink for a dark origin; render() then
  // skips the fill wipe (the page beneath is already the settled case tone).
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
    // origin defaults to viewport centre until the trigger sets it.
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
    const ink = this.darkOrigin ? PAPER : INK;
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
    // bilinear over the 6x4 lattice with smoothstepped fractional coords.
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

  // Drain coverage at a viewport point (0 = paper, 1 = fully drained/black), so
  // the title ink can follow whichever theme is under it right now. Mirrors the
  // per-cell resolve used in render(), so it is exact.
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

  // `p` resolves cells origin-outward; `exit` un-resolves them along the same
  // thresholds (solid -> glyph band -> transparent), so the drain leaves in the
  // cell grammar rather than a canvas fade. Both are pure functions of the
  // transition progress: the reverse-played close re-resolves from the far
  // corners back toward the origin, the exact reverse film.
  render(p: number, exit: number, timeMs: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    if (p <= 0 || exit >= 1) return;
    const wp = easeInOutSine(clamp01(p)) * WP_MAX;
    const hasExit = exit > 0;
    const wpExit = hasExit ? easeInOutSine(clamp01(exit)) * WP_MAX : 0;
    const invWindow = 1 / WINDOW;

    // One pass over the cell grid (~6360 cells): `local` is computed once per
    // cell. Contiguous resolved cells in a row are coalesced into a single
    // fillRect (a mostly-drained frame costs a few fills per row, not one per
    // cell); the thin transition band gets a partial fill + a flickering glyph.
    // Resolved / band / untouched cells never overlap, so a single interleaved
    // pass draws the same pixels as the two-pass version at half the arithmetic.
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
        // Flush any pending resolved run before drawing a band cell / row end.
        // A dark origin draws no fill at all: resolved cells stay transparent
        // over the already-black page and only the glyph front travels.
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
        // glyph: strongest mid-band, fades as the cell goes solid.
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

  // Diagnostics only: the painted alpha (0..255) at a CSS-px point, so the e2e
  // gates can prove the exit grammar uncovers cells and the dark-origin front paints.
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

// ---------------------------------------------------------------------------
// Paper-band edges (case decisions, elevation #10, 2026-07-16): the drain's
// cell grammar frozen into a static strip — paper resolves out of the black
// page through partially-filled cells and glyph sprites, so the band's edges
// read as the same object language as the open/close wipe. Deterministic
// (seeded), so every open, scrub position and screenshot sees the same frame;
// the controller repaints only on resize.

const PAPER_EDGE_ROWS = 5;
export const PAPER_EDGE_HEIGHT = PAPER_EDGE_ROWS * CELL_H;

// The page's paper tone (main.ts PAGE_PAPER_*), the counterpart of INK above.
const PAPER = "241, 240, 235";
const EDGE_SEED = 0x51ab7;
const EDGE_LATTICE = 9;

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// `resolve` is the direction in which the cells settle into solid paper:
// "down" for the band's top edge (black above, paper below), "up" for the
// bottom edge. The junction row is forced solid so the strip meets the band's
// opaque surface without a seam.
export function paintPaperEdge(
  canvas: HTMLCanvasElement,
  cssW: number,
  dpr: number,
  resolve: "down" | "up",
): void {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (ctx === null) return;
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(PAPER_EDGE_HEIGHT * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, PAPER_EDGE_HEIGHT);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${Math.round(CELL_H * 0.9)}px "Fragment Mono", ui-monospace, monospace`;
  ctx.fillStyle = `rgb(${PAPER})`;

  const rand = mulberry32(EDGE_SEED + (resolve === "down" ? 0 : 1));
  const lattice = Array.from({ length: EDGE_LATTICE + 1 }, () => rand());
  // The drain's smoothstepped value noise reduced to one lattice row: a slow
  // column-scale swell so the front reads as a cloud, not a ruled line.
  const front = (nx: number): number => {
    const gx = Math.min(EDGE_LATTICE - 1e-6, Math.max(0, nx * EDGE_LATTICE));
    const x0 = Math.floor(gx);
    const tx = gx - x0;
    const sx = tx * tx * (3 - 2 * tx);
    return lattice[x0] + (lattice[x0 + 1] - lattice[x0]) * sx;
  };

  const cols = Math.ceil(cssW / CELL_W);
  for (let row = 0; row < PAPER_EDGE_ROWS; row += 1) {
    const y = row * CELL_H;
    const toward = resolve === "down"
      ? (row + 0.5) / PAPER_EDGE_ROWS
      : 1 - (row + 0.5) / PAPER_EDGE_ROWS;
    const junction = resolve === "down" ? row === PAPER_EDGE_ROWS - 1 : row === 0;
    for (let col = 0; col < cols; col += 1) {
      const jitter = (rand() - 0.5) * 0.24;
      const glyphPick = (rand() * GLYPHS.length) | 0;
      // Each column dissolves over ~1.5 cells around its own front position,
      // so the strip reads as a ragged paper edge with a column-scale swell —
      // not a uniform noise band. The range keeps even the deepest columns
      // from painting solid cells into the strip's far row, so the cloud
      // never cuts off at the canvas boundary.
      const frontAt = 0.3 + front((col + 0.5) / cols) * 0.6;
      const local = junction ? 1 : clamp01((toward - frontAt + jitter) / 0.38 + 0.5);
      if (local <= 0) continue;
      const x = col * CELL_W;
      const fillA = smoothstep(0.35, 1, local);
      if (fillA > 0.02) {
        ctx.globalAlpha = fillA;
        ctx.fillRect(x, y, CELL_W, CELL_H);
      }
      // Glyph strongest mid-band, gone once the cell is solid paper — the
      // render() band treatment with the flicker clock removed.
      const glyphA = smoothstep(0, 0.45, local) * (1 - smoothstep(0.62, 1, local));
      const level = (glyphA * (LEVELS - 1)) | 0;
      if (level > 0) {
        ctx.globalAlpha = (level + 1) / LEVELS;
        ctx.fillText(GLYPHS[glyphPick], x + CELL_W / 2, y + CELL_H / 2);
      }
    }
  }
  ctx.globalAlpha = 1;
}
