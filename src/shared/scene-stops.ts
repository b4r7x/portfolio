import { total } from "./projects";

// Positions are in logical scroll units. Each belongs to a visible control
// and to the corresponding camera or material transition in the renderer.
export const formStops = [2.91, 3.8, 4.59, 5.38] as const;
export const formEnd = 6.45;
export const workAt = 6.9;
export const workEnd = workAt + (total - 1);
export const deerAt = workEnd + 1.18;
export const wolfAt = workEnd + 2.49;

// A scroll stop can land a fraction of a CSS pixel short of either endpoint.
export function patched(page: number) {
  if (page >= wolfAt - 0.0019) return 1;
  if (page <= deerAt + 0.0019) return 0;
  return (page - deerAt) / (wolfAt - deerAt);
}
