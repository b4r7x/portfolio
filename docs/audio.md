# Audio

The player uses one HTML audio element for the entire visit. Each recording has a local stereo MP3, a small waveform preview and a file of measurements prepared from the mix and four isolated stems. The stems never play in the browser.

## Local recordings

Place the six exports in `public/audio/` before starting the development server or building a preview. The directory is local to the checkout. Git ignores the MP3s. The build succeeds without them, and a missing recording opens an error with a Retry control. Keep builds that contain the recordings local.

| File | Track | Arrangement |
| --- | --- | ---: |
| `baby.mp3` | voit. × OPEN — baby. | 0 |
| `bipolar.mp3` | voit. — bipolar personality. | 1 |
| `ethnic.mp3` | voit. — ethnic. | 2 |
| `hexagon.mp3` | voit. — hexagon. | 3 |
| `mehico.mp3` | voit. — mehico. | 4 |
| `family.mp3` | voit. — family. | 5 |

[`playlist.ts`](../src/audio/playlist.ts) defines the sequence, arrangement numbers, artist credits and SoundCloud links. It builds each recording URL as `/audio/<id>.mp3`. The generated modules in [`masters/`](../src/audio/masters/) contain an ID, duration in seconds, a URL for the analysis and a base64 preview. The preview decodes into 288 unsigned bytes representing the track's level across its full duration.

## Playback and controls

Bootstrap mounts [`mountTransport()`](../src/audio/transport.ts) once. Its `attach(root, reduced)` connects the header slot and any visible project waveforms to that player. Changing pages removes obsolete views and keeps the recording, playback position and volume. The main frame calls `react(t, position, motion, dark, reduced)` before rendering the scene.

The audio element starts with no source and `preload="none"`. Play assigns its source and calls the native play method during the user gesture. Only then does the player request the corresponding analysis. It keeps one analysis request per track and reuses successful results. Cancelling, changing tracks or disposing the player invalidates earlier playback attempts. A failed or truncated analysis leaves the recording and overview usable and can be retried on the next Play.

- Arrow keys on a seek slider move five seconds. Shift with an arrow moves one second. Page Up and Page Down move ten seconds. Home and End go to the boundaries.
- Selecting a track while paused lets the listener set its starting position before requesting the MP3. While playing, the playlist advances automatically and wraps from the final track to the first.
- Mute remembers the last nonzero volume. On devices with read-only media volume, Play can create a Web Audio gain stage. Volume affects only the output, so the visual response survives muting.
- Escape closes the list first, then the expanded player. Leaving the page pauses playback. Disposing the transport aborts requests, releases the media source and audio graph, and removes controls, listeners and observers.

## Regenerating a track

Use Node.js and FFmpeg with the `ebur128` filter and `libmp3lame` encoder. Supply the original stereo mix followed by isolated bass, drums, instruments and vocals. All five files need the same start and end sample after decoding at 44,100 Hz. Run from the repository root with the track ID and source paths.

```sh
node tools/audio/press.mjs baby mix.wav bass.wav drums.wav instruments.wav vocal.wav
```

This replaces `public/audio/baby.mp3`, `src/audio/masters/baby.bin` and `src/audio/masters/baby.ts`. Keep source material separate from those outputs. The encoder writes a 224 kbps MP3 and applies constant attenuation to mixes louder than −12.5 LUFS. The script reports the alignment of the summed stems and decoded export against the original. Check the offsets and similarity before accepting a new export.

## Analysis format

[`press.mjs`](../tools/audio/press.mjs) and [`contour.mjs`](../tools/audio/contour.mjs) write a headerless stream of unsigned bytes. Each 60 Hz frame covers 735 samples at 44,100 Hz and occupies 23 bytes. [`analysis.ts`](../src/audio/analysis.ts) accepts exactly `ceil(duration × 60) × 23` bytes. Offsets below are zero-based within a frame.

| Bytes | Measurement in stored order |
| --- | --- |
| 0–3 | Bass level, drum attack, instruments, vocals |
| 4–7 | Drum body, cymbal energy, mix level, travelling kick phase |
| 8–11 | Positive and negative peak magnitudes for each half of the frame |
| 12–15 | Kick, snare, 808 pitch, pitch bend |
| 16–18 | High register, stereo balance, side energy |
| 19–22 | Isolated bass balance, width, left lift, right lift |

Most values map from 0–255 to 0–1. Bend and the two balance values use 128 as their centre. The overview reads the embedded preview. The compact meter uses the signed peak pairs near the media playhead.

## Scene response

[`motion.ts`](../src/audio/motion.ts) interpolates adjacent frames using media time. The kick phase stays discrete so it never interpolates backwards across an attack. A second strike reads the kick nine frames earlier. A seek moves the media immediately while motion blends over 394 ms. Entering and leaving live analysis take 304 ms and 447 ms respectively. Reduced motion suppresses the scene response.

Bootstrap passes six four-value arrays to the renderer through `needle`. The `signal` object supplies the disc angle, arm position, bass and hat response. The visual intensity is 0.83. The camera and shaders share a 0.46 kick coefficient.

| Array | Components |
| --- | --- |
| `stems` | Bass, drum attacks, instruments, vocals |
| `beat` | Drum body, cymbals, mix level, kick phase |
| `transients` | Kick, snare, pitch, bend |
| `score` | Arrangement number, high register, shock strength, live mix amount |
| `phrase` | Arrangement weight, delayed kick, stereo balance, side energy |
| `bassField` | Bass balance, width, left lift, right lift |

## Verification

Run `pnpm exec vitest run src/audio` for playback races, cancellation, seek, retry, teardown and motion. Run `pnpm exec playwright test testing/e2e/audio.spec.ts` for browser behaviour. Consent, retry and the Diffgazer film work on a clean checkout. The scrubline navigation test needs `baby.mp3`. The playlist test needs all six local recordings.
