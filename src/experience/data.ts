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

// The tiny-spec media is a live system map, not a screenshot. `map` carries the
// real plan -> brief -> build -> validate -> retry topology so the instrument is
// driven by data, not hardcoded in the renderer. Station labels come from the
// project's own `system` steps; only the lane split, gates and rails live here.
type TraceMedia = {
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

type ProjectMedia = VideoMedia | MarkMedia | TraceMedia;

// A selectable registry rendered beneath the media: Diffgazer's five findings on
// this repo, or the nuke-skills kit. One interaction (roving tablist + detail
// panel) drives both shapes; the renderer only reads `kind` for its labels.
type RegistryField = {
  readonly label: string;
  readonly body: string;
};

type RegistryEntry = {
  readonly tag: string;
  readonly head: string;
  readonly title: string;
  readonly locus: string;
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
  readonly registry?: CaseRegistry;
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
    // Real findings from pointing Diffgazer's five lenses at this repository.
    // Every locus is verified at file:line in this codebase; keep them honest.
    registry: {
      kind: "findings",
      eyebrow: "Findings / five lenses, one repo",
      heading: "So I ran it on this.",
      caption: "The five lenses, pointed at this site",
      entries: [
        {
          tag: "DET",
          head: "Detective",
          title: "Case close restores a hardcoded page title.",
          locus: "src/experience/case-controller.ts:442",
          fields: [
            {
              label: "Evidence",
              body: "close() writes document.title = \"b4r7x — Bartek Wojtczak\", a literal copy of the <title> in index.html:35. Edit the real title and the restored one drifts out of sync with nothing to catch it.",
            },
            {
              label: "Suggested fix",
              body: "Snapshot document.title when the case opens and restore that snapshot on close instead of a second copy of the string.",
            },
          ],
        },
        {
          tag: "SEC",
          head: "Guardian",
          title: "The only innerHTML write in the build.",
          locus: "src/experience/case-controller.ts:572",
          fields: [
            {
              label: "Evidence",
              body: "The source link assembles its arrow glyph with innerHTML. The string is a static literal, so there is nothing to inject — but it is the one unescaped DOM sink in a file that uses createElement and textContent everywhere else.",
            },
            {
              label: "Suggested fix",
              body: "Build the arrow span with createElement and textContent so the file, and the app, hold zero innerHTML sinks.",
            },
          ],
        },
        {
          tag: "PERF",
          head: "Optimizer",
          title: "Two throwaway arrays per animation frame.",
          locus: "src/experience/main.ts:548",
          fields: [
            {
              label: "Evidence",
              body: "The render loop rebuilt the paper constant and a .map() result on every frame — against this codebase's own \"no per-frame allocations in render paths\" rule, stated two files over.",
            },
            {
              label: "Suggested fix",
              body: "Hoist paper to a module constant and compute the three channels inline, so the hot path allocates nothing. Fixed in place: paper is now module constants and the channels compute inline, and the per-frame state objects handed to the organism, deer and ambient field are pooled and mutated instead of reallocated.",
            },
          ],
        },
        {
          tag: "SIM",
          head: "Simplifier",
          title: "Four private copies of requiredElement.",
          locus: "case-controller · material-instrument · project-index · site-chrome",
          fields: [
            {
              label: "Evidence",
              body: "Four modules each define their own requiredElement guard, and they do not agree: three take a CSS selector, project-index takes an element id. Same name, two contracts.",
            },
            {
              label: "Suggested fix",
              body: "Extract one shared DOM helper — requiredById plus requiredBySelector — and delete the four private versions.",
            },
          ],
        },
        {
          tag: "TEST",
          head: "Tester",
          title: "The dialog's focus contracts were unasserted.",
          locus: "tests/e2e/case-studies.spec.ts",
          fields: [
            {
              label: "Evidence",
              body: "The case view is a modal dialog that must trap Tab and return focus to its trigger on close. Both are stated contracts; the e2e suite covered neither before this pass.",
            },
            {
              label: "Suggested fix",
              body: "Add Playwright checks that Tab wraps inside the open dialog and that closing returns focus to the opening trigger. Done in this pass.",
            },
          ],
        },
      ],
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
      map: {
        plannerSteps: [0, 1, 2, 5],
        implementerSteps: [3, 4],
        gates: ["typecheck", "lint", "tests"],
        brief: "tasks.md",
        evidence: "evidence.json",
        retry: "retry ≤ 3",
        escalate: "escalate → planner",
        plannerLabel: "planner / thinks",
        implementerLabel: "implementer / builds",
      },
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
    // The real kit: nine skills plus one constitution, each with its own
    // one-line contract in registry voice. The mark stays the hero of the slot.
    registry: {
      kind: "skills",
      eyebrow: "Registry / nine skills, one constitution",
      heading: "The kit.",
      caption: "Repository skills / one-line contracts",
      note: "npx skills add b4r7x/nuke-skills",
      entries: [
        {
          tag: "01",
          head: "nuke-audit",
          title: "Deep multi-agent audit; emits a findings ledger and a phased fix spec, then stops.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Inspects a codebase or scope across parallel auditors and returns a findings ledger plus a self-contained fix spec. Never edits source." }],
        },
        {
          tag: "02",
          head: "nuke-code",
          title: "The discipline under every ceremony: think, build, ship.",
          locus: "loop",
          fields: [{ label: "Contract", body: "THINK sets done-criteria and at least two shapes; BUILD follows the house idiom; SHIP runs the gates and a fresh validator. Nothing leaves the session unreviewed." }],
        },
        {
          tag: "03",
          head: "nuke-debug",
          title: "One bug, with evidence: reproduce, localize, fix, verify.",
          locus: "writes",
          fields: [{ label: "Contract", body: "No phase begins until the previous one produced evidence, so a fix cannot ship before a failing reproduction exists." }],
        },
        {
          tag: "04",
          head: "nuke-fix",
          title: "Executes a fix spec phase by phase to its recorded quality bar.",
          locus: "writes",
          fields: [{ label: "Contract", body: "The writing counterpart to audit and review. Validators always sit one tier above the implementers they check." }],
        },
        {
          tag: "05",
          head: "nuke-review",
          title: "Reviews a diff or branch: four charter auditors plus a skeptic.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "One wave of charter auditors and a session-tier skeptic produce a verdict-first report. Never edits source." }],
        },
        {
          tag: "06",
          head: "nuke-spec",
          title: "Turns a rough idea into a self-contained, testable build spec.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Numbered requirements with mechanically checkable acceptance criteria, then it stops — it never implements." }],
        },
        {
          tag: "07",
          head: "nuke-test",
          title: "Writes behaviour tests proven by mutating the source until they fail.",
          locus: "writes",
          fields: [{ label: "Contract", body: "Judged by the bugs the tests catch, not by the coverage number they print." }],
        },
        {
          tag: "08",
          head: "nuke-think",
          title: "Turns every reasoning dial to maximum for hard, irreversible calls.",
          locus: "reasoning",
          fields: [{ label: "Contract", body: "Enforces a reasoning protocol and is loadable as a judgment role — skeptic, spec-architect, reconciler — inside the other skills." }],
        },
        {
          tag: "09",
          head: "nuke-verify",
          title: "Confirms a cheaper model's work against intent, then repairs it.",
          locus: "writes",
          fields: [{ label: "Contract", body: "Not just a review: it checks an implementation matches its intent and quality bar, and fixes it until clean." }],
        },
        {
          tag: "00",
          head: "constitution",
          title: "Everyday discipline: countable triggers route the work.",
          locus: "always on",
          fields: [{ label: "Contract", body: "Routing is by observable size and risk, never a judgment call, and nothing is \"done\" without shown evidence and a validator's verdict." }],
        },
      ],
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
export type { CaseRegistry, RegistryEntry, RegistryField, TraceMedia };
