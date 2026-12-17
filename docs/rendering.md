# Rendering

The portfolio draws its scenery into one WebGL2 canvas, `#etch`. The header, reader, project links and player stay in the DOM. [Bootstrap](../src/bootstrap/frame.ts) supplies a [scene frame](../src/scene/frame.ts) containing the current survey points and music samples. It applies the returned projection to the loader moon, project dial and film.

## Frame order

1. [The page clock](../src/bootstrap/entrance.ts) samples scroll and limits the frame delta to 50 ms. The frame update samples the reader, updates audio reactions and advances text decoding.
2. Bootstrap computes the route transition, updates the visible page or reader, and measures the exhibit. An open Index supplies its own preview selection.
3. [Choreography](../src/scene/choreography.ts) chooses the source scene, destination and blend. [The camera](../src/scene/camera.ts) applies framing, gestures and audio recoil. [Projection](../src/scene/projection.ts) uses the same lens for the DOM controls.
4. [The renderer](../src/scene/renderer.ts) submits the frame and returns the projection. Positions use CSS pixels. The drawing buffer uses the device pixel ratio capped at 2.

Reduced motion selects a single scene and reuses a completed frame while its inputs remain unchanged. The cache includes the WebGL context revision so that restoration redraws a stationary page.

On phones, the camera reserves space for the header, text and Index rows. When rotation moves the text to a new column, the camera reframes immediately to keep the moon and dial clear. In portrait below 478 CSS pixels tall, the two skills catalogues use a shorter scene and skip the exhibit cutout.

## Text and theme

[Lettering](../src/shared/lettering.ts) measures visible DOM lines, paints them on canvas for departures, Index transfers and scroll effects, and runs the short `data-decode` overlays. [Cipher](../src/shared/cipher.ts) measures individual glyphs and draws temporary signs just ahead of the reveal edge. The final text stays in the DOM with its original spacing and reading order.

[Page transitions](../src/app/text-transition.ts) capture the outgoing section, Form passage or Work summary. [Reader transitions](../src/cases/typography/transition.ts) animate only the fields that change. Both sample the reveal animations on the page clock and skip the effect for reduced motion or forced colours.

The [theme button](../src/app/theme.ts) names the next theme, Light or Dark. The [theme transition](../src/scene/effects/polarity.ts) shares its moving edge with the scene shaders and prints the source of `scanSurface` along it. Reduced motion and forced colours skip the transition.

## Scene identity

[Scene IDs](../src/scene/geometry/coordinates.ts) are shared with the shaders, registration data and source atlas. The order in which the worker builds the scenes is independent of these IDs. Project selection uses slugs.

| ID | Scene | Where it appears |
|---:|---|---|
| 0 | Wave | nuke-skills, Japan |
| 1 | Peaks | specdivide, Tatra Mountains |
| 2 | Choir | About |
| 3 | Beacon | diffgazer |
| 4 | Hollow | brokebot |
| 5 | Tracks | Contact, wolf |
| 6 | Tram | scrubline, Łódź |
| 7 | Lake | Home, stag |
| 8 | Forest | agent-skills |
| 9 | Form | Material changes |
| 10 | Return | Contact, stag |

The Contact patch runs from Return to Tracks. Its shader keeps the background steady as the animal changes. The page updates the patch controls independently of the GPU.

When scenery sits above the text, the visible width depends on the height left for the scene. The registered landscape extends 610 projected units to the left of the subject and 1,166 to the right. [WebGL](../src/scene/shaders/kinetics.ts) and the [static print](../src/scene/renderer.ts) fit the two edges separately. Keep the moon, tree nodes and foreground at their original scale. The tram shelter has a shorter span than the other backgrounds. Check the home and project views at 430 × 434 and 768 × 1024 when changing the lens or registration bounds.

## Preparation and ownership

[The worker](../src/scene/scenery.worker.ts) generates eleven models while the main thread loads the source atlas and [links the programs](../src/scene/gl/programs.ts). Points, surfaces, depth and particles share one batch with the optional text tear and both CMYK programs. Reduced motion skips these effects. The CMYK pair also requires `EXT_color_buffer_float`.

All links start before validation. With `KHR_parallel_shader_compile`, the renderer polls for completion on successive animation frames until the entire batch finishes or startup is cancelled. The pipeline checks each link before using it. Glyph upload waits for the [font loader](../src/bootstrap/baseline.ts), which allows fallback fonts after four seconds.

