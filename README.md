# Bartek Wojtczak’s portfolio

Scroll from the stag at the lake through About, Form, Work and Contact. Open **Index** to
jump to a section or read one of six case studies. The page and reader use HTML. A WebGL2
canvas draws eleven scenes, and a single music player stays mounted as you navigate.

## Run locally

Use Node.js `^22.17.0 || ^24.0.0 || >=26.0.0` and pnpm `10.12.4`, as specified in
[package.json](package.json).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the root URL printed by Vite. Try `/#work` for the gallery or `/?project=diffgazer`
for a direct link to the reader. Section links, project URLs and media paths use the
site root.

**Music is optional for development and builds.** A clean checkout contains waveform
previews and analysis. For playback, put the [six local MP3s](docs/audio.md#local-recordings)
in `public/audio/`. The player waits for Play and offers Retry if a recording is missing.
Git ignores the MP3s, but Vite copies them into build output when present. Keep those
builds local.

## Check and build

Install Playwright’s Chromium once. Leave port 4173 free for the browser tests.

```sh
pnpm exec playwright install chromium
pnpm test
pnpm build
pnpm preview
```

`pnpm test` checks test discovery and types, then runs Vitest and Playwright. Playback
tests skip when their recordings are missing. `pnpm build` runs `pnpm check` for types and
architecture before writing `dist/`. `pnpm preview` serves that build locally.

## Maintainer guides

- [Architecture](docs/architecture.md) maps state and events to the modules that own them.
- [Rendering](docs/rendering.md) covers scene IDs, the geometry worker, GPU passes and recovery.
- [Audio](docs/audio.md) covers recording preparation, playback and music-driven motion.
- [Verification](docs/verification.md) covers focused checks, visual comparisons and the separate 120 Hz benchmark.
