# Verification

Follow the [local setup](../README.md#run-locally). Run commands from the repository root. Install Chromium once with `pnpm exec playwright install chromium`.

## Fast checks

| Command | What it checks |
| --- | --- |
| `pnpm check` | TypeScript, then `pnpm check:structure` for dependency direction, cycles, unused code, paths and entry points |
| `pnpm check:test-discovery` | Both runners discover the test files on disk |
| `pnpm test:unit` | Behaviour, CSS order, fonts, source references, media and audio analysis |
| `git diff --check` | Whitespace errors in the working diff |

To focus on the reader, run `pnpm exec vitest run src/cases`.

## Browser and build checks

`pnpm test` runs discovery, TypeScript, Vitest and Playwright. [Playwright](../playwright.config.ts) builds `dist-e2e/` and needs port 4173 free. Stop any manual preview first. The graphics suite requires WebGL2 and `WEBGL_lose_context`.

Run `pnpm test:e2e` for [browser tests](../testing/e2e/) alone or `pnpm exec playwright test testing/e2e/navigation.spec.ts` for one suite. Coverage includes history, focus, scroll locks, reader boundaries, catalogues, gestures, phone rotation and reduced motion. Failure cases include missing scripts, delayed fonts, worker failure, graphics fallbacks and context recovery.

- [Compact layout](../testing/e2e/compact.spec.ts) checks for clipped, overlapping or blocked tap targets at 296 × 418 with reduced motion. It reopens SPECDIVIDE from Work, opens nuke-skills via Index and advances a chapter in the reader.
- [First paint](../testing/e2e/graphics.spec.ts) simulates a one-second frame stall as the loader reaches 100%. It checks that the completed meter stays visible before fading and that the cover gradually reveals a rendered scene.

`pnpm build` runs `pnpm check` before writing `dist/`. Check both audio configurations.

- In a clean copy without `public/audio/*.mp3`, run `pnpm build` then `pnpm preview`. Check that Play offers Retry and navigation still works. Playwright also tests consent and Retry with a simulated 404.
- With [six local exports](audio.md#local-recordings), run `pnpm test` and check for skips. The playlist test needs all six tracks. The scrubline playback test needs `baby.mp3`. Rebuild and preview for the manual review. Keep builds containing recordings local.

## Manual visual and audio review

Compare the reference and candidate production builds using the same browser, GPU, viewport, device pixel ratio (DPR) and input device. Test light and dark with normal and reduced motion, setting the preference **before loading**. Capture settled views and transitions. Replay identical input at the same animation time for particle comparisons. Watch for jumps or flicker at normal speed.

| Layout | Viewports in CSS pixels |
| --- | --- |
| Compact | 296 × 418, 418 × 296, 320 × 477 |
| Phone | 360 × 800, 390 × 844, 430 × 932, 477 × 900, 478 × 900 |
| Tablet and landscape | 768 × 1024, 844 × 390, 1024 × 768 |
| Desktop | 1280 × 720, 1440 × 900, 1728 × 1117, 1920 × 1080, 2560 × 1440 |

At each compact size, check that About shows the full skills list from primary through graphics. Check that the **Light** or **Dark** text button names the next theme. Switch with Space and Enter. Focus should stay on the button, Tab should reach Index and a reload should preserve the chosen theme.

Resize around `calc(576px + 52.5svh)` width and 500 px landscape height. Rotate mid-transition and mid-chapter. Check for clipping, overlap and lost position.

1. Follow the loader moon into the first stag frame. Scroll both ways through About, Form, Work and Contact. Check Glyphs, Points, Wire and Solid, all six previews and both directions of the stag–wolf patch. Inspect pointer colour separation, text tears and the theme transition.
2. Interrupt an Index preview. In Work, drag a figure to turn it, then tap or briefly press Space to open it. On a project link, use Left and Right to move focus with selection, Enter to open and Escape to return. Visit every project via Work, Index and [direct URL](architecture.md#following-a-project-link). Check focus and scroll locks with Back and Forward.
3. Scroll slowly across chapter boundaries, then reverse quickly. Inspect text decoding, film, diagram and dial alignment. In both skills catalogues, choose entries manually without advancing the page.
4. On a fresh load, navigate and change theme. Music must stay silent with no MP3 or track analysis requests until Play. Then check compact and expanded playback, track changes, seeking, mute, volume restoration, navigation and playlist wraparound. Reduced motion should suppress the scene’s response to music.

## 120 Hz benchmark

Run `pnpm test:perf` after rendering, scrolling or audio changes and before integration. Use the local recordings, **hardware WebGL2** and a display delivering 120 Hz. Stop other GPU workloads and screen recording. The command rebuilds `dist/`. The [runner](../testing/performance.mjs) starts a local preview and launches Chromium with ANGLE Metal. It rejects software and unknown renderers and requires complete geometry from the worker.

To compare an already served reference build, pass its exact local URL to
`node testing/performance.mjs`, including the base path if the reference lives
in a subdirectory. Use identical hardware and browser settings. Save both console
logs, including failures.

Both themes run at 1440 × 900, DPR 2, with motion enabled. Each of nine scenarios gets a warm-up (trial 0) and three measured trials. They cover scrolling down and up, Index entry, fast reading, return and reopen, theme switching, seeking while scrolling with music, resizing and interrupted Work previews.

| Per sample | Required result |
| --- | --- |
| Animation frame intervals | At least 180 |
| Median interval | 7.5–9.2 ms |
| 95th percentile | ≤ 12 ms |
| Longest interval | ≤ 20 ms |

Warm-up must meet the interval count, median and continuous drawing checks. Each of the 27 measured trials per theme must also meet both upper limits. Each scroll direction must cover all eleven scenes.

## Before integration

Complete the fast checks, browser suite, both audio builds, visual review and 120 Hz run on the same revision.

- Review first draw, readiness, worker delivery time, long tasks and [context recovery](rendering.md#recovery-and-verification) separately from frame budgets. Trace a cold load to distinguish geometry generation from shader compilation.
- Outside the benchmark, count WebGL creations minus deletions per context and take a heap snapshot after warm-up. Repeat the same project open, close and resize sequence. Compare again after garbage collection. Investigate sustained growth in buffers, textures, framebuffers, programs or vertex arrays.
- Compare raw and gzip JS and CSS sizes. Record revisions, browser, GPU, check results, skipped tests, captures and unresolved differences alongside the benchmark logs.
