# Portfolio architecture

[The document](../index.html) supplies the page, Index, project dialog, player and canvas.
[Bootstrap](../src/bootstrap.ts) creates their controllers once per visit. A route change
replaces the visible content while the renderer, transport and page clock stay alive.

## Dependency direction

Arrows show permitted dependencies within the application.

```mermaid
flowchart TD
    HTML["index.html"] --> B["bootstrap.ts and bootstrap/"]
    HTML --> Cover["app/cover.ts · inline"]
    B --> A["app/"]
    B --> C["cases/"]
    B --> M["audio/"]
    B --> S["scene/"]
    B --> H["shared/"]
    A --> H
    C --> H
    M --> H
    S --> H
```

Only bootstrap connects domains. Each domain can import its own files and `shared/`.
Shared modules can import one another. Keep the graph acyclic, including type-only and
dynamic imports. [Dependency rules](../.dependency-cruiser.cjs) and
[structure tests](../testing/tooling/structure/) check these boundaries.

## State owners

| State or action | Owner |
| --- | --- |
| Startup, controller lifetimes and teardown | [bootstrap.ts](../src/bootstrap.ts) |
| Animation scheduling and frame order | [entrance.ts](../src/bootstrap/entrance.ts) schedules each tick. [frame.ts](../src/bootstrap/frame.ts) coordinates the domains. |
| URL, browser history, focus and `inert` | [navigation.ts](../src/bootstrap/navigation.ts) acquires separate scroll locks for Index and the reader. |
| Window scrolling | [page-scroll.ts](../src/shared/page-scroll.ts) owns Lenis, the frame sample and lock tokens. |
| Page movement | [journey.ts](../src/app/journey.ts) maps [shared stops](../src/shared/scene-stops.ts) to sections. The renderer uses the same coordinates for Form, Work and the Contact patch. [travel.ts](../src/app/travel.ts) converts pixels and advances an animated move. |
| Visible section and Work selection | [sections.ts](../src/app/sections.ts) paints the page. [work.ts](../src/app/work.ts) resolves scroll, hover and keyboard previews. |
| Profile and text changes | The introduction, biography and skills live in the [document](../index.html). [Form](../src/app/form.ts) owns the four material passages. [Text transitions](../src/app/text-transition.ts) preserve visible ink across interruptions and coordinate the [glyph reveal](../src/shared/cipher.ts) shared with the reader. |
| Index and theme | [index-menu.ts](../src/app/index-menu.ts) tracks the preview. [theme.ts](../src/app/theme.ts) applies explicit changes after the document sets the initial theme. |
| Project, chapter and passage | [reader.ts](../src/cases/reader.ts) exposes read-only state and owns each exhibit. [catalogue.ts](../src/cases/catalogue.ts) remembers the selected skill per project. |
| Recording and playhead | [player.ts](../src/audio/player.ts) owns playback and delegates output level to [volume.ts](../src/audio/volume.ts). |
| Controls and music samples | [transport.ts](../src/audio/transport.ts) attaches controls. [motion.ts](../src/audio/motion.ts) interpolates the [analysis](../src/audio/analysis.ts) at the playhead. |
| Scene, camera and GPU resources | [choreography.ts](../src/scene/choreography.ts) chooses the blend. [camera.ts](../src/scene/camera.ts) frames it. [context.ts](../src/scene/gl/context.ts) owns each generation of [GPU resources](../src/scene/gl/resources.ts). |

## Following a project link

1. [Project URLs](../src/shared/project-url.ts) use `/?project=<slug>`. The
   [project list](../src/shared/projects.ts) sets display order. A [ProjectSlug](../src/shared/projects/model.ts)
   identifies a project even when its position changes. Unknown or repeated project parameters return to `/`.
   Section routes are `/`, `/#about`, `/#form`, `/#work` and `/#contact`.
   All routes request the root document. Vite uses `appType: "mpa"` to serve missing
   files as 404 responses. Preserve this behaviour on the eventual static host.
