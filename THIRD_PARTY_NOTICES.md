# Third-party notices and media credits

## Lenis

`src/shared/page-scroll.ts` uses [Lenis](https://github.com/darkroomengineering/lenis)
1.3.23 for smooth scrolling.

The MIT License

Copyright (c) 2024 darkroom.engineering

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Codrops Grid Deformation Effect

The pointer displacement grid in `src/scene/effects/prism.ts` and
`src/scene/shaders/prism.ts` adapts the
[Grid Deformation Effect](https://github.com/J0SUKE/grid-deformation-effect)
published by Codrops under the MIT License.

Copyright (c) 2009–2024 Codrops

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Fonts

Each family uses the SIL Open Font License, version 1.1. The links below
include the full copyright notices and license text.

| Family and license | Copyright | Source |
| --- | --- | --- |
| [Archivo Variable](src/fonts/licenses/archivo-variable.txt) | 2020 The Archivo Project Authors | `@fontsource-variable/archivo` 5.2.8 |
| [IBM Plex Mono](src/fonts/licenses/ibm-plex-mono.txt) | 2017 IBM Corp. All rights reserved. | `@fontsource/ibm-plex-mono` 5.3.2 |
| [Fragment Mono](src/fonts/licenses/fragment-mono.txt) | 2022 The Fragment-Mono Project Authors | `@fontsource/fragment-mono` 5.2.8 |

`src/fonts/` contains the Latin and Latin Extended WOFF2 subsets of all three
families. Archivo uses the `wght-normal` files for weights 100–900 at normal
width. The production build includes the license files at the paths above.

## Tatra Mountains

The terrain comes from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)
in Skadi format, tiles N49E019 and N49E020. The renderer triangulates and
rescales two elevation grids in `src/scene/assets/`. The near ridge uses a
273 × 57 crop around Giewont (`giewont.b64`). The horizon uses a 321 × 77 crop
at one third of the original sampling rate (`tatry.bin`). The winter valley
also uses strips from the horizon grid.

SRTM data courtesy of the U.S. Geological Survey.
Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers.

The Terrain link in Contact opens `src/scene/assets/terrain.txt`, which lists
the original tiles, [attribution details](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)
and changes to the landscape.

## Scene artwork

`src/scene/wildlife/` generates the deer and wolf geometry procedurally.
The text texture in `src/scene/assets/source-atlas.bin` contains character
indices from the portfolio’s scene generators.

## Project media and music

The [Diffgazer](https://github.com/b4r7x/diffgazer) demonstration in
`public/media/` includes the recording (`diffgazer-demo.mp4` and
`diffgazer-demo.webm`), its poster (`diffgazer-demo.jpg`) and a finding
(`diffgazer-finding.jpg`). All four files match portfolio revision
`3b576f79d8b24652957ac35b861cd5f6b54b6db3`.

The player credits and SoundCloud links come from `src/audio/playlist.ts`.
The optional MP3s in `public/audio/` stay outside Git. Each track has a
waveform preview and 60 Hz analysis data in `src/audio/masters/`.

| Track | Artist | Local recording |
| --- | --- | --- |
| [baby.](https://soundcloud.com/vojtczu/voit-x-open-baby) | voit. × OPEN | `baby.mp3` |
| [bipolar personality.](https://soundcloud.com/vojtczu/bipolar-personality) | voit. | `bipolar.mp3` |
| [ethnic.](https://soundcloud.com/vojtczu/ethnic) | voit. | `ethnic.mp3` |
| [hexagon.](https://soundcloud.com/vojtczu/hexagon) | voit. | `hexagon.mp3` |
| [mehico.](https://soundcloud.com/vojtczu/mehico) | voit. | `mehico.mp3` |
| [family.](https://soundcloud.com/vojtczu/family) | voit. | `family.mp3` |

The repository specifies no separate reuse terms for the Diffgazer media or
the music.
