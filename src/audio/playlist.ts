import { master as baby } from "./masters/baby";
import { master as bipolar } from "./masters/bipolar";
import { master as ethnic } from "./masters/ethnic";
import { master as hexagon } from "./masters/hexagon";
import { master as mehico } from "./masters/mehico";
import { master as family } from "./masters/family";

export function stamp(seconds: number): string {
  return Math.floor(seconds / 60) + ":" + number(Math.floor(seconds) % 60);
}

export function number(value: number): string {
  return String(value).padStart(2, "0");
}

function cut(master: typeof baby, style: number, title: string, slug: string, artist = "voit.") {
  return {
    ...master,
    // These local exports are optional at build time. The URL is only
    // assigned to the media element inside a playback request.
    mix: `/audio/${master.id}.mp3`,
    preview: Uint8Array.from(atob(master.preview), (c) => c.charCodeAt(0)),
    style,
    title,
    artist,
    label: `${artist} — ${title}`,
    url: `https://soundcloud.com/vojtczu/${slug}`,
  };
}

export const records = [
  cut(baby, 0, "baby.", "voit-x-open-baby", "voit. × OPEN"),
  cut(bipolar, 1, "bipolar personality.", "bipolar-personality"),
  cut(ethnic, 2, "ethnic.", "ethnic"),
  cut(hexagon, 3, "hexagon.", "hexagon"),
  cut(mehico, 4, "mehico.", "mehico"),
  cut(family, 5, "family.", "family"),
] as const;

export type Track = (typeof records)[number];
