import { createSeededRandom } from "../../../shared/deterministic-random";
import type { PaperEdgeDirection } from "../contract";
import { CELL_H, GLYPHS, LEVELS, clamp01, smoothstep } from "./glyph-material";

const PAPER_EDGE_ROWS = 5;
export const PAPER_EDGE_HEIGHT = PAPER_EDGE_ROWS * CELL_H;

const PAPER = "241, 240, 235";
const EDGE_SEED = 0x51ab7;
const EDGE_LATTICE = 9;
const CELL_W = 12;

export function paintPaperEdge(
  canvas: HTMLCanvasElement,
  cssW: number,
  dpr: number,
  resolve: PaperEdgeDirection,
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

  const rand = createSeededRandom(EDGE_SEED + (resolve === "down" ? 0 : 1));
  const lattice = Array.from({ length: EDGE_LATTICE + 1 }, () => rand());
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
      const frontAt = 0.3 + front((col + 0.5) / cols) * 0.6;
      const local = junction ? 1 : clamp01((toward - frontAt + jitter) / 0.38 + 0.5);
      if (local <= 0) continue;
      const x = col * CELL_W;
      const fillA = smoothstep(0.35, 1, local);
      if (fillA > 0.02) {
        ctx.globalAlpha = fillA;
        ctx.fillRect(x, y, CELL_W, CELL_H);
      }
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
