import type { PortfolioProject } from "../shared/projects";

// The scene follows these coordinates regardless of the project's physical length.
export const chapters = [0, 0.57, 1.78, 3, 4.46] as const;

export function chapterAt(position: number) {
  if (position < chapters[1]) return 0;
  if (position < chapters[2]) return 1;
  if (position < chapters[3]) return 2;
  return 3;
}

// Typesetting and the hand controls visit every entry, even in a directory
// which occupies a single stride of the native scroll range.
export function entries(project: PortfolioProject, chapter: number) {
  if (chapter !== 1) return project.decisions.length + 1;
  return project.registry ? project.registry.entries.length : project.system.length;
}

export function manualSkills(project: PortfolioProject, chapter: number) {
  return chapter === 1 && (project.slug === "agent-skills" || project.slug === "nuke-skills");
}

function strides(project: PortfolioProject, chapter: number) {
  return manualSkills(project, chapter) ? 1 : entries(project, chapter);
}

export function locationOf(project: PortfolioProject, chapter: number, index = 0) {
  if (chapter === 0) return 0;
  if (chapter === 3) return 3.54;
  if (manualSkills(project, chapter)) return (chapters[1] + chapters[2]) * 0.5;
  const start = chapters[chapter];
  return start + (chapters[chapter + 1] - start) * (index + 0.5) / entries(project, chapter);
}

export function passageAt(project: PortfolioProject, chapter: number, position: number) {
  const count = strides(project, chapter);
  const start = chapters[chapter];
  const progress = (position - start) / (chapters[chapter + 1] - start);
  // An exact pixel boundary can round just below the next passage.
  return Math.max(0, Math.min(count - 1, Math.floor(progress * count + 1e-8)));
}

export function book(project: PortfolioProject, viewport: number, coarse: boolean) {
  const stride = Math.round(coarse ? Math.max(688, 1.08 * viewport) : Math.max(848, 1.14 * viewport));
  const decisions = 1 + strides(project, 1);
  const next = decisions + strides(project, 2);
  const offsets = [0, 1, decisions, next, next + 1.32].map(value => Math.round(value * stride));
  const extent = offsets[4];

  function position(top: number) {
    const page = top < offsets[1] ? 0 : top < offsets[2] ? 1 : top < offsets[3] ? 2 : 3;
    const distance = Math.min(extent, Math.max(0, top)) - offsets[page];
    const progress = distance / (offsets[page + 1] - offsets[page]);
    return chapters[page] + progress * (chapters[page + 1] - chapters[page]);
  }

  function pixels(location: number) {
    const page = chapterAt(location);
    const progress = (location - chapters[page]) / (chapters[page + 1] - chapters[page]);
    return Math.round(offsets[page] + progress * (offsets[page + 1] - offsets[page]));
  }

  return { extent, stride, position, pixels };
}
