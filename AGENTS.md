# portfolio-web — agent guide

Framework-free Vite 7 / strict TypeScript 5.8 SPA: Three.js scene, GSAP/Lenis motion, plain CSS,
Vitest unit tests, Playwright E2E. Runtime domains flow `shared -> app | cases | scene ->
bootstrap`; `src/bootstrap.ts` is the sole composition root. `docs/architecture.md` is the
AUTHORITATIVE ownership contract — its import matrix, path census, shared allowlist and decision
tables are validated mechanically by the suites under `testing/tooling/`. Read it before any
structural change; this file is only the summary.

## Dependency rules

| From | May import |
| --- | --- |
| bootstrap | app, cases, scene, shared |
| app, cases, scene | shared only — never each other, never bootstrap |
| shared | external packages and platform APIs only — never a domain |

- app reaches case behavior only through documented shared seams (e.g.
  `src/shared/case-route.ts`), never by importing `src/cases/*`.
- The shared tier is CLOSED at nine runtime modules. A tenth requires a stable named contract
  with two real domain consumers, and the allowlist must change in BOTH places in the same
  commit: the "Shared runtime allowlist" table in `docs/architecture.md` and
  `SHARED_RUNTIME_FILES` in `testing/tooling/structure/fixture.ts`.
- Enforced by dependency-cruiser and `testing/tooling/structure/dependency-direction.test.ts`.

## File placement

- kebab-case for every file and folder; dot suffixes only for `.test`, `.spec`, `.config`, `.d`.
  Allowed `src/` roots: `app`, `bootstrap`, `cases`, `scene`, `shared`, `types`; allowed root
  files: `bootstrap.ts`, `styles.css`.
- Folder context supplies names — no path-echo basenames (`cases/routing.ts`, never
  `cases/case-routing.ts`).
- A slice-local folder needs at least three cohesive runtime modules; the sibling `<folder>.ts`
  facade counts as one.
- NEVER: internal `index.ts` barrels, forwarding/re-export facades, `utils`/`helpers`/`common`/
  `misc`/`shared` basenames, `libs/` or `components/` directories. All mechanically rejected by
  `testing/tooling/structure/path-conventions.test.ts`.
- No size-driven splits. Split only at a genuine second responsibility, pure move first; the
  three facades (`CaseController`, `Experience`, `ThreadOrganism`) keep route/renderer/GPU
  authority.
- Types and constants live with their runtime owner unless a genuine shared contract exists.
  Import concrete files directly.

## CSS discipline

- `src/styles.css` is a thin ORDERED manifest of exactly nine `@import` lines and nothing else.
  Domain facades forward to owner-named leaves; `@import` order IS the cascade — never reorder
  casually.
- `testing/tooling/css-integrity.test.ts` pins the manifest, the flattened segment order, and a
  SHA-256 digest of the flattened graph. ANY css byte change fails it.
- Protocol: pure move first (zero byte/order change, digest stays green); for an intentional
  change, prove it visually with targeted Playwright specs BEFORE rebaselining the digest.
  Never mix a pure move with a behavior change in one commit.
- No cascade layers, no `!important` escalation, no specificity bumps to dodge ownership.

## Tests

- Unit tests colocate: `foo.ts` -> `foo.test.ts` beside it. Repository-level E2E and tooling
  contracts live under `testing/` (`testing/e2e/*.spec.ts`, `testing/tooling/`); never a root
  `tests/`.
- Test behavior, not implementation: user-visible outcomes, role/text locators, no fixed waits
  or internal sentinels.
- A shared test helper needs at least three callers with a stable observable contract;
  otherwise keep setup local.

## Mechanical mirrors — update in the SAME change

Adding, moving, renaming or deleting any file under `src/` or `testing/` breaks one or more of
these pinned inventories. Update each affected one atomically with the change:

| Mirror | Validated by |
| --- | --- |
| Maintained-paths census (sorted) in `docs/architecture.md` | `testing/tooling/architecture-document.test.ts` |
| Unit-suite allowlists (`phaseFiveSuiteFloor`, `laterSuiteAllowlist`) | `testing/tooling/suite-inventory.test.ts` |
| Runner discovery vs inventories (unit and e2e) | `testing/tooling/check-test-discovery.mjs` via `pnpm run check:test-discovery` |
| Source anchors (`locus` + `sourceMarker`) in `src/shared/projects/*.ts` when a recorded marker line shifts | `testing/tooling/source-anchor-integrity.test.ts` |
| Evidence identities in `testing/tooling/implementation-evidence.tsv` when a cited test file, title or path:line changes | `testing/tooling/spec-coverage.test.ts` |
| CSS digest and segment order | `testing/tooling/css-integrity.test.ts` |
| Shared runtime allowlist (doc table + fixture constant) | `testing/tooling/structure/path-conventions.test.ts` |

New `.test.ts` files must be added to `laterSuiteAllowlist`; new e2e specs enter through the
architecture census. The census covers `src/` and `testing/` only — root files like this one
stay out of it.

## Gates — run before calling work done

- `pnpm check` (tsc project builds + structure)
- `pnpm run check:structure` (dependency-cruiser + knip + structure suites)
- `pnpm run check:test-discovery`
- Focused `pnpm exec vitest run <touched suites>`
- `pnpm build` when CSS or config changed
- `git diff --check`
- Release-level changes: full `pnpm test` (unit + Playwright) plus the relevant e2e groups.

## Comments and house style

- Comments state design constraints and cascade/lifecycle rationale the code cannot express.
  The repo's long dated rationale comments are intentional — keep that style for decisions of
  that weight.
- Never write narration of obvious code, change provenance ("moved from X", "per F-123"), or
  reviewer-directed justification. Delete dead code completely — no commented-out remnants.

## Toolchain

Node `^22.17.0 || ^24.0.0 || >=26.0.0`; package manager `pnpm@10.12.4` (always pnpm, never
npm/yarn). Dependency versions are pinned deliberately — TypeScript ^5.8.3, Vite ^7.0.3,
Three ^0.178.0, Playwright 1.60.0, Vitest ^4.1.10; upgrades are separate tracked migrations
per the "Dependency upgrades" section of `docs/architecture.md`.
