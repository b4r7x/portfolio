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
  return viewportWidth >= 700
    && canHover
    && hasFinePointer
    && !reducedMotion
    && !caseOpen
    ? { kind: "interactive" }
    : { kind: "direct" };
}
