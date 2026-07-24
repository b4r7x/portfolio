// The real agent-skills repo (re-read 2026-07-16, GitHub main 69dbc27): 31
// nodes, 6 categories. nuke-audit/nuke-fix moved out to the nuke-skills repo;
// react-senior-guide is the router hub; its 7 router targets are `sat`; the 3
// audit-pipeline skills are the lineage that leads the condensation into the
// trefoil, convergence-loop at the core.

export type ConstellationCategory =
  | "react" | "quality" | "release" | "guards" | "write" | "audit";

export type ConstellationRole = "hub" | "precursor" | "sat" | "node";

export type ConstellationNode = {
  readonly name: string;
  readonly cat: ConstellationCategory;
  readonly role: ConstellationRole;
};

export const CONSTELLATION_CATEGORIES = [
  { key: "react", label: "react", count: 11 },
  { key: "quality", label: "slop", count: 4 },
  { key: "release", label: "release", count: 5 },
  { key: "guards", label: "guards", count: 4 },
  { key: "write", label: "write", count: 4 },
  { key: "audit", label: "audit", count: 3 },
] as const satisfies readonly { key: ConstellationCategory; label: string; count: number }[];

type ConstellationPoint = { readonly x: number; readonly y: number };

// The six category field centers, in the same object space as the machines.
// geometry.ts anchors every field node and its registry labels here; dock.ts
// weights the focused REGISTER condense from the same coordinates — one datum so
// the field and the focused dock cannot drift apart.
export const CONSTELLATION_CENTROIDS: Record<ConstellationCategory, ConstellationPoint> = {
  react: { x: -2.55, y: 0.35 },
  quality: { x: -0.35, y: 2.45 },
  release: { x: 2.35, y: 1.35 },
  guards: { x: 2.75, y: -0.95 },
  write: { x: 1.05, y: -2.45 },
  audit: { x: -1.75, y: -2.05 },
};

export const CONSTELLATION_NODES: readonly ConstellationNode[] = [
  { name: "react-senior-guide", cat: "react", role: "hub" },
  { name: "react-usecallback", cat: "react", role: "sat" },
  { name: "react-usememo", cat: "react", role: "sat" },
  { name: "react-usecontext", cat: "react", role: "sat" },
  { name: "react-useref", cat: "react", role: "sat" },
  { name: "react-useeffect", cat: "react", role: "sat" },
  { name: "react-design-patterns", cat: "react", role: "sat" },
  { name: "react-anti-patterns", cat: "react", role: "sat" },
  { name: "react-guard", cat: "react", role: "node" },
  { name: "react-hook-authoring", cat: "react", role: "node" },
  { name: "react-hook-authoring-fix", cat: "react", role: "node" },
  { name: "anti-slop", cat: "quality", role: "node" },
  { name: "anti-slop-fix", cat: "quality", role: "node" },
  { name: "code-quality", cat: "quality", role: "node" },
  { name: "test-behavior-not-implementation", cat: "quality", role: "node" },
  { name: "release-audit", cat: "release", role: "node" },
  { name: "handoff-readiness", cat: "release", role: "node" },
  { name: "docs-deploy-readiness", cat: "release", role: "node" },
  { name: "security-surface-audit", cat: "release", role: "node" },
  { name: "jargon-leak", cat: "release", role: "node" },
  { name: "nextjs-guard", cat: "guards", role: "node" },
  { name: "nextjs-supabase-guard", cat: "guards", role: "node" },
  { name: "expo-bulletproof-structure", cat: "guards", role: "node" },
  { name: "sota-structure", cat: "guards", role: "node" },
  { name: "human-commit", cat: "write", role: "node" },
  { name: "humanize-readme", cat: "write", role: "node" },
  { name: "improve-prompt", cat: "write", role: "node" },
  { name: "deep-plan", cat: "write", role: "node" },
  { name: "convergence-loop", cat: "audit", role: "precursor" },
  { name: "code-audit", cat: "audit", role: "precursor" },
  { name: "audit-toolkit", cat: "audit", role: "precursor" },
];
