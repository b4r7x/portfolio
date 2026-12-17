import type { Scene } from "./geometry/coordinates";

export type Vec = [number, number, number, number];
export type Cut = { a: Scene; b: Scene; u: number };

// Coordinates, including the exhibit rectangle and pointer, are in CSS pixels.
// Only the drawing buffer and the viewport uniform need the pixel ratio.
export interface SceneFrame {
  t: number; // seconds on the page clock
  width: number;
  height: number;
  dpr: number;
  dark: boolean;
  loading: boolean;
  scene: "top" | "about" | "form" | "work" | "contact" | "index";
  page: number;
  detail: boolean;
  part: number; // reader chapter, -1 outside the reader
  piece: number;
  id: number; // project index
  travel: number; // continuous position in the reader
  crossing?: { a: number; b: number; u: number }; // project or Index positions
  leg?: { from: number; u: number };
  motion: number;
  spin: number;
  activeTilt: number;
  pointer: { x: number; y: number; active: boolean };
  press?: readonly [number, number];
  pressure: number;
  exhibit: Pick<DOMRectReadOnly, "x" | "y" | "width" | "height"> | null;
  currentSites: Float32Array;
  music: {
    stems: Vec;
    beat: Vec;
    transients: Vec;
    score: Vec;
    phrase: Vec;
    bassField: Vec;
  };
  disc: { angle: number; needle: number; bass: number; hat: number };
}

// Projection coordinates are centers. The wheel uses full extents, the moon a radius.
export interface SceneProjection {
  rim: { x: number; y: number; w: number; h: number } | null;
  moon: [x: number, y: number, radius: number] | null;
  film: boolean;
}
