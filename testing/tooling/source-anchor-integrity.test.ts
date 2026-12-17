import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { projects, type RegistryEntry } from "../../src/shared/projects";

// Each digest covers the cited line at this revision, trimmed and without
// its trailing semicolon. Shallow checkouts need no access to the old tree.
const revision = "7239437c4d0adb2c395dd0e12e638909c2ece2cf";
const archive = [
  {
    locus: "src/cases/controller.ts:478",
    asOf: "2026-08-06",
    digest: "cd7385db25c773ee0be2dda0f3a8e6f7925936a20d8bbfbb726c8a3b6538e482",
  },
  {
    locus: "src/cases/controller/shell.ts:48",
    asOf: "2026-07-19",
    digest: "18aa1d941a1493dacee614b2bf9d3c9a11586b58fe0526fdd21d8d55fa05e1c1",
  },
];

test.each(archive)("Diffgazer preserves the historical evidence for $locus", ({ locus, asOf, digest }) => {
  const project = projects.find(({ slug }) => slug === "diffgazer");
  const entries = project?.registry?.entries.filter((entry) => entry.locus === locus);
  expect(entries).toHaveLength(1);
  const entry = entries?.[0];
  expect(entry).toMatchObject({ status: "historical", revision, asOf });
  expect(createHash("sha256").update(entry?.sourceMarker ?? "").digest("hex")).toBe(digest);
});

type Anchor = Pick<RegistryEntry, "locus" | "sourceMarker" | "asOf" | "revision">;

function matchesLiveSource(
  { locus, sourceMarker, asOf, revision }: Anchor,
  read = (file: string) => readFileSync(file, "utf8"),
) {
  const match = /^([\w.-]+(?:\/[\w.-]+)*\.\w+):([1-9]\d*)$/.exec(locus);
  if (!match || match[1].split("/").some((part) => part === "." || part === "..")) return false;
  if (revision !== undefined || !sourceMarker?.trim() || !asOf) return false;
  const date = new Date(asOf);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== asOf) return false;
  const line = read(match[1]).split("\n")[Number(match[2]) - 1];
  return line?.includes(sourceMarker) ?? false;
}

test("registry file and line references have verified evidence", () => {
  const reference = /[\w.-]+\.\w+:\d+\b/;
  for (const { slug, registry } of projects) {
    for (const { locus, ...entry } of registry?.entries ?? []) {
      const label = `${slug} ${entry.tag} ${locus}`;
      expect(JSON.stringify(entry), label).not.toMatch(reference);
      if (entry.status === "current" || entry.status === "open") {
        expect(matchesLiveSource({ locus, ...entry }), label).toBe(true);
      } else if (slug !== "diffgazer" || !archive.some((item) => item.locus === locus)) {
        expect(locus, label).not.toMatch(reference);
        expect(entry.sourceMarker, label).toBeUndefined();
        expect(entry.revision, label).toBeUndefined();
      }
    }
  }
});

test("live markers resolve only at the cited line of a local file with a valid date", () => {
  const anchor = { locus: "src/example.ts:2", asOf: "2026-07-19", sourceMarker: "value = 1" };
  const read = () => "// example\nconst value = 1;\n";
  expect(matchesLiveSource(anchor, read)).toBe(true);
  for (const change of [
    { locus: "src/example.ts:1" },
    { locus: "src/example.ts:99" },
    { locus: "../example.ts:2" },
    { locus: "src/../../example.ts:2" },
    { locus: "/example.ts:2" },
    { sourceMarker: undefined },
    { sourceMarker: " " },
    { sourceMarker: "value = 2" },
    { asOf: "2026-02-29" },
    { revision },
  ]) {
    expect(matchesLiveSource({ ...anchor, ...change }, read), JSON.stringify(change)).toBe(false);
  }
});
