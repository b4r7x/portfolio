import { CONSTELLATION_CENTROIDS } from "./data";

type Vec = { readonly x: number; readonly y: number };

// DOCK interpolant (fig.01, 2026-07-16): REGISTER keeps the centroids ~2.4
// units apart, so fitting its bounding box into the 22rem frame leaves six
// faint clumps in vacuum. dockCondense pulls the layout toward the hub to
// ~45% spread: near a cluster the displacement is that cluster's own (locally
// constant, so rings/discs/spokes/label runs translate rigidly and the dock
// refit renders them ~2x larger), far from every cluster it decays to a
// uniform 45% compression (containment ring, dust). The organism applies it
// only when baking the focused constellation state — FIELD (journey) and the
// other machines never see it.
const DOCK_SPREAD = 0.45;
const DOCK_SIGMA_SQ = 1.2 * 1.2;
const DOCK_SELF_WEIGHT = 0.12;

export function dockCondense(x: number, y: number): Vec {
  let weight = DOCK_SELF_WEIGHT;
  let anchorX = x * DOCK_SELF_WEIGHT;
  let anchorY = y * DOCK_SELF_WEIGHT;
  for (const c of Object.values(CONSTELLATION_CENTROIDS)) {
    const w = Math.exp(-((x - c.x) ** 2 + (y - c.y) ** 2) / DOCK_SIGMA_SQ);
    weight += w;
    anchorX += c.x * w;
    anchorY += c.y * w;
  }
  const pull = 1 - DOCK_SPREAD;
  return {
    x: x - (anchorX / weight) * pull,
    y: y - (anchorY / weight) * pull,
  };
}
