import { PROJECTS } from "../../shared/projects";
import type { CaseMotion } from "../../shared/case-motion";
import { clamp } from "../scalar-math";

function projectIndex(value: number): number {
  if (Number.isInteger(value) && value >= 0 && value < PROJECTS.length) return value;
  throw new RangeError(`Unsupported project index: ${value}`);
}

export function normalizeCaseMotion(motion: CaseMotion): CaseMotion {
  if (motion.kind === "index") return motion;
  return {
    kind: "case",
    projectIndex: projectIndex(motion.projectIndex),
    progress: clamp(motion.progress),
    bodyScroll: clamp(motion.bodyScroll),
    handoff: motion.handoff === null
      ? null
      : {
          toProjectIndex: projectIndex(motion.handoff.toProjectIndex),
          progress: clamp(motion.handoff.progress),
        },
  };
}
