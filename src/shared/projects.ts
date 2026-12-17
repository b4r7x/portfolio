import { agentSkillsProject } from "./projects/agent-skills";
import { brokebotProject } from "./projects/brokebot";
import { diffgazerProject } from "./projects/diffgazer";
import type { PortfolioProject } from "./projects/model";
import { nukeSkillsProject } from "./projects/nuke-skills";
import { scrublineProject } from "./projects/scrubline";
import { specdivideProject } from "./projects/specdivide";

export type { PortfolioProject, ProjectSlug, RegistryEntry } from "./projects/model";
export { firstRelease } from "./projects/specdivide";

export const projects: readonly PortfolioProject[] = [
  diffgazerProject,
  specdivideProject,
  agentSkillsProject,
  nukeSkillsProject,
  brokebotProject,
  scrublineProject,
];
export const total = projects.length;

export function number(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function heading(index: number): string {
  const { description } = projects[index];
  const end = description.indexOf(". ");
  return end < 0 ? description : description.slice(0, end + 1);
}
