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

The [six MP3s](docs/audio.md#recordings) in `public/audio/` ship with the site. The player
requests them only after Play and offers Retry if one fails to load. Keep masters and
stems out of Git.

## Check and build

Install Playwright’s Chromium once. Leave port 4173 free for the browser tests.

```sh
pnpm exec playwright install chromium
pnpm test
pnpm build
pnpm preview
```

`pnpm test` checks test discovery and types, then runs Vitest and Playwright.
`pnpm build` runs `pnpm check` for types and architecture before writing `dist/`.
`pnpm preview` serves that build locally.

## Deploy

A push to `main` runs the [Pages workflow](.github/workflows/pages.yml), which builds
`dist/` and publishes it to GitHub Pages. The workflow does not run the browser tests,
so run `pnpm test` first.

The host has to answer `Range` requests with `206 Partial Content`. Without them Chrome
cannot seek the music. Cloudflare's static assets always return the whole file.

## Maintainer guides

- [Architecture](docs/architecture.md) maps state and events to the modules that own them.
- [Rendering](docs/rendering.md) covers scene IDs, the geometry worker, GPU passes and recovery.
- [Audio](docs/audio.md) covers recording preparation, playback and music-driven motion.
- [Verification](docs/verification.md) covers focused checks, visual comparisons and the separate 120 Hz benchmark.
