// The case hero's air: loose ASCII sorts drifting up behind the case content,
// the 2D cousin of hero-ambient-field's quiet spacing-material set. Every sort
// is mulberry32-seeded and every frame is a pure function of the clock, so the
// field is deterministic and scrub-safe. A 2D canvas (no WebGL) so it keeps
// running through context loss — with the machine down this layer is the
// case's fallback atmosphere. CSS owns visibility (--case-ambient, the drain
// window on .case-view); the controller runs the loop for the whole case
// open and stops it on close.

import { createSeededRandom } from "../../shared/deterministic-random";

const GLYPHS = "+-/:.·=<>*~|";
const ATLAS_CELL = 24;
// 1rem: dust must never read as "in front of" the fig.01 instrument.
const EXCLUSION_PAD = 16;

type Sort = {
  readonly x: number; // base position, fraction of the viewport
  readonly y: number;
  readonly drift: number; // upward px/s
  readonly swayAmp: number; // px
  readonly swayFreq: number; // Hz
  readonly swayPhase: number;
  readonly size: number; // CSS px
  readonly alpha: number; // 0.05..0.12 — faint, strictly background-level under the docked instrument
  readonly glyph: number;
  readonly period: number; // glyph swap seconds
};

// stopped: cleared, no loop. animating: RAF loop. static: one settled frame,
// no loop (reduced motion). The three are the field's explicit outcomes.
type AmbientMode = "stopped" | "animating" | "static";

export class CaseAmbient {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly atlas = document.createElement("canvas");
  private readonly atlasCtx: CanvasRenderingContext2D;
  private cssW = 0;
  private cssH = 0;
  private cell = 0; // atlas cell in device px
  private sorts: readonly Sort[] = [];
  private exclusion: { x: number; y: number; w: number; h: number } | null = null;
  private scrollTop = 0;
  private raf = 0;
  private mode: AmbientMode = "stopped";

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: true });
    if (ctx === null) throw new Error("ambient: no 2d context");
    this.ctx = ctx;
    const atlasCtx = this.atlas.getContext("2d", { alpha: true });
    if (atlasCtx === null) throw new Error("ambient: no atlas context");
    this.atlasCtx = atlasCtx;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.cssW = cssW;
    this.cssH = cssH;
    const canvas = this.ctx.canvas;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.buildAtlas(dpr);
    this.buildSorts();
    // A settled static frame has no loop to repaint what the canvas reset just
    // cleared; the animating loop repaints itself.
    if (this.mode === "static") this.render(0);
  }

  private buildAtlas(dpr: number): void {
    this.cell = Math.max(1, Math.round(ATLAS_CELL * dpr));
    this.atlas.width = this.cell * GLYPHS.length;
    this.atlas.height = this.cell;
    const ctx = this.atlasCtx;
    ctx.clearRect(0, 0, this.atlas.width, this.atlas.height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    ctx.font = `${Math.round(ATLAS_CELL * dpr * 0.9)}px "Fragment Mono", ui-monospace, monospace`;
    for (let g = 0; g < GLYPHS.length; g += 1) {
      ctx.fillText(GLYPHS[g], g * this.cell + this.cell / 2, this.cell / 2);
    }
  }

  private buildSorts(): void {
    const rand = createSeededRandom(0x9e3779b9);
    const count = Math.min(110, Math.max(36, Math.round((this.cssW * this.cssH) / 18_000)));
    this.sorts = Array.from({ length: count }, () => {
      const seed = rand();
      const roll = rand();
      return {
        x: rand(),
        y: rand(),
        drift: 8 + rand() * 8,
        swayAmp: 2 + rand() * 3,
        swayFreq: 0.05 + rand() * 0.11,
        swayPhase: rand() * Math.PI * 2,
        size: roll < 0.08 ? 22 : roll < 0.4 ? 15 : 11,
        alpha: 0.05 + seed * seed * 0.07,
        glyph: (rand() * GLYPHS.length) | 0,
        period: 2.4 + rand() * 3.6,
      };
    });
  }

  // Fig.01 exclusion rect in content coordinates (viewport y + scrollTop at
  // measure time), offset per frame by the last reported scrollTop so no
  // per-frame layout read is needed.
  setExclusion(x: number, y: number, w: number, h: number): void {
    this.exclusion = { x, y, w, h };
  }

  setScrollTop(y: number): void {
    this.scrollTop = y;
  }

  // Run the animated loop, promoting a settled static frame if one is showing.
  start(): void {
    if (this.mode === "animating") return;
    this.mode = "animating";
    const tick = (now: number): void => {
      if (this.mode !== "animating") return;
      this.render(now / 1000);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  // Reduced motion: cancel any loop and paint a single deterministic frame.
  settle(): void {
    if (this.mode === "static") return;
    this.cancelLoop();
    this.mode = "static";
    this.render(0);
  }

  stop(): void {
    this.cancelLoop();
    this.mode = "stopped";
    this.ctx.clearRect(0, 0, this.cssW, this.cssH);
  }

  private cancelLoop(): void {
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  dispose(): void {
    this.stop();
    this.atlas.width = 0;
    this.atlas.height = 0;
  }

  private render(t: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    const ex = this.exclusion;
    const exLeft = ex === null ? 0 : ex.x - EXCLUSION_PAD;
    const exRight = ex === null ? 0 : ex.x + ex.w + EXCLUSION_PAD;
    const exTop = ex === null ? 0 : ex.y - this.scrollTop - EXCLUSION_PAD;
    const exBottom = ex === null ? 0 : ex.y - this.scrollTop + ex.h + EXCLUSION_PAD;
    for (const sort of this.sorts) {
      const x = sort.x * this.cssW
        + Math.sin(t * sort.swayFreq * Math.PI * 2 + sort.swayPhase) * sort.swayAmp;
      const y = ((((sort.y - (t * sort.drift) / this.cssH) % 1) + 1) % 1) * this.cssH;
      const half = sort.size / 2;
      if (
        ex !== null
        && x + half > exLeft && x - half < exRight
        && y + half > exTop && y - half < exBottom
      ) {
        continue;
      }
      const glyph = (sort.glyph + Math.floor(t / sort.period)) % GLYPHS.length;
      ctx.globalAlpha = sort.alpha;
      ctx.drawImage(
        this.atlas,
        glyph * this.cell,
        0,
        this.cell,
        this.cell,
        x - half,
        y - half,
        sort.size,
        sort.size,
      );
    }
    ctx.globalAlpha = 1;
  }
}
