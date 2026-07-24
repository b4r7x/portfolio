export const CONSTELLATION_NAME_STEP = 0.09;

type ConstellationLabel = { readonly x: number; readonly y: number };

type ConstellationLabelGeo = {
  readonly name: string;
  readonly kind: "hub" | "precursor" | "sat" | "node";
  readonly field: { readonly x: number; readonly y: number };
};

type ConstellationNodeKind = ConstellationLabelGeo["kind"];

const LABEL_GAP: Record<ConstellationNodeKind, number> = {
  hub: 0.34, precursor: 0.3, sat: 0.25, node: 0.25,
};
const MARKER_CLEAR: Record<ConstellationNodeKind, number> = {
  hub: 0.26, precursor: 0.2, sat: 0.16, node: 0.16,
};
const LABEL_CLEAR_Y = 0.17;
const LABEL_PAD_X = 0.06;

export function createConstellationLabels(geo: readonly ConstellationLabelGeo[]): {
  readonly fieldLabels: readonly ConstellationLabel[];
  readonly insideLabelCapsule: (x: number, y: number) => boolean;
} {
  const fieldLabelsWork = geo.map((node, index) => {
    const width = node.name.length * CONSTELLATION_NAME_STEP;
    return {
      x: node.field.x >= 0
        ? node.field.x - LABEL_GAP[node.kind] - width
        : node.field.x + LABEL_GAP[node.kind],
      y: node.field.y + (node.kind === "hub" ? 0 : index % 2 === 0 ? 0.06 : -0.06),
      w: width,
    };
  });

  const labelsOverlapX = (a: { x: number; w: number }, b: { x: number; w: number }): boolean =>
    a.x < b.x + b.w + LABEL_PAD_X && b.x < a.x + a.w + LABEL_PAD_X;

  for (let pass = 0; pass < 8; pass += 1) {
    let moved = false;
    for (const [i, label] of fieldLabelsWork.entries()) {
      for (const [j, other] of geo.entries()) {
        if (i === j) continue;
        const clear = MARKER_CLEAR[other.kind];
        if (other.field.x < label.x - clear || other.field.x > label.x + label.w + clear) continue;
        const dy = label.y - other.field.y;
        if (Math.abs(dy) >= clear) continue;
        label.y += (clear - Math.abs(dy) + 0.005) * (dy >= 0 ? 1 : -1);
        moved = true;
      }
    }
    if (!moved) break;
  }

  const sweepOrder = fieldLabelsWork.map((_, index) => index)
    .sort((a, b) => fieldLabelsWork[a].y - fieldLabelsWork[b].y || a - b);
  for (const [k, index] of sweepOrder.entries()) {
    const label = fieldLabelsWork[index];
    for (const earlier of sweepOrder.slice(0, k)) {
      const placed = fieldLabelsWork[earlier];
      if (!labelsOverlapX(label, placed)) continue;
      label.y = Math.max(label.y, placed.y + LABEL_CLEAR_Y);
    }
  }

  const fieldLabels = fieldLabelsWork.map(({ x, y }) => ({ x, y }));
  const capsulePadX = 0.1;
  const capsuleR = 0.13;
  const labelCapsules = fieldLabelsWork.map((label) => ({
    x0: label.x - capsulePadX,
    x1: label.x + label.w + capsulePadX,
    y: label.y,
  }));

  return {
    fieldLabels,
    insideLabelCapsule(x: number, y: number): boolean {
      for (const capsule of labelCapsules) {
        if (x >= capsule.x0 && x <= capsule.x1 && Math.abs(y - capsule.y) < capsuleR) return true;
      }
      return false;
    },
  };
}
