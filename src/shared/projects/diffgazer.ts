import { publicAsset } from "./assets";
import type { PortfolioProject } from "./model";

export const diffgazerProject = {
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
        locus: "src/cases/controller.ts:350",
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
        locus: "src/cases/controller/shell.ts:90",
        status: "open",
        asOf: "2026-07-19",
        sourceMarker: "source.innerHTML = \"<span>View source</span><span aria-hidden=\\\"true\\\">&#8599;</span>\"",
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
        locus: "testing/e2e/case-studies.spec.ts",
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
} as const satisfies PortfolioProject;
