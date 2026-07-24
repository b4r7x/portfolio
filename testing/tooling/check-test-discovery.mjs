#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));

function extractQuotedPaths(source, arrayName) {
  const match = new RegExp(
    `const ${arrayName} = \\[([\\s\\S]*?)\\];`,
    "u",
  ).exec(source);
  if (match?.[1] === undefined) {
    throw new Error(`Missing ${arrayName} in suite-inventory.test.ts`);
  }
  return [...match[1].matchAll(/"([^"]+)"/gu)].map((entry) => entry[1]);
}

function canonicalUnitInventory() {
  const source = readFileSync(
    resolve(repositoryRoot, "testing/tooling/suite-inventory.test.ts"),
    "utf8",
  );
  return [
    ...extractQuotedPaths(source, "phaseFiveSuiteFloor"),
    ...extractQuotedPaths(source, "laterSuiteAllowlist"),
  ];
}

function canonicalE2eInventory() {
  const architecture = readFileSync(
    resolve(repositoryRoot, "docs/architecture.md"),
    "utf8",
  );
  const section = /### Maintained paths\s+```text\n([\s\S]*?)\n```/u.exec(
    architecture,
  );
  if (section?.[1] === undefined) {
    throw new Error("Missing maintained path census in docs/architecture.md");
  }
  return section[1]
    .split("\n")
    .filter((path) => path.startsWith("testing/e2e/") && path.endsWith(".spec.ts"));
}

function normalizeUnitPath(suitePath) {
  return relative(repositoryRoot, resolve(repositoryRoot, suitePath)).replaceAll(
    "\\",
    "/",
  );
}

function discoveredUnitPaths() {
  return execFileSync("pnpm", ["exec", "vitest", "list", "--filesOnly"], {
    cwd: repositoryRoot,
    encoding: "utf8",
  })
    .trim()
    .split(/\r?\n/u)
    .filter(Boolean)
    .map(normalizeUnitPath)
    .sort();
}

function discoveredE2ePaths() {
  const lines = execFileSync("pnpm", ["exec", "playwright", "test", "--list"], {
    cwd: repositoryRoot,
    encoding: "utf8",
  })
    .trim()
    .split(/\r?\n/u);

  const paths = new Set();
  for (const line of lines) {
    const match = /^\s+(.+\.spec\.ts):\d+:\d+/u.exec(line);
    if (match?.[1] !== undefined) {
      paths.add(`testing/e2e/${match[1].replaceAll("\\", "/")}`);
    }
  }
  return [...paths].sort();
}

function assertInventoryMatchesDiscovery(kind, expected, discovered) {
  const expectedSet = new Set(expected);
  const discoveredSet = new Set(discovered);
  const missing = expected.filter((path) => !discoveredSet.has(path));
  const extra = discovered.filter((path) => !expectedSet.has(path));
  if (missing.length > 0 || extra.length > 0) {
    const details = [];
    if (missing.length > 0) {
      details.push(`missing from discovery:\n${missing.map((p) => `  - ${p}`).join("\n")}`);
    }
    if (extra.length > 0) {
      details.push(`unexpected in discovery:\n${extra.map((p) => `  - ${p}`).join("\n")}`);
    }
    throw new Error(`${kind} inventory mismatch:\n${details.join("\n")}`);
  }
  if (expectedSet.size !== expected.length) {
    throw new Error(`${kind} inventory contains duplicate paths`);
  }
}

function main() {
  const expectedUnit = canonicalUnitInventory().sort();
  const expectedE2e = canonicalE2eInventory().sort();

  assertInventoryMatchesDiscovery("unit", expectedUnit, discoveredUnitPaths());
  assertInventoryMatchesDiscovery("e2e", expectedE2e, discoveredE2ePaths());
  process.stdout.write(
    `test discovery inventory: unit=${expectedUnit.length} e2e=${expectedE2e.length}\n`,
  );
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
}
