#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

function list(...args) {
  const result = spawnSync("pnpm", ["exec", ...args], { cwd: root, encoding: "utf8" });
  if (result.error) throw result.error;
  const report = result.stdout.trim() ? JSON.parse(result.stdout) : undefined;
  if (result.status !== 0 || !report) {
    const errors = report?.errors?.map(({ message }) => message).join("\n");
    throw new Error(errors || result.stderr || `Failed to list tests with ${args[0]}`);
  }
  return report;
}

function checkDiscovery(runner, suffix, files) {
  const onDisk = new Set(globSync([`src/**/*${suffix}`, `testing/**/*${suffix}`], { cwd: root }));
  const discovered = new Set(files.map((file) => relative(root, file)));
  const missing = [...onDisk].filter((file) => !discovered.has(file));
  const extra = [...discovered].filter((file) => !onDisk.has(file));

  for (const file of missing.sort()) console.error(`${runner} missed ${file}`);
  for (const file of extra.sort()) console.error(`${runner} unexpectedly collected ${file}`);
  if (missing.length || extra.length) process.exitCode = 1;
  else console.log(`${runner} discovered all ${onDisk.size} ${suffix} files`);
}

const unit = list("vitest", "list", "--filesOnly", "--json");
checkDiscovery("Vitest", ".test.ts", unit.map(({ file }) => resolve(root, file)));

const e2e = list("playwright", "test", "--list", "--reporter=json");
checkDiscovery("Playwright", ".spec.ts", e2e.suites.map(({ file }) => resolve(e2e.config.rootDir, file)));
