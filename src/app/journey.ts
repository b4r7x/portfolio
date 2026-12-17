import { total } from "../shared/projects";
import { deerAt, formEnd, formStops, workAt } from "../shared/scene-stops";

// The camera track has five gallery stops. Additional projects extend the
// time spent at the last stop without stretching the transition to Contact.
const extension = total - 5;
export const end = 13.7 + extension;

export const destinations = {
  top: 0,
  about: 1.55,
  form: formStops[0],
  work: workAt,
  contact: deerAt,
} as const;

export type Section = keyof typeof destinations;

export function place(position: number): Section {
  if (position < 0.796) return "top";
  if (position < 2.22) return "about";
  if (position < formEnd) return "form";
  if (position < 11.63 + extension) return "work";
  return "contact";
}

export function cameraAt(position: number): number {
  return position - Math.min(extension, Math.max(0, position - 10.9));
}