2. With motion enabled, [selection.ts](../src/app/selection.ts) measures the selected
   Index row during click capture. Navigation hides Index in the bubble phase. The next
   frame measures the destination after the page or reader has laid it out. Index
   rows fade in place. The heading and body decode at their final coordinates.
3. Opening a project from the page records the Work position and pushes one reader
   entry. Moving to another project replaces that entry. Back returns to Work with the
   selected project in view. Closing a direct link restores Work in place.
4. The reader scrolls inside `#case-view`. [chapters.ts](../src/cases/chapters.ts) maps
   its native range to `[0, 0.57, 1.78, 3, 4.46]` and back, preserving reading depth on
   resize. Each skill catalogue occupies one scroll step. The controls and
   [text layout](../src/cases/typography/layout.ts) still cover every entry.
5. The reader releases its exhibit on chapter change or close. Closing Index over the
   reader releases only the Index lock. The page can scroll again after the last lock
   is released.

## Frame data

The page clock samples scroll once per tick and caps elapsed time at 50 ms. Both
animated walks and direct selections preserve velocity for the record and gesture
effects. A resize resets velocity. All programmatic writes suppress the text tear.

Bootstrap samples the reader, updates the transport and advances text decoding. An open
Index supplies its preview directly. Otherwise bootstrap advances the page or reader,
measures the exhibit and sends a [SceneFrame](../src/scene/frame.ts) to the renderer.
The frame carries gestures and [music samples](audio.md#scene-response). The returned
`SceneProjection` positions the moon and dial in CSS pixels and signals when to print
the film. The renderer never needs a reference to the player or reader.

## Startup and recovery

- [Vite](../vite.config.ts) compiles [cover.ts](../src/app/cover.ts) directly into the
  document in development and production. This small, independent canvas can draw
  while the module graph loads. Its only import brings in types from
  [loader.ts](../src/app/loader.ts), which reports progress and aligns the projected moon.
- Fonts and [graphics](../src/bootstrap/graphics.ts) start together. Bootstrap restores
  the route before waiting for them. The clock can start with fallback type after four
  seconds. Late font loads trigger a fresh reader measurement.
- Graphics imports the renderer lazily. [Preparation](../src/scene/preparation.ts)
  launches a module worker and can load the same generators on the main thread if it
  fails. After 12 visible seconds without graphics progress, bootstrap hides the canvas and
  continues with the interactive document. See [Rendering](rendering.md) for GPU recovery.
- The renderer reports its first completed GPU draw while the graphics watchdog
  is still active. The cover then gives the browser two frames to present the page.
  The handoff advances in bounded steps on visible frames. The independent
  14-second watchdog resets on progress and exposes static links if startup stalls.
  Both watchdogs wait for the tab to be visible before starting their countdowns.
  Bootstrap attaches page shortcuts after the handoff so the browser can still
  follow the static retry link. A fatal frame error stops the clock, releases
  resources and restores those links even after the cover has closed.
- [Lifetime](../src/shared/lifetime.ts) releases resources in reverse acquisition order
  and rolls back partial startup. A hidden document pauses the clock. A page kept in the
  browser’s back-forward cache resumes and remeasures on return. A permanent page exit
  or a hot module replacement disposes the application.

## Extending the site

Keep new behaviour beside its state owner. For a cross-domain interaction, wire a
callback in bootstrap. For example, the reader calls `attach(file)` after replacing its
markup, and the transport reconnects waveform controls without restarting playback.

A new shared module needs a specific contract used by at least two domains. The
[path rules](../testing/tooling/structure/path-conventions.test.ts) list the shared
modules. Project records and their model live under [shared/projects/](../src/shared/projects/).
When adding a project, register the slug and record, check its Work marker and scene
mapping, and update the static links in `index.html`.

The document loads [loader.css](../src/app/styles/loader.css) before the ordered
[CSS manifest](../src/styles.css). Keep styles with the owning view and import each
sheet once. [CSS checks](../testing/tooling/css-integrity.test.ts) protect order, coverage,
font files and preloads. Follow [Verification](verification.md) for browser checks and
performance measurements.
