import { readFileSync, readdirSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, test } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const ledgerPath = resolve(repositoryRoot, "tests/tooling/implementation-evidence.tsv");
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
const EVIDENCE_GRAMMAR = /^(?:command|test):\S(?:.*\S)?$|^path:.+:[1-9]\d*$/u;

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

function maintainedTestFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return maintainedTestFiles(path);
    return entry.isFile() && (entry.name.endsWith(".test.ts") || entry.name.endsWith(".spec.ts"))
      ? [path]
      : [];
  });
}

function declaredTestNames(): Set<string> {
  const names = new Set<string>();
  for (const root of [resolve(repositoryRoot, "src"), resolve(repositoryRoot, "tests")]) {
    for (const path of maintainedTestFiles(root)) {
      const file = ts.createSourceFile(
        path,
        readFileSync(path, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS,
      );
      const visit = (node: ts.Node): void => {
        if (
          ts.isCallExpression(node)
          && ts.isIdentifier(node.expression)
          && (node.expression.text === "test" || node.expression.text === "it")
        ) {
          const name = node.arguments[0];
          if (name !== undefined && (ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name))) {
            names.add(name.text);
          }
        }
        node.forEachChild(visit);
      };
      file.forEachChild(visit);
    }
  }
  return names;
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

  test("every evidence row names a reproducible locus", () => {
    const testNames = declaredTestNames();
    for (const row of readLedger().rows) {
      if (row.evidence.startsWith("test:")) {
        expect(testNames, row.id).toContain(row.evidence.slice("test:".length));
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
  });
});
