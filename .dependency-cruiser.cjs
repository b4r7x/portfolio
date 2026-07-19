module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: { path: "^src" },
      to: { circular: true },
    },
    {
      name: "no-unresolvable",
      severity: "error",
      from: { path: "^src" },
      to: { couldNotResolve: true },
    },
    {
      name: "no-orphans",
      severity: "error",
      from: {
        orphan: true,
        pathNot: "(^src/bootstrap\\.ts$|\\.d\\.ts$)",
      },
      to: {},
    },
    {
      name: "shared-is-foundation",
      severity: "error",
      from: { path: "^src/shared/" },
      to: { path: "^src/(app|cases|scene)/|^src/bootstrap\\.ts$" },
    },
    {
      name: "cases-is-isolated",
      severity: "error",
      from: { path: "^src/cases/" },
      to: { path: "^src/(app|scene)/|^src/bootstrap\\.ts$" },
    },
    {
      name: "scene-is-isolated",
      severity: "error",
      from: { path: "^src/scene/" },
      to: { path: "^src/(app|cases)/|^src/bootstrap\\.ts$" },
    },
    {
      name: "app-does-not-own-bootstrap",
      severity: "error",
      from: { path: "^src/app/" },
      to: { path: "^src/bootstrap\\.ts$" },
    },
    {
      name: "app-does-not-reach-scene",
      severity: "error",
      from: { path: "^src/app/" },
      to: { path: "^src/scene/" },
    },
    {
      name: "app-into-cases-only-routing",
      severity: "error",
      from: { path: "^src/app/" },
      to: {
        path: "^src/cases/",
        pathNot: "^src/cases/routing\\.ts$",
      },
    },
  ],
  options: {
    tsConfig: { fileName: "tsconfig.app.json" },
    tsPreCompilationDeps: true,
    doNotFollow: { path: "node_modules" },
    includeOnly: { path: "^src" },
  },
};
