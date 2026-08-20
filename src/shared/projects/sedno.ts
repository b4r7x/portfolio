import { publicAsset } from "./assets";
import type { PortfolioProject } from "./model";

export const sednoProject = {
  slug: "sedno",
  name: "sedno",
  year: "2026",
  status: "open source, v0.1",
  description: "Plan with AI, build it yourself, keep the why next to the code.",
  visual: {
    kind: "sedno",
    phrase: "HUMAN/BUILDS/AI/PLANS/",
    casePhrase: "DECIDE/CUT/RUN/RESUME/",
    chromeMode: "decision log",
  },
  href: "https://github.com/b4r7x/sedno",
  intro: "Five skills for building with AI without handing it the keys. AI plans with you, cuts the work into tickets of at most three files, writes down each decision and what it rejected, runs one ticket on a cheap model when asked, and tells you where you left off. Everything lands in a .sedno/ folder as plain markdown — no agents, no second model, no git writes.",
  why: "+ why: autonomous agent runs produce code nobody remembers writing — a week later you can't say why a file looks the way it does",
  facts: [
    ["Loop", "Status, plan, decide, do, check, verify"],
    ["Agents", "Zero. No subagents, no other model, no git writes"],
    ["Install", "/plugin marketplace add b4r7x/sedno"],
  ],
  media: {
    kind: "mark",
    src: publicAsset("sedno-mark.svg"),
    alt: "Sedno mark: a vertical decision ledger built from ASCII characters — a trunk, forks ending in struck boxes, a resume cursor.",
    caption: "Repository mark / generated from the same visual system",
  },
  registry: {
    kind: "skills",
    eyebrow: "Registry / 5 skills, one folder",
    heading: "The loop.",
    caption: "Repository skills / one-line contracts",
    note: "/plugin install sedno@sedno",
    entries: [
      {
        tag: "PLAN",
        head: "sedno-plan",
        title: "Reads the repo, interviews you one question per message, writes plan.md, design.md and a board of tickets, then both handoffs — and stops.",
        locus: ".sedno/ only",
        fields: [{ label: "Contract", body: "Owns context.md, appends to decisions.md. --small is the 30-minute fix; reconcile folds a critic's reply back into the plan." }],
      },
      {
        tag: "PLAN",
        head: "sedno-decide",
        title: "One decision: short interview, one D-### entry with the rejected options and why they lost.",
        locus: ".sedno/ only",
        fields: [{ label: "Contract", body: "A choice with no real alternative is not a decision. When the decision implies work it becomes a ticket; it never implements." }],
      },
      {
        tag: "BUILD",
        head: "sedno-do",
        title: "One ticket, nine rules, the same ending on every exit — done, blocked or failed.",
        locus: "the ticket's files",
        fields: [{ label: "Contract", body: "check mode never edits source: it runs the Done-when boxes and records Model: by hand. A failing box stops it cold; the ending prints the revert line and you rerun one model up." }],
      },
      {
        tag: "READ",
        head: "sedno-status",
        title: "Ten lines or fewer: what got done, what's blocked, what you changed by hand, which ticket to run next.",
        locus: "nothing",
        fields: [{ label: "Contract", body: "Reads the log, every board and git since the last log line. Never writes, never proposes work that is not already on a board." }],
      },
      {
        tag: "CLOSE",
        head: "sedno-verify",
        title: "Writes the verification handoff you paste elsewhere; with the verdict back, turns accepted findings into Fix round tickets.",
        locus: ".sedno/ only",
        fields: [{ label: "Contract", body: "The verifier judges and proposes, never edits; the fix tickets run through sedno-do like the originals. Repeat until VERDICT: VERIFIED." }],
      },
    ],
  },
  systemHeading: "You keep the keys.",
  decisionsHeading: "Why the why stays next to the code.",
  system: [
    {
      label: "01 / status",
      title: "Come back to the project",
      detail: "\"sedno status\" reads the log, every board and the working tree since the last log line. Ten lines, tops.",
    },
    {
      label: "02 / plan",
      title: "Interview, then a board",
      detail: "Nothing on the board: \"sedno plan X\" reads the repo, asks one question per message, and writes plan.md, design.md and tasks.md. One choice rather than a feature: \"sedno decide Y\".",
    },
    {
      label: "03 / do",
      title: "One ticket per fresh session",
      detail: "A cheap model runs \"sedno do <slug>/T-001\" under nine rules; a ticket you built yourself gets \"sedno check\", which only runs the boxes and records the evidence.",
    },
    {
      label: "04 / verify",
      title: "An independent session judges",
      detail: "\"sedno verify <slug>\" writes a handoff you paste into another session; the reply comes back as Fix round tickets until the verdict reads VERIFIED.",
    },
    {
      label: "05 / ladder",
      title: "Fail upward, one model at a time",
      detail: "A failed ticket is reverted by you and rerun one model up. The board records which model closed each ticket and whether it passed first time.",
    },
  ],
  decisions: [
    {
      title: "The board lives in tasks.md",
      detail: "The table at the top of tasks.md is the single source of ticket status; ticket headers carry no status, and plan.md only links to it.",
    },
    {
      title: "The log writes itself",
      detail: "plan, decide, do and verify each append one line to log.md as a side effect. Nobody journals by hand; status only reads it back.",
    },
    {
      title: "Never forced, never git",
      detail: "No agents, no git add, commit, stash, checkout or reset, no .gitignore edits. Whether .sedno/ is committed is your call; committing is the recommended default.",
    },
  ],
  limits: "v0.1. The do skill has been run for real on a Haiku-class model against a fixture; no real project has gone through a full plan yet. The model ladder is a hypothesis until ten or so plans have produced board rows. Expect rough edges.",
} as const satisfies PortfolioProject;
