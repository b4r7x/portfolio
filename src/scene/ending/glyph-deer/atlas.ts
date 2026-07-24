import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from "three";
import { constructWithRollback } from "../../construction";

export const ATLAS_GRID = 8;
const ATLAS_CELL = 96;
const ATLAS_CHARS = "+-=/|\\:;#<>[]{}~^*·×01";
export const ATLAS_FONT_LOAD = '700 72px "Fragment Mono"';

type GlyphAtlas = {
  readonly texture: CanvasTexture;
  redraw(): void;
};

function drawAtlas(context: CanvasRenderingContext2D): void {
  const size = ATLAS_CELL * ATLAS_GRID;
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#fff";
  context.font = `700 ${Math.round(ATLAS_CELL * 0.74)}px "Fragment Mono", monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (let i = 0; i < ATLAS_GRID * ATLAS_GRID; i += 1) {
    const glyph = ATLAS_CHARS[i % ATLAS_CHARS.length] ?? "+";
    const x = ((i % ATLAS_GRID) + 0.5) * ATLAS_CELL;
    const y = (Math.floor(i / ATLAS_GRID) + 0.52) * ATLAS_CELL;
    context.fillText(glyph, x, y);
  }
}

export function createGlyphAtlas(): GlyphAtlas {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_CELL * ATLAS_GRID;
  canvas.height = ATLAS_CELL * ATLAS_GRID;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Could not create the glyph-block atlas.");
  drawAtlas(context);
  return constructWithRollback((scope) => {
    const texture = scope.acquire(() => new CanvasTexture(canvas), (owned) => owned.dispose());
    texture.colorSpace = NoColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return {
      texture,
      redraw() {
        drawAtlas(context);
        texture.needsUpdate = true;
      },
    };
  });
}
