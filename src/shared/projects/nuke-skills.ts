import { publicAsset } from "./assets";
import type { PortfolioProject } from "./model";

export const nukeSkillsProject = {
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
  } as const satisfies PortfolioProject;
