const domains = ["app", "audio", "cases", "scene"];
const runtime = { path: "^src/", pathNot: "\\.test\\.ts$" };
const worker = "^src/scene/scenery\\.worker\\.ts$";
const preparation = "^src/scene/preparation\\.ts$";
const cover = "^src/app/cover\\.ts$";
const entries = ["^src/bootstrap\\.ts$", worker, cover];

module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: { path: "^src/" },
      to: { circular: true },
    },
    {
      name: "no-unresolvable",
      severity: "error",
      from: { path: "^src/" },
      to: { couldNotResolve: true },
    },
    {
      // A test or a disconnected group of files must not keep dead modules alive.
      // Worker URLs are checked separately in the structure suite.
      name: "no-orphans",
      severity: "error",
      from: { path: entries },
      to: {
        path: "^src/.*\\.ts$",
        pathNot: [...entries, "\\.(?:d|test)\\.ts$"],
        reachable: false,
      },
    },
    {
      name: "production-stays-in-src",
      severity: "error",
      from: runtime,
      to: { dependencyTypes: ["local", "localmodule"], pathNot: "^src/" },
    },
    {
      name: "no-test-imports",
      severity: "error",
      from: runtime,
      to: { path: "\\.test\\.ts$" },
    },
    {
      name: "styles-use-the-manifest",
      severity: "error",
      from: runtime,
      to: { path: "\\.css$" },
    },
    {
      name: "bootstrap-is-root",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "^src/bootstrap\\.ts$" },
    },
    {
      name: "shared-is-foundation",
      severity: "error",
      from: { path: "^src/shared/" },
      to: { path: "^src/", pathNot: "^src/shared/" },
    },
    ...domains.map((domain) => ({
      name: `${domain}-is-isolated`,
      severity: "error",
      from: { path: `^src/${domain}/` },
      to: { path: "^src/", pathNot: `^src/(${domain}|shared)/` },
    })),
    {
      // Vite inlines this script before the application can load.
      name: "standalone-cover",
      severity: "error",
      from: { path: cover },
      to: { dependencyTypesNot: ["type-only", "type-import"] },
    },
    {
      name: "cover-is-a-separate-entry",
      severity: "error",
      from: runtime,
      to: { path: cover },
    },
    {
      name: "worker-is-a-separate-entry",
      severity: "error",
      from: runtime,
      to: { path: "\\.worker\\.ts$" },
    },
    {
      // The URL edge from preparation to the worker closes any such cycle.
      name: "worker-cannot-reach-launcher",
      severity: "error",
      from: { path: worker },
      to: { path: preparation, reachable: true },
    },
    {
      name: "lazy-graphics",
      severity: "error",
      from: { path: "^src/", pathNot: [worker, "\\.test\\.ts$"] },
      to: {
        path: "^src/scene/(renderer|geometry/landscape)\\.ts$",
        dependencyTypesNot: ["type-only", "type-import"],
        dynamic: false,
      },
    },
  ],
  options: {
    tsConfig: { fileName: "tsconfig.app.json" },
    tsPreCompilationDeps: true,
    doNotFollow: { path: "node_modules" },
  },
};
