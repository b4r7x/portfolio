export const MATERIAL_PREVIEW_MODES = ["solid", "wire", "points", "glyphs"] as const;

export type MaterialPreviewMode = (typeof MATERIAL_PREVIEW_MODES)[number];

export function isMaterialPreviewMode(value: unknown): value is MaterialPreviewMode {
  return typeof value === "string"
    && MATERIAL_PREVIEW_MODES.some((mode) => mode === value);
}
