type ProjectFact = readonly [term: string, value: string];

type ProjectStep = {
  readonly label: string;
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
  readonly caption: string;
};

type MarkMedia = {
  readonly kind: "mark";
  readonly src: string;
  readonly alt: string;
  readonly caption: string;
};

type ChartMedia = {
  readonly kind: "chart";
  readonly src: string;
  readonly alt: string;
  readonly caption: string;
};

export type TraceMedia = {
  readonly kind: "trace";
  readonly caption: string;
  readonly map: {
    readonly plannerSteps: readonly number[];
    readonly implementerSteps: readonly number[];
    readonly gates: readonly string[];
    readonly brief: string;
    readonly evidence: string;
    readonly retry: string;
    readonly escalate: string;
    readonly plannerLabel: string;
    readonly implementerLabel: string;
  };
};

type ProjectMedia = VideoMedia | MarkMedia | TraceMedia | ChartMedia;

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
  readonly fields: readonly RegistryField[];
};

type CaseRegistry = {
  readonly kind: "findings" | "skills";
  readonly eyebrow: string;
  readonly heading: string;
  readonly caption: string;
  readonly entries: readonly RegistryEntry[];
  readonly note?: string;
};

export type ProjectVisualKind = "diffraction" | "relay" | "reactor" | "constellation" | "sedno";

type ProjectVisual = {
  readonly kind: ProjectVisualKind;
  readonly phrase: string;
  readonly casePhrase: string;
  readonly chromeMode: string;
};

export type PortfolioProject = {
  readonly slug: string;
  readonly name: string;
  readonly year: string;
  readonly status: string;
  readonly description: string;
  readonly visual: ProjectVisual;
  readonly href: string | null;
  readonly intro: string;
  readonly why?: string;
  readonly facts: readonly ProjectFact[];
  readonly media: ProjectMedia;
  readonly registry?: CaseRegistry;
  readonly systemHeading?: string;
  readonly decisionsHeading?: string;
  readonly system: readonly ProjectStep[];
  readonly decisions: readonly ProjectDecision[];
  readonly limits: string;
};
