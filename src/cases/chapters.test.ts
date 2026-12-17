import { describe, expect, it } from "vitest";
import { projects } from "../shared/projects";
import { book, chapterAt, entries, locationOf, passageAt } from "./chapters";

describe("continuous project scroll", () => {
  it.each(projects)("maps the four chapter boundaries in both directions for $slug", project => {
    const directory = project.slug === "agent-skills" || project.slug === "nuke-skills";
    const items = project.registry ? project.registry.entries : project.system;
    const first = directory ? 1 : items.length;
    const second = project.decisions.length + 1;

    for (const range of [book(project, 900, false), book(project, 390, true)]) {
      const exhibit = range.stride;
      const decisions = exhibit + first * range.stride;
      const next = decisions + second * range.stride;
      const boundaries = [0, exhibit, decisions, next, range.extent];
      expect(boundaries.map(range.position)).toEqual([0, 0.57, 1.78, 3, 4.46]);
      expect(range.position(-20)).toBe(0);
      expect(range.position(range.extent + 20)).toBe(4.46);

      for (const [page, offset] of boundaries.slice(1, 4).entries()) {
        expect(chapterAt(range.position(offset - 1))).toBe(page);
        expect(chapterAt(range.position(offset))).toBe(page + 1);
      }
      for (const offset of boundaries) {
        expect(range.pixels(range.position(offset))).toBe(offset);
      }
    }
  });

  it.each(projects)("preserves the selected passage after a viewport change for $slug", project => {
    const portrait = book(project, 844, true);
    const landscape = book(project, 390, true);
    const items = project.registry ? project.registry.entries : project.system;
    for (const page of [1, 2]) {
      const count = page === 1 ? items.length : project.decisions.length + 1;
      expect(entries(project, page)).toBe(count);
      const start = portrait.pixels(page === 1 ? 0.57 : 1.78);
      const directory = page === 1 && (project.slug === "agent-skills" || project.slug === "nuke-skills");

      for (let index = 0; index < count; index++) {
        const stop = directory ? 0 : index;
        const top = start + stop * portrait.stride;
        expect(passageAt(project, page, portrait.position(top))).toBe(stop);
        expect(passageAt(project, page, portrait.position(top + portrait.stride - 1))).toBe(stop);
        const destination = portrait.pixels(locationOf(project, page, index));
        expect(destination).toBe(Math.round(top + portrait.stride * 0.5));
        const restored = landscape.pixels(portrait.position(destination));
        const position = landscape.position(restored);
        expect(chapterAt(position)).toBe(page);
        expect(passageAt(project, page, position)).toBe(stop);
      }
    }
  });

  it("keeps every manually selectable skill in a single stride before Decisions", () => {
    const directories = projects.filter(project => project.slug === "agent-skills" || project.slug === "nuke-skills");
    expect(directories).toHaveLength(2);
    for (const project of directories) {
      const range = book(project, 900, false);
      const destinations = project.registry.entries.map((_, index) => locationOf(project, 1, index));
      expect(destinations.length).toBeGreaterThan(1);
      expect(new Set(destinations).size).toBe(1);
      expect(range.pixels(destinations[0])).toBe(1.5 * range.stride);
      expect(chapterAt(range.position(2 * range.stride))).toBe(2);
    }
  });
});
