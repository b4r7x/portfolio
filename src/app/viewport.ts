import { projects } from "../shared/projects";
import type { Section } from "./journey";

let narrow: MediaQueryList | undefined;
let low: MediaQueryList | undefined;

export const landscape = {
  get matches(): boolean {
    low ??= window.matchMedia("(height < 500px) and (orientation: landscape)");
    return low.matches;
  },
};

export function upright(): boolean {
  narrow ??= window.matchMedia("(width < 760px), (width < calc(576px + 52.5svh))");
  return narrow.matches && !landscape.matches;
}

// Centre and extent in CSS pixels. This is also the hit area for gestures.
export interface Space {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function frameBox(scene: Section, detail: boolean, id = 0): Space {
  const { innerWidth: width, innerHeight: height } = window;
  const work = scene === "work";
  const dial = work && projects[id].slug === "nuke-skills";
  if (upright()) {
    return {
      x: width * (dial ? 0.629 : 0.504),
      y: height * (detail ? 0.204 : scene === "top" || work ? 0.277 : 0.25),
      w: width * (dial ? 0.67 : 0.86),
      h: height * (detail ? 0.275 : 0.397),
    };
  }
  return {
    x: width * (dial ? 0.363 : 0.275),
    y: height * (dial ? 0.555 : 0.493),
    w: width * (work ? 0.349 : 0.445),
    h: height * (work ? 0.59 : 0.767),
  };
}
