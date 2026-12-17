import type { PortfolioProject } from "./model";

export const diffgazerProject = {
  slug: "diffgazer",
  name: "Diffgazer",
  year: "2026",
  status: "released, maintained",
  description: "Five focused reviewers for one Git diff.",
  href: "https://github.com/b4r7x/diffgazer",
  intro:
    "Local AI code review for developers who work alone and rarely get one: one command, five independent lenses, findings streamed into an embedded interface.",
  facts: [
    "Correctness, security, performance, simplicity, tests",
    "npm install -g diffgazer",
    "TypeScript, Hono, React, Ink",
  ],
  media: {
    kind: "video",
    poster: "/media/diffgazer-demo.jpg",
    sources: [
      { src: "/media/diffgazer-demo.webm", type: "video/webm" },
      { src: "/media/diffgazer-demo.mp4", type: "video/mp4" },
    ],
    alt: "Diffgazer reviewing a Git diff and opening a finding.",
    still: {
      src: "/media/diffgazer-finding.jpg",
      alt: "Diffgazer's analysis: the findings listed by severity, one of them opened beside the list with its location, symptom and why it matters.",
    },
  },
  exhibit: { label: "Findings" },
  registry: {
    entries: [
      {
        tag: "DET",
        head: "Detective",
        title: "Case close restores a hardcoded page title.",
        locus: "src/cases/controller.ts:478",
        status: "historical",
        asOf: "2026-08-06",
        revision: "7239437c4d0adb2c395dd0e12e638909c2ece2cf",
        sourceMarker: 'document.title = "b4r7 — Bartek Wojtczak"',
        fields: [
          {
            label: "Evidence",
            body: 'close() hardcodes "b4r7 — Bartek Wojtczak", a copy of index.html\'s <title>. Edit one and they drift apart.',
          },
          {
            label: "Suggested fix",
            body: "Save document.title on open; restore it on close.",
          },
        ],
      },
      {
        tag: "SEC",
        head: "Guardian",
        title: "The only innerHTML write in the build.",
        locus: "src/cases/controller/shell.ts:48",
        status: "historical",
        asOf: "2026-07-19",
        revision: "7239437c4d0adb2c395dd0e12e638909c2ece2cf",
        sourceMarker: 'source.innerHTML = "<span>View source</span> <span aria-hidden=\\"true\\">&#8599;</span>"',
        fields: [
          {
            label: "Evidence",
            body: "The source link's arrow uses innerHTML. The string is static, but it is the file's one unescaped sink.",
          },
          {
            label: "Suggested fix",
            body: "createElement and textContent; no innerHTML left.",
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
            body: "The render loop rebuilt the paper constant and a .map() array every frame, despite the ban on per-frame allocations.",
          },
          {
            label: "Suggested fix",
            body: "Hoist paper to constants, compute the three channels inline. Done; organism and deer pool frame state too.",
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
            body: "Four modules define the guard: three take a CSS selector, project-index an id. Same name, two contracts.",
          },
          {
            label: "Suggested fix",
            body: "One DOM helper pair: requiredById and requiredBySelector.",
          },
        ],
      },
      {
        tag: "TEST",
        head: "Tester",
        title: "The dialog's focus contracts were unasserted.",
        locus: "testing/e2e/case-studies.spec.ts",
        status: "historical",
        asOf: "2026-07-13",
        fields: [
          {
            label: "Evidence",
            body: "The case modal must trap Tab and return focus on close. No e2e test checked either.",
          },
          {
            label: "Suggested fix",
            body: "Playwright now checks both.",
          },
        ],
      },
    ],
  },
  decisions: [
    {
      title: "One lens, one job",
      detail: "Five narrow prompts. Every finding traces to one lens.",
    },
    {
      title: "Local interface",
      detail: "Localhost-only server, secrets in the OS keyring. The chosen provider gets the diff.",
    },
    {
      title: "Findings carry context",
      detail: "A warning without code, impact and fix gets skimmed.",
    },
  ],
  limits:
    "Maintained, not in active development: issues and PRs answered, bugs and security issues fixed, no new features. Quality tracks the model and the diff's context. --tui, the terminal UI, is a beta and stays one.",
} as const satisfies PortfolioProject;
