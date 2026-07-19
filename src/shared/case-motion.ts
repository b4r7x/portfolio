export type CaseMotion =
  | { readonly kind: "index" }
  | {
      readonly kind: "case";
      readonly projectIndex: number;
      readonly progress: number;
      readonly bodyScroll: number;
      readonly handoff: null | {
        readonly toProjectIndex: number;
        readonly progress: number;
      };
    };
