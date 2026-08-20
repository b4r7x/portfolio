import { agentSkillsProject } from "./projects/agent-skills";
import { diffgazerProject } from "./projects/diffgazer";
import type { PortfolioProject, ProjectVisualKind, RegistryEntry, TraceMedia } from "./projects/model";
import { nukeSkillsProject } from "./projects/nuke-skills";
import { sednoProject } from "./projects/sedno";
import { splitbriefProject } from "./projects/splitbrief";

export const PROJECTS = [
  diffgazerProject,
  splitbriefProject,
  agentSkillsProject,
  nukeSkillsProject,
  sednoProject,
] as const satisfies readonly PortfolioProject[];

export type ProjectSlug = (typeof PROJECTS)[number]["slug"];
export type { PortfolioProject, ProjectVisualKind, RegistryEntry, TraceMedia };
