import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { publicAsset } from "./projects/assets";
import { PROJECTS } from "./projects";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

function publicFilePath(assetUrl: string): string {
  const relativePath = assetUrl.replace(import.meta.env.BASE_URL, "").replace(/^\//u, "");
  return resolve(repositoryRoot, "public", relativePath);
}

function collectMediaPaths(): string[] {
  const paths: string[] = [];
  for (const project of PROJECTS) {
    const { media } = project;
    if (media.kind === "video") {
      paths.push(media.poster, ...media.sources.map((source) => source.src));
    } else if (media.kind === "mark" || media.kind === "chart") {
      paths.push(media.src);
    }
  }
  return paths;
}

describe("project catalog", () => {
  it("keeps catalog slugs unique and syntactically valid", () => {
    const slugs = PROJECTS.map((project) => project.slug);
    expect(new Set(slugs).size).toBe(PROJECTS.length);
    for (const project of PROJECTS) {
      expect(project.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
    }
  });

  it("requires every project catalog to ship a nonempty system sequence", () => {
    for (const project of PROJECTS) {
      expect(project.system.length).toBeGreaterThan(0);
      for (const step of project.system) {
        expect(step.label.trim().length).toBeGreaterThan(0);
        expect(step.title.trim().length).toBeGreaterThan(0);
        expect(step.detail.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("requires every catalog media resource to exist", () => {
    for (const assetUrl of collectMediaPaths()) {
      const path = publicFilePath(assetUrl);
      expect(existsSync(path), `missing public asset: ${path}`).toBe(true);
    }
    expect(publicFilePath(publicAsset("media/diffgazer-demo.jpg"))).toContain("public/");
  });
});
