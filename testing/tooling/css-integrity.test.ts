import { createHash } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PROJECT_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const STYLE_ROOT = join(PROJECT_ROOT, "src/styles.css");
const MIXED_FIXTURE_ROOT = join(
  PROJECT_ROOT,
  "testing/tooling/fixtures/css-integrity/root.css",
);

const LOCAL_IMPORT_RE = /^@import\s+["'](\.\/[^"']+)["']\s*;?/;

const PRODUCTION_STYLESHEET_SHA256 =
  "304f88cacaed52557cb7bf5abc8808030620a8d4ec692fb3a4be1f4892b120cd";

const EXPECTED_MANIFEST_IMPORTS = [
  "./app/document.css",
  "./app/chrome/style.css",
  "./scene/style.css",
  "./app/journey.css",
  "./cases/style.css",
  "./scene/ending/style.css",
  "./app/footer.css",
  "./app/responsive.css",
  "./app/reduced-motion.css",
];

const EXPECTED_FLATTENED_SEGMENT_PATHS = [
  "src/app/document.css",
  "src/app/chrome/header.css",
  "src/app/chrome/index.css",
  "src/app/chrome/section-rail.css",
  "src/scene/style.css",
  "src/app/journey/base.css",
  "src/app/journey/hero.css",
  "src/app/journey/chapter-copy.css",
  "src/app/journey/work.css",
  "src/app/journey/work-actions.css",
  "src/app/journey/contact.css",
  "src/app/journey/glyph-title.css",
  "src/cases/style/shell/frame.css",
  "src/cases/style/shell/hero.css",
  "src/cases/style/shell/rail.css",
  "src/cases/style/media.css",
  "src/cases/style/registry.css",
  "src/cases/style/system.css",
  "src/cases/style/closing/paper.css",
  "src/cases/style/closing/footer.css",
  "src/cases/style/press.css",
  "src/cases/style/shutter.css",
  "src/cases/style/responsive.css",
  "src/scene/ending/style.css",
  "src/app/footer.css",
  "src/app/responsive/chrome.css",
  "src/app/responsive/journey.css",
  "src/app/responsive/work.css",
  "src/app/responsive/cases.css",
  "src/app/responsive/contact.css",
  "src/app/responsive/ending-footer.css",
  "src/app/reduced-motion.css",
];

type FlattenSegment = { path: string; buffer: Buffer };

function digestSegments(segments: FlattenSegment[]): string {
  return createHash("sha256").update(Buffer.concat(segments.map((s) => s.buffer))).digest("hex");
}

function hasResolvableLocalImport(content: string): boolean {
  return content.split("\n").some((line) => LOCAL_IMPORT_RE.test(line.trim()));
}

async function flattenStylesheetGraph(
  entryPath: string,
  projectRoot = PROJECT_ROOT,
): Promise<{ segments: FlattenSegment[]; paths: string[] }> {
  const segments: FlattenSegment[] = [];

  async function visit(absolutePath: string, ancestorChain: string[]): Promise<void> {
    const normalized = resolve(absolutePath);
    if (ancestorChain.includes(normalized)) {
      const chain = [...ancestorChain, normalized].map((p) => relative(projectRoot, p));
      throw new Error(`import cycle detected: ${chain.join(" -> ")}`);
    }

    let content: string;
    try {
      content = await readFile(normalized, "utf8");
    } catch {
      throw new Error(`missing stylesheet: ${relative(projectRoot, normalized)}`);
    }

    const relPath = relative(projectRoot, normalized);
    const baseDir = dirname(normalized);

    if (!hasResolvableLocalImport(content)) {
      segments.push({ path: relPath, buffer: Buffer.from(content, "utf8") });
      return;
    }

    const localLines: string[] = [];
    const flushLocal = () => {
      if (localLines.length === 0) {
        return;
      }
      segments.push({
        path: relPath,
        buffer: Buffer.from(`${localLines.join("\n")}\n`, "utf8"),
      });
      localLines.length = 0;
    };

    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (trimmed === "") {
        continue;
      }

      const match = LOCAL_IMPORT_RE.exec(trimmed);
      if (match) {
        flushLocal();
        await visit(resolve(baseDir, match[1]), [...ancestorChain, normalized]);
        continue;
      }

      if (trimmed.startsWith("@import")) {
        throw new Error(`unsupported import in ${relPath}: ${trimmed}`);
      }

      localLines.push(line);
    }

    flushLocal();
  }

  await visit(resolve(entryPath), []);
  return {
    segments,
    paths: segments.map((segment) => segment.path),
  };
}

async function readManifestImports(stylesPath: string): Promise<string[]> {
  const content = await readFile(stylesPath, "utf8");
  const imports: string[] = [];
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    const match = LOCAL_IMPORT_RE.exec(trimmed);
    if (!match) {
      if (trimmed.startsWith("@import")) {
        throw new Error(`unsupported manifest import: ${trimmed}`);
      }
      throw new Error(`non-import line in manifest ${stylesPath}: ${trimmed}`);
    }
    imports.push(match[1]);
  }
  return imports;
}

describe("CSS integrity", () => {
  it("keeps the nine-import manifest and ordered transitive segment paths", async () => {
    const manifestImports = await readManifestImports(STYLE_ROOT);
    expect(manifestImports).toEqual(EXPECTED_MANIFEST_IMPORTS);

    const { paths } = await flattenStylesheetGraph(STYLE_ROOT);
    expect(paths).toEqual(EXPECTED_FLATTENED_SEGMENT_PATHS);
  });

  it("hashes the production flattened graph", async () => {
    const { segments } = await flattenStylesheetGraph(STYLE_ROOT);
    expect(digestSegments(segments)).toBe(PRODUCTION_STYLESHEET_SHA256);
  });

  it("rejects missing imports and import cycles", async () => {
    const fixtureDir = dirname(MIXED_FIXTURE_ROOT);
    const missingRoot = join(fixtureDir, "missing-root.css");
    await expect(
      flattenStylesheetGraph(missingRoot, PROJECT_ROOT),
    ).rejects.toThrow(/missing stylesheet/);

    const cycleA = join(fixtureDir, "cycle-a.css");
    const cycleB = join(fixtureDir, "cycle-b.css");
    await writeFile(cycleA, '@import "./cycle-b.css";\n', "utf8");
    await writeFile(cycleB, '@import "./cycle-a.css";\n', "utf8");
    try {
      await expect(flattenStylesheetGraph(cycleA, PROJECT_ROOT)).rejects.toThrow(
        /import cycle detected/,
      );
    } finally {
      await unlink(cycleA).catch(() => undefined);
      await unlink(cycleB).catch(() => undefined);
    }
  });

  it("includes both imported and local bytes in the mixed fixture digest", async () => {
    const { segments, paths } = await flattenStylesheetGraph(MIXED_FIXTURE_ROOT);
    expect(paths).toEqual([
      "testing/tooling/fixtures/css-integrity/imported.css",
      "testing/tooling/fixtures/css-integrity/root.css",
    ]);

    const fullDigest = digestSegments(segments);
    const withoutImported = digestSegments(
      segments.filter((segment) => !segment.path.endsWith("imported.css")),
    );
    const withoutRootLocal = digestSegments(
      segments.filter((segment) => !segment.path.endsWith("root.css")),
    );

    expect(withoutImported).not.toBe(fullDigest);
    expect(withoutRootLocal).not.toBe(fullDigest);
  });
});
