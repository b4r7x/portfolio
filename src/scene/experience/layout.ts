import type { PerspectiveCamera } from "three";
import { clamp } from "../scalar-math";

type GlyphDeerLayout = {
  deerScale: number;
  deerX: number;
  deerY: number;
  deerEndScale: number;
  deerEndY: number;
  edgeRadiusX: number;
  edgeRadiusY: number;
};

export function measureGlyphDeerLayout(
  camera: PerspectiveCamera,
  mobile: boolean,
  footer: HTMLElement | null,
): GlyphDeerLayout & { endingBand: string | null } {
  const height = Math.max(1, window.innerHeight);
  const width = Math.max(1, window.innerWidth);
  if (mobile) {
    const heroCopy = document.querySelector<HTMLElement>(".chapter-copy--hero");
    const copyBottom = heroCopy === null ? height * 0.6 : heroCopy.offsetHeight;
    const bandTop = clamp(copyBottom, 0, height * 0.85);
    const bandHeight = height - bandTop;
    const halfH = Math.tan((37 * Math.PI) / 360) * (10.6 * 1.05);
    const worldPerPx = (2 * halfH) / height;
    const deerScale = bandHeight * 0.92 * worldPerPx;
    const deerY = (1 - ((bandTop + bandHeight / 2) / height) * 2) * halfH;
    const header = document.querySelector<HTMLElement>(".ending-header");
    const colophon = document.querySelector<HTMLElement>(".site-footer__identity");
    const seam = 24;
    const stageTop = header === null
      ? height * 0.19
      : header.offsetTop + header.offsetHeight + seam;
    const stageBottom = colophon === null || footer === null
      ? height * 0.46
      : height - footer.offsetHeight + colophon.offsetTop - seam;
    const stagePx = Math.min(stageBottom - stageTop, width * 0.92);
    const stageCenter = (stageTop + stageBottom) / 2;
    const halfHCamera = Math.tan((camera.fov * Math.PI) / 360) * 10.6;
    const halfW = halfHCamera * camera.aspect;
    return {
      deerScale,
      deerX: 0,
      deerY,
      deerEndScale: stagePx * worldPerPx,
      deerEndY: (1 - (stageCenter / height) * 2) * halfH,
      edgeRadiusX: ((halfW + 0) / deerScale) * 1.25,
      edgeRadiusY: ((halfHCamera + Math.abs(deerY)) / deerScale) * 1.25,
      endingBand: `${Math.round(stageCenter - stagePx / 2)},${Math.round(stageCenter + stagePx / 2)}`,
    };
  }
  const deerScale = 5.45;
  const deerX = 1.15 * camera.aspect;
  const deerY = -0.12;
  const halfH = Math.tan((camera.fov * Math.PI) / 360) * 10.6;
  const halfW = halfH * camera.aspect;
  return {
    deerScale,
    deerX,
    deerY,
    deerEndScale: deerScale,
    deerEndY: deerY,
    edgeRadiusX: ((halfW + Math.abs(deerX)) / deerScale) * 1.25,
    edgeRadiusY: ((halfH + Math.abs(deerY)) / deerScale) * 1.25,
    endingBand: null,
  };
}
