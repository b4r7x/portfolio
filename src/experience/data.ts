type ProjectFact = readonly [term: string, value: string];

function publicAsset(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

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

type TraceMedia = {
  readonly kind: "trace";
  readonly caption: string;
};

type ProjectMedia = VideoMedia | MarkMedia | TraceMedia;

export type ProjectVisualKind = "diffraction" | "relay" | "reactor";

type ProjectVisual = {
  readonly kind: ProjectVisualKind;
  readonly phrase: string;
  readonly casePhrase: string;
  readonly chromeMode: string;
};

type Project = {
  readonly slug: string;
  readonly name: string;
  readonly year: string;
  readonly status: string;
  readonly description: string;
  readonly visual: ProjectVisual;
  readonly href: string | null;
  readonly intro: string;
  readonly facts: readonly ProjectFact[];
  readonly media: ProjectMedia;
  readonly system: readonly ProjectStep[];
  readonly decisions: readonly ProjectDecision[];
  readonly limits: string;
};

export const PROJECTS = [
  {
    slug: "diffgazer",
    name: "Diffgazer",
    year: "2026",
    status: "early release",
    description: "Five focused reviewers for one Git diff.",
    visual: {
      kind: "diffraction",
      phrase: "REVIEW/5/EVIDENCE/",
      casePhrase: "DIFF/5/LENSES/FINDINGS/",
      chromeMode: "5 lenses",
    },
    href: "https://github.com/b4r7x/diffgazer",
    intro: "Local AI code review. One command runs five independent review lenses and streams the findings into an embedded interface.",
    facts: [
      ["Lenses", "Correctness, security, performance, simplicity, tests"],
      ["Shape", "CLI with an embedded React interface"],
      ["Built with", "TypeScript, Hono, React, Ink"],
    ],
    media: {
      kind: "video",
      poster: publicAsset("media/diffgazer-demo.jpg"),
      sources: [
        { src: publicAsset("media/diffgazer-demo.webm"), type: "video/webm" },
        { src: publicAsset("media/diffgazer-demo.mp4"), type: "video/mp4" },
      ],
      alt: "Diffgazer reviewing a Git diff and opening a finding in its local interface.",
      caption: "Current build / real review session / 18 seconds",
    },
    system: [
      {
        label: "01 / diff",
        title: "Read the selected change",
        detail: "Parse the chosen Git range and build a reviewable change set. The review starts with the diff, not an opaque repository upload.",
      },
      {
        label: "02 / context",
        title: "Attach nearby source",
        detail: "Add the configured review profile and the code around each change so a finding is not based on an isolated line.",
      },
      {
        label: "03 / lenses",
        title: "Run five separate reviews",
        detail: "Correctness, security, performance, simplicity and tests use independent prompts. They can run in parallel or one after another.",
      },
      {
        label: "04 / enrich",
        title: "Add evidence",
        detail: "Enrich issues with Git blame and surrounding source, then keep root cause, impact, a suggested fix and patch together.",
      },
      {
        label: "05 / report",
        title: "Inspect, do not skim",
        detail: "Stream findings into the local React interface. Open any issue for the full drilldown instead of reading one long terminal dump.",
      },
    ],
    decisions: [
      {
        title: "One lens, one job",
        detail: "Five narrow prompts keep unlike concerns separate and make the resulting review easier to inspect.",
      },
      {
        title: "Local interface",
        detail: "The server is localhost-only; secrets use the OS keyring, and the selected provider receives the diff required for the review.",
      },
      {
        title: "Findings carry context",
        detail: "A warning is only useful when the relevant code, likely impact and possible fix are close at hand.",
      },
    ],
    limits: "Early release. The core review pipeline works; the interface and review ergonomics are still being polished. Review quality also depends on the selected model and on the context present in the diff.",
  },
  {
    slug: "tiny-spec",
    name: "tiny-spec",
    year: "ongoing",
    status: "work in progress",
    description: "A planner, implementer and validation loop for coding tasks.",
    visual: {
      kind: "relay",
      phrase: "PLAN/BRIEF/BUILD/",
      casePhrase: "PLAN/BUILD/VALIDATE/RETRY/",
      chromeMode: "plan / build",
    },
    href: "https://github.com/b4r7x/tiny-spec",
    intro: "A cost-aware task compiler for coding agents. A planning model prepares narrow Task Briefs; an implementation model executes them and returns evidence.",
    facts: [
      ["Loop", "Plan, approve, implement, validate, review"],
      ["State", "Durable sessions with resumable artifacts"],
      ["Built with", "TypeScript, Node.js, terminal UI"],
    ],
    media: {
      kind: "trace",
      caption: "Execution trace / live system map / working build",
    },
    system: [
      {
        label: "01 / request",
        title: "Start with an ordinary task",
        detail: "The user describes the change. The planner researches the repository before deciding what the implementer needs to know.",
      },
      {
        label: "02 / brief",
        title: "Compile Task Briefs",
        detail: "The planner turns the request into durable, narrow Markdown briefs with scope, constraints and checks.",
      },
      {
        label: "03 / approve",
        title: "Keep the human in the loop",
        detail: "Planning can stop for approval before implementation. The resulting artifacts stay in the session and can be resumed later.",
      },
      {
        label: "04 / build",
        title: "Give routine work to the implementer",
        detail: "A cheaper or local model executes one precise brief at a time instead of rediscovering the whole task.",
      },
      {
        label: "05 / validate",
        title: "Run the repository gates",
        detail: "Typecheck, lint and tests produce evidence. A failed task retries up to three times, then escalates to the planner.",
      },
      {
        label: "06 / review",
        title: "Compare result to brief",
        detail: "The planner reviews the implementation and its evidence against the original brief before the session is considered complete.",
      },
    ],
    decisions: [
      {
        title: "The brief is the boundary",
        detail: "Planning and implementation communicate through explicit artifacts rather than a long, fragile chat transcript.",
      },
      {
        title: "Spend reasoning where it matters",
        detail: "Research, planning and escalation stay with the stronger model; routine implementation can use a cheaper or local one.",
      },
      {
        title: "State survives the process",
        detail: "Plans, task briefs, events and validation evidence live in a resumable session instead of disappearing with the terminal.",
      },
    ],
    limits: "Work in progress. Actual savings vary with model pricing, task size, validation coverage and escalation rate. The primary development path is TypeScript and JavaScript; Windows is not tested yet.",
  },
  {
    slug: "nuke-skills",
    name: "nuke-skills",
    year: "2026",
    status: "open source",
    description: "Agent workflows that require evidence before confidence.",
    visual: {
      kind: "reactor",
      phrase: "[#]/NUKE/SKILLS/",
      casePhrase: "EVIDENCE/BEFORE/CONFIDENCE/",
      chromeMode: "ascii mark",
    },
    href: "https://github.com/b4r7x/nuke-skills",
    intro: "Nine agent skills and one constitution for specs, audits, fixes, tests and verification. Findings need evidence and survive a skeptic pass.",
    facts: [
      ["System", "Nine skills plus an always-on constitution"],
      ["Rule", "No confidence without traceable evidence"],
      ["Install", "npx skills add b4r7x/nuke-skills"],
    ],
    media: {
      kind: "mark",
      src: publicAsset("nuke-skills-mark.svg"),
      alt: "Nuke-skills radiation trefoil built from ASCII characters.",
      caption: "Repository mark / generated from the same visual system",
    },
    system: [
      {
        label: "01 / route",
        title: "Pick the ceremony",
        detail: "A spec, audit, review, verify, fix, debug or test request enters a workflow with an explicit output contract.",
      },
      {
        label: "02 / inspect",
        title: "Collect candidates",
        detail: "Focused workers inspect separate concerns and return structured findings rather than free-form confidence.",
      },
      {
        label: "03 / challenge",
        title: "Try to disprove each finding",
        detail: "A skeptic checks every candidate independently. Rejected findings are recorded so later passes do not rediscover them.",
      },
      {
        label: "04 / verify",
        title: "Put verification above generation",
        detail: "Validators are never cheaper than the workers they check. Ordinary work gets at least a fresh context; risk raises the tier.",
      },
      {
        label: "05 / handoff",
        title: "Return evidence, not vibes",
        detail: "The result maps claims to files, commands and output. Fixable findings can become a self-contained fix specification.",
      },
    ],
    decisions: [
      {
        title: "Countable triggers",
        detail: "The constitution routes by observable task size and risk flags, so the model does not need to notice that a task is hard.",
      },
      {
        title: "Skeptic before ledger",
        detail: "Candidate findings only become confirmed findings after a separate attempt to refute them.",
      },
      {
        title: "The workflow checks itself",
        detail: "The everyday nuke-code loop applies the same think, build and ship discipline to changes made during the session.",
      },
    ],
    limits: "A workflow can force better evidence; it cannot make missing tests, weak tools or an unsuitable model disappear. The protocols improve the review process, not the underlying code by themselves.",
  },
] as const satisfies readonly Project[];

export type ProjectSlug = (typeof PROJECTS)[number]["slug"];
export type PortfolioProject = (typeof PROJECTS)[number];
