import { agentSkillsProject } from "./projects/agent-skills";
import { diffgazerProject } from "./projects/diffgazer";
import type { PortfolioProject, ProjectVisualKind, RegistryEntry, TraceMedia } from "./projects/model";
import { nukeSkillsProject } from "./projects/nuke-skills";
import { tinySpecProject } from "./projects/tiny-spec";

export const PROJECTS = [
  diffgazerProject,
  tinySpecProject,
  agentSkillsProject,
  nukeSkillsProject,
] as const satisfies readonly PortfolioProject[];

export type ProjectSlug = (typeof PROJECTS)[number]["slug"];
export type { PortfolioProject, ProjectVisualKind, RegistryEntry, TraceMedia };
