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

// A static chart generated from the same data module that drives the live
// machine (agent-skills: scene/constellation/data.ts), so the image can never drift
// from the real repo index. Rendered in its own height-fit instrument frame
// with the hunk label "chart" (cases/media.ts render).
type ChartMedia = {
  readonly kind: "chart";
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

type ProjectMedia = VideoMedia | MarkMedia | TraceMedia | ChartMedia;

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

export type ProjectVisualKind = "diffraction" | "relay" | "reactor" | "constellation";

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
  // One mono line in diff-add grammar under the hero intro. Every line is
  // mined from that project's own repo (source cited at each entry) — never
  // invented. Optional: a project without one keeps the hero slot collapsed.
  readonly why?: string;
  readonly facts: readonly ProjectFact[];
  readonly media: ProjectMedia;
  readonly registry?: CaseRegistry;
  // Per-project titles for the @@ system @@ / @@ decisions @@ sections.
  // Optional: the controller falls back to the shared "How it moves." /
  // "Why it is shaped this way." strings when absent.
  readonly systemHeading?: string;
  readonly decisionsHeading?: string;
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
    // README "Why": "Solo devs rarely get their code reviewed. Privacy, fear
    // of judgment, or just nobody around."
    why: "+ why: solo devs rarely get their code reviewed — privacy, fear of judgment, or nobody around",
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
          locus: "src/cases/controller.ts:712",
          status: "current",
          asOf: "2026-07-19",
          sourceMarker: "document.title = \"b4r7x — Bartek Wojtczak\"",
          fields: [
            {
              label: "Evidence",
              body: "close() writes document.title = \"b4r7x — Bartek Wojtczak\", a literal copy of the <title> in index.html. Edit the real title and the restored one drifts out of sync with nothing to catch it.",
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
          locus: "src/cases/content/controller.ts:158",
          status: "open",
          asOf: "2026-07-19",
          sourceMarker: "source.innerHTML = \"<span>View source</span>",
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
          locus: "Fixed finding; post-migration owner: scene/experience.ts",
          status: "fixed",
          asOf: "2026-07-18",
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
          status: "historical",
          asOf: "2026-07-18",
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
          status: "historical",
          asOf: "2026-07-13",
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
    systemHeading: "One diff, five passes.",
    decisionsHeading: "Why five lenses.",
    system: [
      {
        label: "01 / diff",
        title: "Read the selected change",
        detail: "Parse the chosen Git range and build a reviewable change set. The review starts with the diff, not a repository upload.",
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
        detail: "Five narrow prompts keep unlike concerns separate; each finding traces back to a single lens.",
      },
      {
        title: "Local interface",
        detail: "The server is localhost-only; secrets use the OS keyring, and the selected provider receives the diff required for the review.",
      },
      {
        title: "Findings carry context",
        detail: "A warning without the code, impact and fix next to it gets skimmed; each finding carries all three.",
      },
    ],
    limits: "Early release. The review pipeline works; the interface is still rough in places. Review quality depends on the chosen model and on how much context the diff carries.",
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
    // README "The idea": "Most AI coding tokens go to reasoning and handoff
    // churn, not to the mechanical parts of implementation."
    why: "+ why: most AI coding tokens go to reasoning and handoff churn, not to the mechanical parts of implementation",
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
    systemHeading: "One brief at a time.",
    decisionsHeading: "Why the brief is the boundary.",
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
        detail: "The planner reviews the implementation and its evidence against the original brief before the session closes.",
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
    slug: "agent-skills",
    name: "agent-skills",
    year: "2026",
    status: "open source",
    description: "Thirty-one skills for coding agents — the toolbox the nuke pipeline moved out of.",
    visual: {
      kind: "constellation",
      phrase: "31/SKILLS/6/CATEGORIES/",
      casePhrase: "TOOLBOX/BEFORE/DOCTRINE/",
      chromeMode: "constellation",
    },
    href: "https://github.com/b4r7x/agent-skills",
    intro: "Thirty-one focused skills for coding agents: React hook guides behind one router, slop and quality audits, release gates, framework guards, and the audit machinery the nuke pipeline outgrew. One repo, one install.",
    // audit-toolkit/SKILL.md overview: "It does NOT load every skill — that
    // would blow the context window. It names the skills by purpose so you
    // ... pick the one that fits."
    why: "+ why: loading every skill at once would blow the context window — a router picks the one that fits",
    facts: [
      ["Library", "31 skills, 6 categories, one repo"],
      ["Install", "npx skills add b4r7x/agent-skills"],
      ["Lineage", "The nuke pipeline started here, then moved out"],
    ],
    media: {
      // Static cluster map generated from scene/constellation/data.ts (the module
      // fig. 01 runs on), so the chart and the machine share one source of
      // truth. A real session GIF can swap in later through this entry alone.
      kind: "chart",
      src: publicAsset("agent-skills-cluster-map.svg"),
      alt: "Cluster map of the thirty-one agent-skills in six labeled clusters — react around the react-senior-guide hub, slop, release, guards, write and audit.",
      caption: "Cluster map / 31 skills, 6 categories / drawn from the repo index",
    },
    // The real 31, grouped by category: the router hub first in react, the
    // three audit-pipeline skills last as the lineage. Titles condense each skill's
    // own SKILL.md description (re-read from the repo 2026-07-16); keep them honest.
    registry: {
      kind: "skills",
      eyebrow: "Registry / 31 skills, 6 categories",
      heading: "The library.",
      caption: "One repo / npx skills add b4r7x/agent-skills",
      note: "npx skills add b4r7x/agent-skills",
      entries: [
        {
          tag: "REACT",
          head: "react-senior-guide",
          title: "The comprehensive React reference: cross-cutting principles, an AI code review checklist, and routes into seven specialist skills for hooks, patterns and anti-patterns.",
          locus: "router",
          fields: [{ label: "Contract", body: "The single entry point for React work: it picks which of the seven hook and pattern guides applies and carries the review checklist the specialists share." }],
        },
        {
          tag: "REACT",
          head: "react-usecallback",
          title: "When useCallback is actually justified, what the React Compiler changes about it, and the most common mistake in the wild — useCallback without memo.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "A guide for writing or reviewing useCallback usage; it flags the common case where the memoized callback buys nothing." }],
        },
        {
          tag: "REACT",
          head: "react-usememo",
          title: "The four cases where useMemo is valid, when to skip it entirely, and a practical heuristic for deciding — instead of memoizing by reflex.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Keeps useMemo where a profiler would ask for it and out of everywhere else." }],
        },
        {
          tag: "REACT",
          head: "react-usecontext",
          title: "Whether React Context is the right tool at all, keeping the value it carries from re-rendering the tree, the alternatives, and compound components.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Covers preventing context-driven re-renders and the compound components pattern." }],
        },
        {
          tag: "REACT",
          head: "react-useref",
          title: "Deciding between useRef and useState: DOM access, mutable values that survive renders without causing them, and external library integration.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "The four valid ref cases and the useEffectEvent replacement." }],
        },
        {
          tag: "REACT",
          head: "react-useeffect",
          title: "Six valid use cases against seven anti-patterns, the dependency-array pitfalls, and the decision tree for whether the effect is needed at all.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "For writing, reviewing or debugging useEffect — most effects it sees should not exist." }],
        },
        {
          tag: "REACT",
          head: "react-design-patterns",
          title: "Choosing a component architecture: thirteen patterns — custom hooks, control props, compound, headless, render props — with a decision guide and a 2025 popularity ranking.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Choosing an architecture pattern, ranked by what teams actually reach for." }],
        },
        {
          tag: "REACT",
          head: "react-anti-patterns",
          title: "Eighteen anti-patterns — stale closures, state mutation, useEffect abuse, boolean explosion among them — each graded by how hard it is to detect in review.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "A review lens tuned for AI-generated React code, where these patterns cluster." }],
        },
        {
          tag: "REACT",
          head: "react-guard",
          title: "The React validation gate: loads the specialist skills, then checks patterns, hook usage and component architecture against every one of them.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "The React-wide gate that routes findings to the specialist guides." }],
        },
        {
          tag: "REACT",
          head: "react-hook-authoring",
          title: "Designing custom hooks other developers will consume: memoization decisions, consumer DX, controlled and uncontrolled patterns, function stability.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Start simple; add complexity only when the profiler demands it." }],
        },
        {
          tag: "REACT",
          head: "react-hook-authoring-fix",
          title: "Audits existing hooks for overengineering, memoization mistakes, consumer DX problems and known antipatterns — then fixes what it finds.",
          locus: "writes",
          fields: [{ label: "Contract", body: "The writing counterpart to react-hook-authoring: same principles, applied in place." }],
        },
        {
          tag: "SLOP",
          head: "anti-slop",
          title: "Audits source files for AI-generated slop: unnecessary comments, over-engineering, defensive over-coding, dead code, type workarounds and AI voice markers.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Outputs a structured report with line references and severity; never edits." }],
        },
        {
          tag: "SLOP",
          head: "anti-slop-fix",
          title: "The anti-slop audit with hands: runs the same slop analysis first, then automatically applies a fix for every issue it detected.",
          locus: "writes",
          fields: [{ label: "Contract", body: "Audit first, then per-issue fixes — the small ancestor of the audit→fix pipeline." }],
        },
        {
          tag: "SLOP",
          head: "code-quality",
          title: "Universal quality principles for any project and any language: DRY with a three-occurrence rule, KISS, YAGNI, and single responsibility.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "The baseline the other quality skills assume." }],
        },
        {
          tag: "SLOP",
          head: "test-behavior-not-implementation",
          title: "Testing doctrine built on Kent C. Dodds' Testing Trophy: behavior-based tests, mocking discipline, accessible queries and the fewer-better-tests principle.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Tests are judged by the behavior they pin down, not the lines they touch." }],
        },
        {
          tag: "RELEASE",
          head: "release-audit",
          title: "The pre-release gate: a go/no-go readiness scorecard before tagging a version, publishing a package, deploying an app, or making a repo public.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "For when you want a single verdict instead of picking individual audits yourself." }],
        },
        {
          tag: "RELEASE",
          head: "handoff-readiness",
          title: "Whether a publishable artifact — npm package, SDK, component kit, CLI, template — is actually ready for real external users to install and import.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Exports, types, peer dependencies, installability — can a stranger actually use this." }],
        },
        {
          tag: "RELEASE",
          head: "docs-deploy-readiness",
          title: "Pre-deploy audit for docs and content sites: coverage gaps, stub and orphan pages, docs-vs-code accuracy, SEO and meta, 404s, and a clean-environment build.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Any docs stack; the artifact being documented is handoff-readiness' job." }],
        },
        {
          tag: "RELEASE",
          head: "security-surface-audit",
          title: "What the project exposes to attackers: servers and APIs, process-spawning CLIs, DNS rebinding and CORS posture, secrets at rest, supply chain.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Attack-surface review before release or handoff, from loopback dev servers to deploy pipelines." }],
        },
        {
          tag: "RELEASE",
          head: "jargon-leak",
          title: "Finds internal codenames, project jargon and dev-only labels leaking into anything a stranger will read — before open-sourcing, extraction or handoff.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "APIs, UI strings, CLI flags, docs prose — the naming sweep before first public release." }],
        },
        {
          tag: "GUARDS",
          head: "nextjs-guard",
          title: "Validates App Router work — routing, layouts, middleware, RSC boundaries, data patterns — with blockers like needless 'use client' and logic in route files.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Loads the Next.js-specific skills and validates against them." }],
        },
        {
          tag: "GUARDS",
          head: "nextjs-supabase-guard",
          title: "The full-stack gate for Next.js + Supabase: composes code-quality, react-guard and nextjs-guard, then adds the Supabase-specific checks on top.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "One gate over the whole Next.js + Supabase stack." }],
        },
        {
          tag: "GUARDS",
          head: "expo-bulletproof-structure",
          title: "Bulletproof structure for Expo apps: a thin routing layer, feature-based modules, dependency direction rules and Expo Router conventions.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Applies whenever files are created or features scaffolded in an Expo app." }],
        },
        {
          tag: "GUARDS",
          head: "sota-structure",
          title: "Structure audits for TypeScript projects and monorepos — where a file belongs, when a folder or index.ts barrel is warranted, how a mass rename is planned.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Folders, naming, barrels, test placement; plans mass moves instead of improvising them." }],
        },
        {
          tag: "WRITE",
          head: "human-commit",
          title: "Reads the staged or unstaged diff and offers three natural commit message options that sound like a developer wrote them, not a model.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Analyzes what actually changed; never commits on its own." }],
        },
        {
          tag: "WRITE",
          head: "humanize-readme",
          title: "Strips a README of AI slop — buzzwords, generic openers, fake enthusiasm, formulaic structure — so the docs stop sounding like ChatGPT wrote them.",
          locus: "writes",
          fields: [{ label: "Contract", body: "Replaces generic openers with direct, honest, human-sounding writing." }],
        },
        {
          tag: "WRITE",
          head: "improve-prompt",
          title: "Transforms a rough, dirty prompt idea into a precise, structured AI coding prompt, grounded in the project it will actually run against.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Reads the stack, conventions and git history before it rewrites a word." }],
        },
        {
          tag: "WRITE",
          head: "deep-plan",
          title: "Plan mode's heavy lifter: turns a rough, unpolished idea into an implementation plan through deep project research and targeted clarifying questions.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Researches deeply, asks the clarifying questions, then emits a structured plan with todos." }],
        },
        {
          tag: "AUDIT",
          head: "audit-toolkit",
          title: "For when the codebase needs auditing, hardening or shipping and the right skill is not obvious — a decision tree over the whole toolkit.",
          locus: "router",
          fields: [{ label: "Contract", body: "One index over every audit, review and fix skill; it routes, it does not audit." }],
        },
        {
          tag: "AUDIT",
          head: "code-audit",
          title: "Whole-codebase quality audit run by parallel agents: DRY, SRP, naming, type safety, error handling, dead code, architecture, reusability.",
          locus: "read-only",
          fields: [{ label: "Contract", body: "Produces a findings report and a fix plan shaped for multi-agent execution." }],
        },
        {
          tag: "AUDIT",
          head: "convergence-loop",
          title: "For whole-repo sweeps that must converge rather than finish in one pass — audits, migrations and reviews run as resumable multi-agent rounds.",
          locus: "loop",
          fields: [{ label: "Contract", body: "Batches the auditors, survives crashes and usage limits, and keeps auditing until dry — the loop nuke-audit turned into a ceremony." }],
        },
      ],
    },
    systemHeading: "Route, then load.",
    decisionsHeading: "Why a toolbox, not a framework.",
    system: [
      {
        label: "01 / route",
        title: "Start at the router",
        detail: "react-senior-guide and audit-toolkit point at the right specialist skill instead of one monolithic guide, so an agent loads only what the task needs.",
      },
      {
        label: "02 / cluster",
        title: "Six categories, one repo",
        detail: "React guides, slop and quality audits, release gates, framework guards, writing tools and the audit pipeline — each a focused unit with its own contract.",
      },
      {
        label: "03 / tighten",
        title: "Small enough to check",
        detail: "Every skill is one prompt-plus-doc contract, narrow enough to test, revise and version on its own.",
      },
      {
        label: "04 / condense",
        title: "The audit loop hardens",
        detail: "code-audit emits findings plus a fix plan shaped for other agents; convergence-loop keeps multi-round runs resumable until a full pass comes back clean.",
      },
      {
        label: "05 / handoff",
        title: "The pipeline moves out",
        detail: "nuke-audit and nuke-fix outgrew the toolbox and now live in nuke-skills — project 04, the next stop on this page.",
      },
    ],
    decisions: [
      {
        title: "One router over the hooks",
        detail: "react-senior-guide points at the 7 hook/pattern skills instead of one monolith, so each stays a small, testable unit.",
      },
      {
        title: "Audit before fix",
        detail: "code-audit produces findings and a fix plan, never edits; execution happens elsewhere — the split nuke-skills turned into doctrine.",
      },
      {
        title: "A toolbox, then a doctrine",
        detail: "The skills are prompts and docs; the discipline they encode is what hardened into nuke-skills.",
      },
    ],
    limits: "A library, not a framework. Skills are prompts plus docs — they raise the floor of an agent's work; they do not replace judgement, and quality still tracks the underlying model.",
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
    intro: "Nine agent skills and one constitution for specs, audits, fixes, tests and verification. Every finding needs evidence and has to survive a skeptic pass.",
    // README: "The design bet: a cheap model following a strict protocol —
    // embedded checklists, a forced finding schema, skeptic passes, validators
    // one tier above implementers — beats an expensive model working from
    // intuition."
    why: "+ why: the bet — a cheap model following a strict protocol beats an expensive model working from intuition",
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
    systemHeading: "Evidence before confidence.",
    decisionsHeading: "Why nothing ships unreviewed.",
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
    limits: "A workflow can force better evidence; it cannot make missing tests, weak tools or an unsuitable model disappear. The protocols improve the review, not the code.",
  },
] as const satisfies readonly Project[];

export type ProjectSlug = (typeof PROJECTS)[number]["slug"];
export type PortfolioProject = (typeof PROJECTS)[number];
export type { CaseRegistry, RegistryEntry, TraceMedia };
