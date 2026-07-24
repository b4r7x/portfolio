import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const ledgerPath = resolve(repositoryRoot, "testing/tooling/implementation-evidence.tsv");
const DISCOVERY_TIMEOUT = 120_000;
const DISCOVERY_BUFFER = 64 * 1024 * 1024;
const TASK_IDS = Array.from({ length: 29 }, (_, index) => `T-${String(index + 1).padStart(3, "0")}`);
const REQUIREMENT_IDS = Array.from(
  { length: 24 },
  (_, index) => `REQ-${String(index + 1).padStart(3, "0")}`,
);
const NON_GOAL_IDS = Array.from(
  { length: 8 },
  (_, index) => `NG-${String(index + 1).padStart(3, "0")}`,
);
const EXPECTED_IDS = [...TASK_IDS, ...REQUIREMENT_IDS, ...NON_GOAL_IDS];
const MAINTAINED_COMMANDS = new Set([
  "pnpm check",
  "pnpm build",
  "pnpm test",
  "pnpm run check:structure",
]);
const EVIDENCE_GRAMMAR =
  /^command:\S(?:.*\S)?$|^test:[^ ]+\.(?:test|spec)\.ts > \S(?:.*\S)?$|^path:.+:[1-9]\d*$/u;

type EvidenceRow = {
  readonly id: string;
  readonly status: string;
  readonly evidence: string;
};

function readLedger(): { readonly header: string; readonly rows: readonly EvidenceRow[] } {
  const [header = "", ...lines] = readFileSync(ledgerPath, "utf8").trimEnd().split(/\r?\n/u);
  const rows = lines.map((line) => {
    const columns = line.split("\t");
    expect(columns, `three columns for ${line}`).toHaveLength(3);
    return {
      id: columns[0] ?? "",
      status: columns[1] ?? "",
      evidence: columns[2] ?? "",
    };
  });
  return { header, rows };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== "string") throw new Error(message);
  return value;
}

function discover(args: readonly string[]): string {
  return execFileSync("pnpm", ["exec", ...args], {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: DISCOVERY_BUFFER,
  });
}

function toRepositoryPath(absolutePath: string): string {
  return relative(repositoryRoot, absolutePath).replaceAll("\\", "/");
}

function collectedVitestIdentities(): string[] {
  const report: unknown = JSON.parse(discover(["vitest", "list", "--json"]));
  if (!Array.isArray(report)) throw new Error("Unexpected vitest list output");
  return report.map((entry) => {
    if (!isRecord(entry)) throw new Error("Invalid vitest list entry");
    const name = requireString(entry.name, "Invalid vitest list name");
    const file = requireString(entry.file, "Invalid vitest list file");
    return `${toRepositoryPath(file)} > ${name.split(" > ").at(-1) ?? name}`;
  });
}

function collectedPlaywrightIdentities(): string[] {
  const report: unknown = JSON.parse(
    discover(["playwright", "test", "--list", "--reporter=json"]),
  );
  if (!isRecord(report) || !Array.isArray(report.suites)) {
    throw new Error("Unexpected playwright list output");
  }
  const identities: string[] = [];
  const walk = (node: unknown): void => {
    if (!isRecord(node)) return;
    if (Array.isArray(node.specs)) {
      for (const spec of node.specs) {
        if (!isRecord(spec) || !Array.isArray(spec.tests)) continue;
        const runnable = spec.tests.some(
          (entry) => isRecord(entry) && entry.expectedStatus !== "skipped",
        );
        if (!runnable) continue;
        const file = requireString(spec.file, "Invalid playwright spec file");
        const title = requireString(spec.title, "Invalid playwright spec title");
        identities.push(`testing/e2e/${file} > ${title}`);
      }
    }
    if (Array.isArray(node.suites)) for (const child of node.suites) walk(child);
  };
  for (const suite of report.suites) walk(suite);
  return identities;
}

function collectedTestIdentities(): Set<string> {
  return new Set([...collectedVitestIdentities(), ...collectedPlaywrightIdentities()]);
}

describe("implementation evidence", () => {
  test("evidence ledger covers every task requirement and non-goal exactly once", () => {
    const { header, rows } = readLedger();
    expect(header).toBe("id\tstatus\tevidence");
    expect(rows).toHaveLength(61);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
    expect(rows.map(({ id }) => id).sort()).toEqual([...EXPECTED_IDS].sort());

    for (const row of rows) {
      expect(row.status, row.id).toBe(row.id.startsWith("NG-") ? "respected" : "pass");
      expect(row.evidence, row.id).toMatch(EVIDENCE_GRAMMAR);
    }
  });

  test("every evidence row names a runner-collected locus", () => {
    const identities = collectedTestIdentities();
    for (const row of readLedger().rows) {
      if (row.evidence.startsWith("test:")) {
        expect(identities, row.id).toContain(row.evidence.slice("test:".length));
        continue;
      }
      if (row.evidence.startsWith("command:")) {
        expect(MAINTAINED_COMMANDS, row.id).toContain(row.evidence.slice("command:".length));
        continue;
      }

      const match = /^path:(.+):([1-9]\d*)$/u.exec(row.evidence);
      expect(match, row.id).not.toBeNull();
      const repositoryPath = match?.[1] ?? "";
      const line = Number(match?.[2] ?? 0);
      expect(isAbsolute(repositoryPath), row.id).toBe(false);
      const absolutePath = resolve(repositoryRoot, repositoryPath);
      const containedPath = relative(repositoryRoot, absolutePath);
      expect(containedPath === "" || (!containedPath.startsWith("..") && !isAbsolute(containedPath)), row.id)
        .toBe(true);
      expect(statSync(absolutePath).isFile(), row.id).toBe(true);
      expect(line, row.id).toBeLessThanOrEqual(readFileSync(absolutePath, "utf8").split(/\r?\n/u).length);
    }
  }, DISCOVERY_TIMEOUT);
});
