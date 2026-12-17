type ProjectStep = {
  readonly label: string;
  // Shown beside the step label in SPECDIVIDE.
  readonly seat?: string;
  readonly title: string;
  readonly detail: string;
};

type ProjectDecision = {
  readonly title: string;
  readonly detail: string;
};

type VideoMedia = {
  readonly kind: "video";
  readonly poster: string;
  readonly sources: readonly {
    readonly src: string;
    readonly type: string;
  }[];
  readonly alt: string;
  // The plate's second view (Finding): one finding opened in the recorded run.
  readonly still: {
    readonly src: string;
    readonly alt: string;
  };
};

type MapMedia = {
  readonly kind: "map";
  readonly alt: string;
};

// A scene figure is identified by the project slug.
type FigureMedia = {
  readonly kind: "figure";
  readonly alt: string;
};

type RegistryField = {
  readonly label: string;
  readonly body: string;
};

export type RegistryEntry = {
  readonly tag: string;
  readonly head: string;
  readonly title: string;
  readonly locus: string;
  readonly status?: "current" | "open" | "fixed" | "historical";
  readonly asOf?: string;
  readonly sourceMarker?: string;
  readonly revision?: string;
  // Heads of the entries this one loads, set only where the entry's own copy
  // names them.
  readonly loads?: readonly string[];
  readonly fields: readonly [RegistryField, ...RegistryField[]];
};

// Each exhibit has one source of passages. The same choice drives the
// chapter's scroll range, its controls and the typography measurements.
type RegistryProject = {
  readonly registry: { readonly entries: readonly [RegistryEntry, ...RegistryEntry[]] };
  readonly system?: never;
} & (
  | { readonly slug: "diffgazer"; readonly media: VideoMedia }
  | { readonly slug: "agent-skills"; readonly media: MapMedia }
  | { readonly slug: "nuke-skills"; readonly media: FigureMedia }
);

type SystemProject = {
  readonly slug: "specdivide" | "brokebot" | "scrubline";
  readonly media: FigureMedia;
  readonly registry?: never;
  readonly system: readonly [ProjectStep, ...ProjectStep[]];
};

export type ProjectSlug = PortfolioProject["slug"];

export type PortfolioProject = (RegistryProject | SystemProject) & {
  readonly name: string;
  readonly year: string;
  readonly status: string;
  readonly description: string;
  readonly href: string;
  // The host of the project's running site, linked in the case's hero before
  // its source.
  readonly live?: string;
  readonly intro: string;
  // One + line each, in the case's hero and on the work screen.
  readonly facts: readonly string[];
  readonly exhibit: { readonly label: string };
  readonly decisions: readonly ProjectDecision[];
  readonly limits: string;
};
