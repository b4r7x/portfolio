import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { describe, expect, test } from "vitest";
import { PROJECTS } from "../../src/shared/projects";

type SourceAnchor = {
  readonly status: "current" | "open";
  readonly locus: string;
  readonly asOf: string;
  readonly sourceMarker: string;
};

type SourceLocation = {
  readonly absolutePath: string;
  readonly lineNumber: number;
};

const REPOSITORY_ROOT = resolve(process.cwd());

function sourceLocation(value: unknown): SourceLocation | null {
  if (typeof value !== "string") return null;
  const match = /^([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\.[A-Za-z0-9]+):([1-9]\d*)$/.exec(value);
  if (match === null) return null;
  const [, relativePath, lineText] = match;
  if (relativePath === undefined || lineText === undefined) return null;
  if (relativePath.split("/").some((segment) => segment === "." || segment === "..")) return null;

  const absolutePath = resolve(REPOSITORY_ROOT, relativePath);
  const repositoryRelativePath = relative(REPOSITORY_ROOT, absolutePath);
  if (
    repositoryRelativePath === ".."
    || repositoryRelativePath.startsWith(`..${sep}`)
    || isAbsolute(repositoryRelativePath)
  ) return null;

  return { absolutePath, lineNumber: Number(lineText) };
}

function isLiveStatus(value: unknown): value is SourceAnchor["status"] {
  return value === "current" || value === "open";
}

function isValidAsOf(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function isStructurallyValidSourceAnchor(value: unknown): value is SourceAnchor {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return isLiveStatus(record.status)
    && sourceLocation(record.locus) !== null
    && typeof record.sourceMarker === "string"
    && record.sourceMarker.trim().length > 0
    && isValidAsOf(record.asOf);
}

const PATH_LINE_TOKEN = /\b(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.[A-Za-z0-9]+:\d+\b/g;

function findUntrackedPathLines(value: unknown, path: string): string[] {
  if (typeof value === "string") {
    return Array.from(value.matchAll(PATH_LINE_TOKEN), (match) => `${path}: ${match[0]}`);
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => findUntrackedPathLines(item, `${path}[${index}]`));
  }
  if (typeof value !== "object" || value === null) return [];

  const maySkipLocus = isStructurallyValidSourceAnchor(value);
  return Object.entries(value).flatMap(([key, item]) =>
    key === "locus" && maySkipLocus ? [] : findUntrackedPathLines(item, `${path}.${key}`));
}

describe("public registry source evidence", () => {
  test("every current registry source anchor resolves to its marker", () => {
    const anchors: Array<readonly [string, Record<string, unknown>]> = [];
    for (const project of PROJECTS) {
      if (!("registry" in project)) continue;
      project.registry.entries.forEach((entry, index) => {
        const record = Object.fromEntries(Object.entries(entry));
        if (isLiveStatus(record.status)) {
          anchors.push([`${project.slug}.registry.entries[${index}]`, record]);
        }
      });
    }

    expect(anchors.length).toBeGreaterThan(0);
    for (const [path, record] of anchors) {
      expect(typeof record.locus, `${path}.locus`).toBe("string");
      expect(typeof record.sourceMarker, `${path}.sourceMarker`).toBe("string");
      expect(
        typeof record.sourceMarker === "string" ? record.sourceMarker.trim().length : 0,
        `${path}.sourceMarker must be nonempty`,
      ).toBeGreaterThan(0);
      expect(isValidAsOf(record.asOf), `${path}.asOf must be a valid YYYY-MM-DD date`).toBe(true);
      expect(isStructurallyValidSourceAnchor(record), `${path} must be a valid live source anchor`).toBe(true);
      if (!isStructurallyValidSourceAnchor(record)) {
        continue;
      }

      const location = sourceLocation(record.locus);
      expect(location, `${record.locus} must resolve inside the repository`).not.toBeNull();
      if (location === null) continue;
      const lines = readFileSync(location.absolutePath, "utf8").split("\n");
      expect(lines[location.lineNumber - 1], record.locus).toContain(record.sourceMarker);
    }
  });

  test("registry prose contains no untracked path-line claims", () => {
    const claims = PROJECTS.flatMap((project) =>
      "registry" in project
        ? findUntrackedPathLines(project.registry, `${project.slug}.registry`)
        : []);

    expect(claims).toEqual([]);
  });

  test("live anchors cannot omit their source marker", () => {
    expect(isStructurallyValidSourceAnchor({
      status: "current",
      locus: "src/example.ts:1",
      asOf: "2026-07-19",
    })).toBe(false);
  });

  test("non-live loci cannot hide path-line claims", () => {
    expect(findUntrackedPathLines({
      status: "fixed",
      locus: "Fixed finding; owner: src/example.ts:999",
    }, "record")).toEqual(["record.locus: src/example.ts:999"]);
  });

  test("live anchors cannot traverse outside the repository", () => {
    for (const locus of ["../AGENTS.md:1", "src/../../AGENTS.md:1", "src/./example.ts:1"]) {
      expect(isStructurallyValidSourceAnchor({
        status: "current",
        locus,
        asOf: "2026-07-19",
        sourceMarker: "marker",
      }), locus).toBe(false);
    }
  });
});

describe("case transition ownership boundary", () => {
  test("does not discover document-global roots", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/cases/transition.ts"),
      "utf8",
    );

    expect(source).not.toMatch(/document\.(?:querySelector|getElementById)\s*\(/);
  });
});
