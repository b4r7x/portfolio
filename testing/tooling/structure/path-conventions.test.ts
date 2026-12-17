import { globSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

const roots = new Set(["app", "audio", "bootstrap", "cases", "fonts", "scene", "shared", "types"]);
const shared = new Set([
  "cipher.ts",
  "deterministic-random.ts",
  "lettering.ts",
  "lifetime.ts",
  "page-scroll.ts",
  "project-url.ts",
  "projects.ts",
  "scene-stops.ts",
  "text-motion.ts",
]);
const generic = new Set(["common", "helpers", "misc", "utils"]);
const kebabCase = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

function pathProblem(path: string): string | undefined {
  const [base, ...parts] = path.split("/");
  const file = parts.pop() ?? "";
  const [name, ...suffix] = file.split(".");
  if (!kebabCase.test(name) || !/^(?:(?:config|d|spec|test|worker)\.)?[a-z0-9]+$/u.test(suffix.join("."))) {
    return "non-kebab file";
  }
  if (parts.some((part) => !kebabCase.test(part))) return "non-kebab folder";
  if (parts.some((part) => generic.has(part) || part === "components" || part === "libs")) {
    return "generic folder";
  }
  if (generic.has(name) || name === "shared") return "generic filename";
  if (file === "index.ts") return "internal barrel";
  if (base !== "src") return;

  const [domain] = parts;
  if (!domain) {
    if (file !== "bootstrap.ts" && file !== "styles.css") return "unknown root file";
    return;
  }
  if (!roots.has(domain)) return "unknown source domain";
  if (domain === "fonts") {
    if (!/\.(?:woff2|txt)$/u.test(file)) return "unexpected font asset";
    return;
  }
  if (domain === "types") {
    if (!file.endsWith(".d.ts")) return "runtime module in declarations";
    return;
  }
  if (file.endsWith(".d.ts")) return "declaration outside types";
  if (file.endsWith(".worker.ts") && path !== "src/scene/scenery.worker.ts") return "unknown worker";
  if (!/\.(?:ts|css|bin|txt|b64)$/u.test(file)) return "unexpected source extension";
  if (file.endsWith(".spec.ts")) return "browser test outside testing";
  if (domain === "shared" && !file.endsWith(".test.ts")) {
    const contract = parts.length === 1 && shared.has(file);
    const project = parts.length === 2 && parts[1] === "projects" && suffix.join(".") === "ts";
    if (!contract && !project) return "unregistered shared module";
  }
}

function files(base: string) {
  return globSync(`${base}/**/*`).filter((path) => statSync(path).isFile()).map((path) => path.replaceAll("\\", "/"));
}

describe("file placement", () => {
  it.each(["src", "testing", "tools"])("keeps %s paths with their owners", (root) => {
    const problems = files(root).flatMap((path) => {
      const problem = pathProblem(path);
      return problem ? [`${path}: ${problem}`] : [];
    });
    expect(problems).toEqual([]);
  });

  it("keeps the approved shared contracts available at their public paths", () => {
    const paths = new Set(files("src/shared"));
    expect([...shared].filter((file) => !paths.has(`src/shared/${file}`))).toEqual([]);
  });

  it.each([
    ["src/app/index.ts", "internal barrel"],
    ["src/shared/extra.ts", "unregistered shared module"],
    ["src/shared/page-scroll/extra.ts", "unregistered shared module"],
    ["src/shared/projects/nested/extra.ts", "unregistered shared module"],
    ["src/feature/owner.ts", "unknown source domain"],
    ["src/entry.ts", "unknown root file"],
    ["src/fonts/owner.ts", "unexpected font asset"],
    ["src/types/owner.ts", "runtime module in declarations"],
    ["src/app/helpers/owner.ts", "generic folder"],
    ["src/app/utils.ts", "generic filename"],
    ["src/app/notKebab.ts", "non-kebab file"],
    ["src/app/BadFolder/owner.ts", "non-kebab folder"],
    ["src/audio/background.worker.ts", "unknown worker"],
  ])("rejects %s", (path, problem) => {
    expect(pathProblem(path)).toBe(problem);
  });
});
