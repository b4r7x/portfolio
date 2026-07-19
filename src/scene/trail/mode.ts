export type TrailMode =
  | { readonly kind: "direct" }
  | { readonly kind: "interactive" };

export type TrailConditions = {
  readonly viewportWidth: number;
  readonly canHover: boolean;
  readonly hasFinePointer: boolean;
  readonly reducedMotion: boolean;
  readonly caseOpen: boolean;
};

export function resolveTrailMode({
  viewportWidth,
  canHover,
  hasFinePointer,
  reducedMotion,
  caseOpen,
}: TrailConditions): TrailMode {
  // Matches the layout's mobile threshold (832 = 52rem, moved 2026-07-14):
  // below it the page renders the stacked mobile hero, which must never see
  // the chroma passes or the pointer-interaction affordances.
  return viewportWidth >= 832
    && canHover
    && hasFinePointer
    && !reducedMotion
    && !caseOpen
    ? { kind: "interactive" }
    : { kind: "direct" };
}
