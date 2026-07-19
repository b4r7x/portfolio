# Case data: per-project copy fields + agent-skills cluster map (Wave 1b)

Data and assets for elevation proposals #2 and #9b. Wave 1 landed the fields
and the asset; the Wave 2 renders (lane W2a) have since consumed them — the
why line and per-project headings populate from these fields, and `chart` has
its own render branch (the interim mark-path guard is gone).

## New optional fields on `Project` (`src/shared/projects.ts`)

- `why?: string` — one mono line in diff-add grammar for the case hero, under
  the intro. Every line is mined from that project's own repo; the source is
  cited in a comment at each entry:
  - diffgazer — README "Why" section ("Solo devs rarely get their code
    reviewed. Privacy, fear of judgment, or just nobody around.")
  - tiny-spec — README "The idea" ("Most AI coding tokens go to reasoning and
    handoff churn, not to the mechanical parts of implementation.")
  - agent-skills — audit-toolkit/SKILL.md overview ("It does NOT load every
    skill — that would blow the context window. … pick the one that fits.")
  - nuke-skills — README design-bet sentence ("a cheap model following a
    strict protocol … beats an expensive model working from intuition.")
- `systemHeading?: string` / `decisionsHeading?: string` — per-project titles
  for the `@@ system @@` / `@@ decisions @@` sections, replacing the shared
  "How it moves." / "Why it is shaped this way." currently hardcoded in
  index.html (h3 in each section). Eyebrows and hunk labels stay shared grammar.

Wave 2 render contract: populate the existing h3s from these fields (fallback
to the current hardcoded strings while a field is absent), and add one
`<p>`-level mono line for `why` inside `.case-view__heading` (M1 mono role).

## Media kind `chart` + public/agent-skills-cluster-map.svg

The agent-skills media entry no longer shows the nuke-skills trefoil with a
constellation alt (stale/false content). It is now:

- `kind: "chart"`, `src: agent-skills-cluster-map.svg`, caption
  "Cluster map / 31 skills, 6 categories / drawn from the repo index".
- The SVG is generated from `constellation-data.ts` + `constellation-geometry.ts`
  (the same modules fig. 01 runs on): 31 named nodes, 6 labeled clusters,
  react-senior-guide hub-and-spoke, the three audit-pipeline disks, monochrome
  white on `#050505`, system mono stack. Name-label positions reuse the
  geometry module's overlap-solved FIELD layout. Regenerate by loading those
  two modules (e.g. vite `ssrLoadModule`) and re-emitting markers + labels;
  counts and the footer line are computed from the data so they cannot drift.
- A real session GIF can replace it later through the data entry alone.

## Wave 2 renderer requirement for `chart` (exact)

`case-controller.ts` `renderMedia` currently routes `chart` through the mark
branch (one-line interim guard at the `media.kind === "mark"` check — the
branch only needs `src`/`alt`). Wave 2 must:

1. Give `chart` its own branch and frame class (non-square, chart is ~1:1
   here but must not inherit the mark's forced square `min(64vw, 44rem)`
   sizing decision unreviewed), keeping the cold-build contract: `img.src`
   is assigned inside `mediaWarmup`, never at pre-build.
2. Resolve the hunk label at the `dataset.hunkLabel === "demo"` site to
   `"chart"` (it currently falls through to `"mark"`).
3. Keep `mountDevelop` on the wrapped image (same as mark) so the develop
   shader applies.
4. Remove the interim guard.
