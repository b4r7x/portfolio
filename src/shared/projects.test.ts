import { describe, expect, it } from "vitest";
import { PROJECTS, type CaseRegistry } from "./projects";

describe("project catalog", () => {
  it("project catalog routes and provenance are internally consistent", () => {
    const slugs = PROJECTS.map((project) => project.slug);

    expect(new Set(slugs).size).toBe(PROJECTS.length);
    for (const project of PROJECTS) {
      expect(project.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
      const route = new URL(
        `/?project=${project.slug}`,
        "https://portfolio.test",
      );
      expect(route.searchParams.get("project")).toBe(project.slug);

      if (!("registry" in project)) continue;
      const registry: CaseRegistry = project.registry;
      if (registry.kind !== "findings") continue;

      for (const entry of registry.entries) {
        expect(entry.status).toMatch(/^(current|open|fixed|historical)$/u);
        expect(entry.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/u);

        if (entry.status === "current" || entry.status === "open") {
          expect(entry.locus).toMatch(/^src\/.+\.ts:\d+$/u);
          expect(entry.sourceMarker).toBeTruthy();
        } else {
          expect(entry.sourceMarker).toBeUndefined();
          expect(entry.locus).not.toMatch(/^src\/.+\.ts:\d+$/u);
        }
      }
    }
  });
});
