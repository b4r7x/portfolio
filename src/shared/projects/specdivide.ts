import type { PortfolioProject } from "./model";

const repo = "https://github.com/b4r7x/specdivide";
const version = "0.3.0";
export const firstRelease = { label: "v" + version, url: repo + "/releases/tag/specdivide@" + version };

export const specdivideProject = {
  slug: "specdivide",
  name: "SPECDIVIDE",
  year: "2026",
  status: "released",
  href: repo,
  description: "An open-source CLI that lets one coding tool plan a change and another build it.",
  intro:
    "I kept asking for a small fix and getting a refactor. With SPECDIVIDE I can check the plan first, let another tool build it and read the diff before I apply it.",
  facts: ["First public release / 15 Dec 2026", "npm install -g specdivide", "Node.js 22+ / macOS, Linux, WSL"],
  media: {
    kind: "figure",
    alt: "The SPECDIVIDE mark in 3D ASCII. A slash separates the two brackets. Each stage lights up the part it uses.",
  },
  exhibit: { label: "Loop" },
  system: [
    {
      label: "01 / plan",
      seat: "Planner",
      title: "One planning session",
      detail:
        "The planner reads the repository and breaks the change into tasks. Each task gets a brief with acceptance criteria and checks.",
    },
    {
      label: "02 / approve",
      seat: "Plan card",
      title: "Approve the plan",
      detail:
        "By default, the build waits here. Read the plan, ask for a revision or edit it directly before you approve it.",
    },
    {
      label: "03 / build",
      seat: "Implementer",
      title: "One brief at a time",
      detail:
        "The implementer starts each task with a fresh conversation. The files stay in the same workspace across builds, retries and reviews.",
    },
    {
      label: "04 / consult",
      seat: "Planner",
      title: "When a check fails",
      detail:
        "The failed brief goes back to the planner. It can guide a retry, split the work, rerun a check or ask you a question.",
    },
    {
      label: "05 / review",
      seat: "Reviewer",
      title: "Review the finished change",
      detail:
        "The planner reviews the result by default. You can give that job to a third tool. It gets the plan, the diff and the check results.",
    },
    {
      label: "06 / apply",
      seat: "Checkout",
      title: "Apply the change",
      detail:
        "In an isolated run, you decide when the change reaches your checkout. Read the diff and choose Apply. You still control the commit.",
    },
  ],
  decisions: [
    {
      title: "The brief is the boundary",
      detail:
        "A task can outlive a conversation. Its instructions, acceptance criteria and checks live in files that the next tool can read.",
    },
    {
      title: "Who reviews the diff?",
      detail:
        "The planner already knows what you asked for. It reviews by default, and you can choose a separate reviewer in Setup.",
    },
    {
      title: "Resume a run",
      detail:
        "SPECDIVIDE saves the plan, briefs and check results on disk. A stopped run can pick up from its last checkpoint.",
    },
  ],
  limits:
    "The first public release is " +
    firstRelease.label +
    ". Commands and configuration can still change. Passing the checks only tells you what those checks cover. Read the diff before applying it.",
} as const satisfies PortfolioProject;
