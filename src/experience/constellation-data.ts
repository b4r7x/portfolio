// The real agent-skills repo (re-read 2026-07-16, GitHub main 69dbc27): 31
// nodes, 6 categories. nuke-audit/nuke-fix moved out to the nuke-skills repo;
// react-senior-guide is the router hub; its 7 router targets are `sat`; the 3
// audit-pipeline skills are the lineage that leads the condensation into the
// trefoil, convergence-loop at the core.

export type ConstellationCategory =
  | "react" | "quality" | "release" | "guards" | "write" | "audit";

export type ConstellationNode = {
  readonly name: string;
  readonly cat: ConstellationCategory;
  readonly hub?: true;
  readonly sat?: true;
  readonly precursor?: true;
};

export const CONSTELLATION_CATEGORIES = [
  { key: "react", label: "react", count: 11 },
  { key: "quality", label: "slop", count: 4 },
  { key: "release", label: "release", count: 5 },
  { key: "guards", label: "guards", count: 4 },
  { key: "write", label: "write", count: 4 },
  { key: "audit", label: "audit", count: 3 },
] as const satisfies readonly { key: ConstellationCategory; label: string; count: number }[];

// Annotated (not `as const`) so optional hub/sat/precursor stay accessible on
// every member; the geometry module reads those flags directly.
export const CONSTELLATION_NODES: readonly ConstellationNode[] = [
  { name: "react-senior-guide", cat: "react", hub: true },
  { name: "react-usecallback", cat: "react", sat: true },
  { name: "react-usememo", cat: "react", sat: true },
  { name: "react-usecontext", cat: "react", sat: true },
  { name: "react-useref", cat: "react", sat: true },
  { name: "react-useeffect", cat: "react", sat: true },
  { name: "react-design-patterns", cat: "react", sat: true },
  { name: "react-anti-patterns", cat: "react", sat: true },
  { name: "react-guard", cat: "react" },
  { name: "react-hook-authoring", cat: "react" },
  { name: "react-hook-authoring-fix", cat: "react" },
  { name: "anti-slop", cat: "quality" },
  { name: "anti-slop-fix", cat: "quality" },
  { name: "code-quality", cat: "quality" },
  { name: "test-behavior-not-implementation", cat: "quality" },
  { name: "release-audit", cat: "release" },
  { name: "handoff-readiness", cat: "release" },
  { name: "docs-deploy-readiness", cat: "release" },
  { name: "security-surface-audit", cat: "release" },
  { name: "jargon-leak", cat: "release" },
  { name: "nextjs-guard", cat: "guards" },
  { name: "nextjs-supabase-guard", cat: "guards" },
  { name: "expo-bulletproof-structure", cat: "guards" },
  { name: "sota-structure", cat: "guards" },
  { name: "human-commit", cat: "write" },
  { name: "humanize-readme", cat: "write" },
  { name: "improve-prompt", cat: "write" },
  { name: "deep-plan", cat: "write" },
  { name: "convergence-loop", cat: "audit", precursor: true },
  { name: "code-audit", cat: "audit", precursor: true },
  { name: "audit-toolkit", cat: "audit", precursor: true },
];

export const CONSTELLATION_NODE_COUNT = CONSTELLATION_NODES.length; // 31