Each model contains surface triangles, a focal point with its span, and 204,288 registered marks. A mark occupies eight floats for position, layer, ink, scale, glyph with angle, and seed. [Registration](../src/scene/geometry/world.ts) orders matching samples across scenes so the vertex shader can interpolate by index. The marks alone occupy 68.6 MiB across all eleven scenes.

The worker transfers both buffers for every model. The renderer keeps those arrays for recovery and [uploads each model](../src/scene/gl/geometry.ts) on first use. If the worker fails, [preparation](../src/scene/preparation.ts) dynamically imports the same generators on the main thread and yields between scenes.

## First frame

After the first complete WebGL draw, the [context](../src/scene/gl/context.ts) inserts a GPU fence and flushes the command queue. The renderer polls `clientWaitSync` with a zero timeout once per visible frame. While the fence is pending, it returns the first projection and submits no further draws. The signal releases `renderer.firstFrame`. Canvas 2D and a healthy context that cannot allocate a fence report readiness on the first successful draw.

[Bootstrap](../src/bootstrap/entrance.ts) waits two animation frames before starting the [cover reveal](../src/app/cover.ts). The animated reveal begins with a painted 100% meter and advances by at most 50 ms per visible frame so a stall cannot skip the fade.

## GPU passes

[The pipeline](../src/scene/gl/pipeline.ts) owns the order of the following passes.

1. When an Index transition interrupts a move, capture the previous positions and ink with transform feedback **before changing any uniforms or depth textures**. Two buffers alternate so the current input can never be the destination. Vertex arrays are cached per ordered scene pair and feedback slot.
2. For reflective Form materials, render the mirror view using the second depth target. Detach the colour attachment before sampling the reflection. Draw depth for each distinct scene in the cut.
3. Begin the optional pointer displacement pass, clear the drawing target, then draw particles, any solid material and the glyphs. Uniform locations are cached by program.
4. Composite the CMYK separation, then the scrolling text tear. The tear restores the previous bindings and reveals the original DOM text when it stops.

With motion enabled, the first frame exercises both the reflection and feedback passes under the loader. One triangle and one point suffice to avoid compiling those paths on the first interaction.

Page and reader motion drive the [registration shift](../src/scene/effects/registration.ts). Pointer entry and restored focus leave the band at rest. Moving a mouse or pen creates a local [CMYK trail](../src/scene/effects/prism.ts). When the window loses focus or the tab becomes hidden, the next draw clears the old trail and keeps fresh pointer samples.

| Texture unit | Contents |
|---|---|
| 0 | Fragment Mono glyphs, 1024 × 384 |
| 1 and 3 | Depth of the two scenes |
| 2 | Source text, R8, 256 × 704 |
| 4 and 5 | Alternating floating-point pointer fields |
| 6 | Scene colour for the CMYK pass |
| 8 and 9 | Text coverage and tear glyphs |
| 10 | Form reflection |

[The source atlas](../src/scene/assets/source-atlas.bin) contains 32 rows per scene in each half. The first half holds continuous text and the second preserves indentation. Its 180,224 bytes have SHA-256 `781175813057620ce3c702f3120d5a00450d41dd6fc6a7350c393eb6c3fd91c1`.

## Recovery and verification

[Each context generation](../src/scene/gl/resources.ts) owns its GPU objects and effect listeners. Context loss releases them and any pending fence. The next draw after restoration rebuilds from the retained atlas and models. If the first draw was still pending, the restored draw gets a fresh fence.

Disposing the renderer stops outstanding worker, atlas and frame requests, removes the theme overlay, clears the models and releases the first-frame wait. A startup failure unwinds partial allocations in reverse order.

If WebGL2 is unavailable, Canvas 2D prints every other mark and skips mirrored layers. If linking, the fence wait or recovery fails, [bootstrap](../src/bootstrap/graphics.ts) hides the canvas and keeps navigation and the reader usable. The same fallback applies after 12 seconds without graphics progress in a visible tab. Hiding the tab disarms the timer and returning restarts it.

Run `pnpm exec vitest run src/scene/gl/context.test.ts src/scene/renderer.test.ts` for linking, first-frame readiness, cleanup, pointer effects and mobile framing. Run `pnpm exec playwright test testing/e2e/graphics.spec.ts` in Chromium with WebGL2 and `WEBGL_lose_context` for the stalled reveal, context recovery, Canvas 2D and navigation after shader failure.
