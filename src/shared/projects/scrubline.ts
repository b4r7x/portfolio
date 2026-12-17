import type { PortfolioProject } from "./model";

export const scrublineProject = {
  slug: "scrubline",
  name: "scrubline",
  year: "2026",
  status: "open source",
  description: "Waveforms and thumbnails for live and recorded HLS streams.",
  href: "https://github.com/b4r7x/scrubline",
  intro:
    "I built scrubline to put sound and picture on the same timeline. You can spot a cut in the thumbnails and a pause in the waveform, then jump to either.",
  facts: ["HLS, WebCodecs and IndexedDB", "JavaScript, a custom element or React"],
  media: {
    kind: "figure",
    alt: "A record on a turntable. The stylus and the waveform follow movement on the page.",
  },
  exhibit: { label: "Waveform" },
  system: [
    {
      label: "01 / Audio",
      title: "Find the kick",
      detail:
        "Each pair holds the lowest and highest samples in a group of 480. A narrow spike survives even when the whole track fits on a phone.",
    },
    {
      label: "02 / Video",
      title: "Find the cut",
      detail:
        "A row of frames shows where one shot ends and the next begins. The decoder only asks for the segments that contain those frames.",
    },
    {
      label: "03 / Seek",
      title: "Move the needle",
      detail:
        "The waveform reads the clock on the media element. A seek works the other way round. The position on the waveform sets the clock.",
    },
    {
      label: "04 / Live",
      title: "Follow the broadcast",
      detail:
        "The next playlist adds another stretch of sound and pictures. The strip grows until the broadcast ends.",
    },
  ],
  decisions: [
    {
      title: "Read the playlist first",
      detail:
        "For a thumbnail, the smallest video stream usually has enough detail. If the playlist lists keyframes separately, scrubline can fetch those instead.",
    },
    {
      title: "Keep the second visit short",
      detail:
        "The browser keeps peaks and a PNG strip in IndexedDB. It checks the playlists again before reusing a recording.",
    },
    {
      title: "Leave the drawing optional",
      detail:
        "I exposed the peaks and frames as they decode. A player can draw its own timeline, like the one here.",
    },
  ],
  limits:
    "The browser needs WebCodecs and permission to read the stream. A live waveform starts when you join. It has no history from before that point.",
} as const satisfies PortfolioProject;
