import type { PortfolioProject } from "./model";

export const splitbriefProject = {
  // Renamed from tiny-spec 2026-08-06 (user): SPLITBRIEF, slug included —
  // old /?project=tiny-spec deep links are accepted breakage. The href keeps
  // the real repository name.
  slug: "splitbrief",
  name: "SPLITBRIEF",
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
} as const satisfies PortfolioProject;
