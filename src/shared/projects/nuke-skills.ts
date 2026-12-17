import type { PortfolioProject } from "./model";

export const nukeSkillsProject = {
  slug: "nuke-skills",
  name: "nuke-skills",
  year: "2026",
  status: "open source",
  description: "Agent workflows that require evidence before confidence.",
  href: "https://github.com/b4r7x/nuke-skills",
  intro:
    "A spec → exec → verify pipeline, nine loops, six disciplines and an everyday layer nobody invokes. A cheap model on a strict protocol beats an expensive one on intuition.",
  facts: [
    "27 skills plus an always-on constitution",
    "No confidence without traceable evidence",
    "npx skills add b4r7x/nuke-skills",
  ],
  media: {
    kind: "figure",
    alt: "The nuke-skills reactor mark in 3D ASCII: a thick disc with a rim, three blades for the working layers PIPELINE, LOOP and DOCTRINE, a hub ring for DAILY, an inner ring for HELPER and the core for CORE. The picked layer lifts out of the mark.",
  },
  exhibit: { label: "Layers" },
  registry: {
    entries: [
      {
        tag: "PIPELINE",
        head: "nuke-spec",
        title: "A build spec: numbered requirements, recorded decisions, checkable criteria.",
        locus: "read-only",
        fields: [{ label: "Contract", body: "Then it stops. It never implements." }],
      },
      {
        tag: "PIPELINE",
        head: "nuke-audit",
        title: "Multi-round audit to convergence, four modes, micro to unlimited.",
        locus: "read-only",
        fields: [
          {
            label: "Contract",
            body: "Skeptics check the charter auditors: a findings ledger and a phased fix spec. Never edits.",
          },
        ],
      },
      {
        tag: "PIPELINE",
        head: "nuke-review",
        title: "A diff, branch or PR and its blast radius, verdict first: four auditors in one or two waves.",
        locus: "read-only",
        fields: [
          {
            label: "Contract",
            body: "Skeptics rule on at most 20 candidates each; piled-up findings become a mini fix-spec. Never edits.",
          },
        ],
      },
      {
        tag: "PIPELINE",
        head: "nuke-split",
        title: "Re-cuts specs at dependency seams to the worker's budget.",
        locus: "read-only",
        fields: [{ label: "Contract", body: "One concern per task; criteria and coverage survive." }],
      },
      {
        tag: "PIPELINE",
        head: "nuke-exec",
        title: "The one executor: phased implementer and validator waves; a bare task gets a contract first.",
        locus: "writes",
        fields: [
          {
            label: "Contract",
            body: "Re-measures at preflight, re-cuts oversized tasks; replaced nuke-fix and nuke-implement.",
          },
        ],
      },
      {
        tag: "PIPELINE",
        head: "nuke-verify",
        title: "Checks a cheaper model's work against intent, fixing until clean.",
        locus: "writes",
        fields: [{ label: "Contract", body: "Intent: a spec, a task, or REQ and Done-when lines." }],
      },
      {
        tag: "PIPELINE",
        head: "nuke-plan",
        title:
          "Human-led lane, never chained into nuke-exec: interview, human-readable plan folder, second-vendor critique, your own tickets on cheap models.",
        locus: "read-only",
        fields: [
          { label: "Contract", body: "0–1 agents; closes by hand at VERIFIED, or nuke-verify takes the run_dir." },
        ],
      },
      {
        tag: "LOOP",
        head: "nuke-debug",
        title: "One bug, with evidence: reproduce, localize, fix, verify.",
        locus: "writes",
        fields: [{ label: "Contract", body: "No fix before a failing reproduction exists." }],
      },
      {
        tag: "LOOP",
        head: "nuke-test",
        title: "Behaviour tests, proved by mutating the source.",
        locus: "writes",
        fields: [{ label: "Contract", body: "Judged by bugs caught, not coverage printed." }],
      },
      {
        tag: "LOOP",
        head: "nuke-perf",
        title: "Measured optimization: baseline, profile, one change at a time, re-measure.",
        locus: "writes",
        fields: [{ label: "Contract", body: "Same-harness numbers before and after." }],
      },
      {
        tag: "LOOP",
        head: "nuke-eval",
        title: "Maps a prompt's promises into an eval set, then perturbs it.",
        locus: "writes",
        fields: [{ label: "Contract", body: "No prompt change is done without numbers." }],
      },
      {
        tag: "LOOP",
        head: "nuke-prompt",
        title: "Rough prompt to production prompt: requirements, draft, breaker wave, fix loop.",
        locus: "writes",
        fields: [{ label: "Contract", body: "Breakers attack the draft before any user does." }],
      },
      {
        tag: "LOOP",
        head: "nuke-docs",
        title: "Executes every testable docs claim and fixes the drift.",
        locus: "writes",
        fields: [{ label: "Contract", body: "Docs end true; lying code is only reported." }],
      },
      {
        tag: "LOOP",
        head: "nuke-deps",
        title: "Dependency scan, then gated upgrades: vulnerable, outdated and unused first.",
        locus: "writes",
        fields: [{ label: "Contract", body: "One major at a time, migration notes first." }],
      },
      {
        tag: "LOOP",
        head: "nuke-release",
        title: "Release check: docs claims executed, versions diffed, clean build, installs walked.",
        locus: "read-only",
        fields: [{ label: "Contract", body: "One verdict: SHIP or DON'T SHIP." }],
      },
      {
        tag: "LOOP",
        head: "nuke-creative",
        title: "Distinctive UI: brief, stances, anti-default gate, screenshot critic.",
        locus: "writes",
        fields: [{ label: "Contract", body: "Three or more directions; a fresh critic judges." }],
      },
      {
        tag: "DOCTRINE",
        head: "nuke-think",
        title: "Every reasoning dial at maximum, for hard, irreversible calls.",
        locus: "reasoning",
        fields: [{ label: "Contract", body: "Also loads as skeptic, spec-architect or reconciler." }],
      },
      {
        tag: "DOCTRINE",
        head: "nuke-crisp",
        title: "Answer-sizing: verdict first, one load-bearing reason, confidence and falsifier, stop.",
        locus: "reasoning",
        fields: [{ label: "Contract", body: "nuke-think's inverse: a sentence, not a session." }],
      },
      {
        tag: "DOCTRINE",
        head: "nuke-lean",
        title: "Shortest sound path: today's simplest shape, plus a deslop sweep.",
        locus: "discipline",
        fields: [{ label: "Contract", body: "No future-proofing. Governs code, never process." }],
      },
      {
        tag: "DOCTRINE",
        head: "nuke-quiet",
        title: "Minimal hand-back: verdict, files, assumptions, failures, silence between.",
        locus: "discipline",
        fields: [{ label: "Contract", body: "Silent grade: verdict and files. Honesty stays." }],
      },
      {
        tag: "DOCTRINE",
        head: "nuke-voice",
        title:
          "Senior prose from a mid-tier model: verdict first, complete sentences, no telegraphese, no filler.",
        locus: "discipline",
        fields: [{ label: "Contract", body: "Text only where it carries a delta." }],
      },
      {
        tag: "DOCTRINE",
        head: "nuke-design",
        title: "Render-side craft: composition, materials, type, an eleven-tell walk.",
        locus: "discipline",
        fields: [{ label: "Contract", body: "Builds and judges what nuke-creative directs." }],
      },
      {
        tag: "DAILY",
        head: "nuke-code",
        title: "Think, build, ship: done-criteria and at least two shapes, house idiom, a fresh validator.",
        locus: "loop",
        fields: [{ label: "Contract", body: "SHIP runs the gates; nothing leaves the session unreviewed." }],
      },
      {
        tag: "DAILY",
        head: "nuke-sprint",
        title: "Deliberate lane: research, gated plan, solo build, fresh review.",
        locus: "loop",
        fields: [
          {
            label: "Contract",
            body: "Reuse sweep first, approval stop by default; the validator loads the review roster and closes with a fit verdict.",
          },
        ],
      },
      {
        tag: "DAILY",
        head: "nuke-blitz",
        title: "Fast lane: contract, snap plan, same-session build, fresh validator.",
        locus: "loop",
        fields: [
          {
            label: "Contract",
            body: "Pipeline-grade quality at conversation speed for single-deliverable work past everyday, below ceremony scale.",
          },
        ],
      },
      {
        tag: "HELPER",
        head: "nuke-recon",
        title: "Builds the repo map once; later ceremonies start warm.",
        locus: "read-only",
        fields: [{ label: "Contract", body: "Hands back five lines at most." }],
      },
      {
        tag: "HELPER",
        head: "nuke-pilot",
        title: "Interactive conductor for multi-stage campaigns: interview, itinerary, staged execution.",
        locus: "router",
        fields: [
          {
            label: "Contract",
            body: "One decision at a time; delegated waves or a hand-built plan → verify. Composes, never replaces.",
          },
        ],
      },
      {
        tag: "CORE",
        head: "constitution",
        title: "Countable triggers route everyday work by size and risk.",
        locus: "always on",
        fields: [{ label: "Contract", body: 'No "done" without evidence and a validator\'s verdict.' }],
      },
    ],
  },
  decisions: [
    {
      title: "Countable triggers",
      detail: "Size and risk route the work; the model never judges difficulty.",
    },
    {
      title: "Skeptic before ledger",
      detail: "A finding stands only after a separate attempt to refute it.",
    },
    {
      title: "The workflow checks itself",
      detail: "nuke-code runs the session's own changes through think, build, ship.",
    },
  ],
  limits:
    "Protocols force better evidence, not better code. They cannot replace missing tests, weak tools or the wrong model.",
} as const satisfies PortfolioProject;
