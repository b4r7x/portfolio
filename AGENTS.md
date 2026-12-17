# Portfolio contributor guide

Use pnpm and strict TypeScript. Read [Architecture](docs/architecture.md) before changing
ownership, imports, startup or navigation. [README](README.md) covers local setup.

## Place changes with their owner

- `src/bootstrap.ts` creates and disposes the application. Only bootstrap code connects
  domains. Pass values or callbacks across those boundaries.
- `app` owns the page, Index and Work. `cases` owns the reader and exhibits. `audio` owns
  playback and analysis. `scene` owns geometry and rendering. Each may import its own
  modules and `shared`. This includes types and dynamic imports. Keep `shared` independent.
- Add a shared contract only for two or more real domain consumers. Record its purpose
  and update the [path rules](testing/tooling/structure/path-conventions.test.ts).
- Name files and folders in kebab-case. Import concrete files. The structure checks reject
  barrels and generic folders such as `utils`, `helpers` and `components`. Keep types and
  constants by their owner.
- Separate file moves from changes in behaviour. Split at a change of responsibility.
  Use comments for timing, physics, layout constraints and cleanup decisions.

## Preserve behaviour

- Drive recurring animation from `src/bootstrap/entrance.ts` and `src/bootstrap/frame.ts`.
  Register acquired resources with their owner immediately. Cancel pending work on disposal.
- Keep the static links in `index.html` usable on startup failure. Check focus, `inert`,
  scroll locks and Back/Forward when changing navigation.
- Keep the loader stylesheet first and the application cascade in [styles.css](src/styles.css).
  Import CSS there, never in TypeScript. Check layout in both themes and with reduced motion.
- Treat the source atlas and `scanSurface` text as artwork. Follow [Rendering](docs/rendering.md)
  for graphics changes. Keep [masters and stems](docs/audio.md) out of Git and defer MP3
  and analysis requests until Play.

## Verify the change

Colocate `*.test.ts` with its module. Put repository checks in `testing/tooling/` and
Playwright `*.spec.ts` in `testing/e2e/`. Test observable behaviour and use accessible
locators for controls. When a cited line changes, verify the [source references](testing/tooling/source-anchor-integrity.test.ts)
and preserve the revision on archived examples.

Run `pnpm check`, relevant tests and `git diff --check`. Before integration, run
`pnpm test`, `pnpm build` and the [verification procedure](docs/verification.md).
Run `pnpm test:perf` after rendering, scrolling or audio changes and before integration.
Report any skips or unmet hardware requirements.
