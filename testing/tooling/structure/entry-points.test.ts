import { existsSync, globSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

type Edge = { from: string; to: string };

function workerPath(node: ts.NewExpression): string | undefined {
  const [url, options] = node.arguments ?? [];
  if (!url || !ts.isNewExpression(url) || !ts.isIdentifier(url.expression) || url.expression.text !== "URL") return;
  const [path, base] = url.arguments ?? [];
  if (!path || !ts.isStringLiteralLike(path) || posix.isAbsolute(path.text)) return;
  if (!base || !ts.isPropertyAccessExpression(base)) return;
  if (!ts.isMetaProperty(base.expression) || base.expression.keywordToken !== ts.SyntaxKind.ImportKeyword
    || base.name.text !== "url") return;
  if (!options || !ts.isObjectLiteralExpression(options)) return;
  const moduleWorker = options.properties.some((property) =>
    ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name))
    && property.name.text === "type"
    && ts.isStringLiteralLike(property.initializer) && property.initializer.text === "module",
  );
  return moduleWorker ? path.text : undefined;
}

// The static dependency graph misses computed imports and Vite's worker URLs.
function entryPoints() {
  const workers: Edge[] = [];
  const lazy: Edge[] = [];
  const barrels: string[] = [];
  for (const source of globSync("src/**/*.ts")) {
    if (/\.(?:test|d)\.ts$/u.test(source)) continue;
    const from = source.replaceAll("\\", "/");
    const file = ts.createSourceFile(from, readFileSync(from, "utf8"), ts.ScriptTarget.Latest);
    const statements = file.statements;
    if (statements.some(ts.isExportDeclaration)
      && statements.every((statement) => ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement))) {
      barrels.push(from);
    }

    function visit(node: ts.Node) {
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const [path] = node.arguments;
        if (!path || !ts.isStringLiteralLike(path)) throw new Error(`Computed import in ${from}`);
        if (path.text.startsWith(".")) lazy.push({ from, to: posix.join(posix.dirname(from), path.text) });
      }
      if (ts.isNewExpression(node)) {
        const name = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
        if (ts.isIdentifier(name) && (name.text === "Worker" || name.text === "SharedWorker")) {
          const path = workerPath(node);
          if (!path) throw new Error(`Expected a static module worker URL in ${from}`);
          workers.push({ from, to: posix.join(posix.dirname(from), path) });
        }
      }
      node.forEachChild(visit);
    }
    file.forEachChild(visit);
  }
  return { workers, lazy, barrels };
}

describe("production entry points", () => {
  const { workers, lazy, barrels } = entryPoints();

  it("launches the scene worker from preparation", () => {
    const to = "src/scene/scenery.worker.ts";
    expect(workers).toEqual([{ from: "src/scene/preparation.ts", to }]);
    expect(existsSync(to)).toBe(true);
  });

  it("defers rendering and main-thread geometry generation", () => {
    expect(lazy).toContainEqual({ from: "src/bootstrap/graphics.ts", to: "src/scene/renderer" });
    expect(lazy).toContainEqual({ from: "src/scene/preparation.ts", to: "src/scene/geometry/landscape" });
  });

  it("imports concrete modules without forwarding barrels", () => {
    expect(barrels).toEqual([]);
  });
});
