export type TrailMode =
  | { readonly kind: "direct" }
  | { readonly kind: "interactive" };

export type TrailConditions = {
  readonly viewportWidth: number;
  readonly canHover: boolean;
  readonly hasFinePointer: boolean;
  readonly reducedMotion: boolean;
  // Interaction is suppressed by any full-viewport takeover — an open case, an
  // open index overlay, or a hidden document — which all resolve to direct
  // rendering regardless of pointer capability. The producer folds those
  // sources into this single policy gate.
  readonly interactionBlocked: boolean;
};

export function resolveTrailMode({
  viewportWidth,
  canHover,
  hasFinePointer,
  reducedMotion,
  interactionBlocked,
}: TrailConditions): TrailMode {
  // Matches the layout's inclusive mobile threshold (52rem = 832px): the
  // `max-width: 52rem` rule selects the stacked mobile hero at or below 832px,
  // which must never see the chroma passes or the pointer-interaction
  // affordances — so 832px itself resolves to direct, and interactive begins
  // one pixel wider.
  return viewportWidth > 832
    && canHover
    && hasFinePointer
    && !reducedMotion
    && !interactionBlocked
    ? { kind: "interactive" }
    : { kind: "direct" };
}
