import { describe, expect, test } from "vitest";
import { PROJECTS } from "../../../shared/projects";
import { RAIL_ENTRIES, railReadout } from "./section-rail";

describe("section rail table", () => {
  test("carries one stop per journey node, in journey order", () => {
    expect(RAIL_ENTRIES).toHaveLength(10);
    expect(RAIL_ENTRIES.map((entry) => entry.label)).toEqual([
      "hero",
      "about",
      "xray",
      "work",
      ...PROJECTS.map((project) => project.slug),
      "contact",
    ]);
  });

  // #record and #ending keep their ids and stay reachable by hash, but neither
  // is a stop: the rail numbers what the journey stops at, and a reader cannot
  // travel to a sub-state of a stop they are already on.
  test("sub-state fragments are deep links, never stops", () => {
    const hrefs = RAIL_ENTRIES.map((entry) => entry.href);
    expect(hrefs).not.toContain("#record");
    expect(hrefs).not.toContain("#ending");
    expect(new Set(hrefs).size).toBe(RAIL_ENTRIES.length);
  });

  test("the readout pads both numbers and derives the last ordinal from the table, never a literal", () => {
    expect(railReadout(0)).toBe("00 / 09 hero");
    expect(railReadout(5)).toBe("05 / 09 splitbrief");
    expect(railReadout(RAIL_ENTRIES.length - 1)).toBe("09 / 09 contact");
  });

  // The compact rail wipes its words open inside what is left of the rail's
  // 8rem column (section-rail.css): the entry's 1.35rem indent, the two ordinal
  // glyphs with their tracking and the word's own 0.62rem padding leave 83px of
  // ink, and Fragment Mono at 0.58rem with 0.1em tracking advances 6.67px a
  // character (measured 2026-08-17 at 1440x900). Twelve characters is the last
  // width that fits; the thirteenth is silently swallowed by the `overflow:
  // hidden` the wipe is built on, and these words come from PROJECTS. A longer
  // slug has to widen --section-rail-width and the gutter the page reserves for
  // it, not ride the clip.
  test("every stop word fits the wipe's column instead of being clipped", () => {
    const longest = RAIL_ENTRIES.reduce(
      (widest, entry) => (entry.label.length > widest.length ? entry.label : widest),
      "",
    );
    expect(longest.length).toBeLessThanOrEqual(12);
  });

  test("project stops address the project's own article fragment", () => {
    PROJECTS.forEach((project, index) => {
      expect(RAIL_ENTRIES[4 + index].href).toBe(`#project-${project.slug}`);
    });
  });
});
