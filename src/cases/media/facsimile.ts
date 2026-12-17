const marks = "  ..:;_+=xOX#WM@";

export type FilmExposure = {
  plate: HTMLCanvasElement;
  width: number;
  key: number | "poster" | "finding" | undefined;
  amount: number;
};

// Sample the same frame used by the diagonal reveal. A change of theme or
// grid width invalidates the printed glyphs even when playback is paused.
export function createFacsimile(frame: HTMLElement, exposure: FilmExposure) {
  const sample = document.createElement("canvas");
  const read = sample.getContext("2d", { willReadFrequently: true });
  if (!read) return;
  const print = document.createElement("canvas");
  const out = print.getContext("2d");
  if (!out) return;
  print.ariaHidden = "true";
  print.className = "ex-facsimile";
  let lastKey: FilmExposure["key"];
  let lastColumns = 0;
  let lastDark = false;

  return function printFilm(dark: boolean) {
    const { plate, width, key, amount } = exposure;
    if (amount >= 1 || key === undefined) return;
    const cols = Math.floor(Math.min(187, Math.max(83, width / 3.99)));
    if (print.parentElement !== frame) frame.append(print);
    if (key === lastKey && cols === lastColumns && dark === lastDark) return;
    lastKey = key;
    lastColumns = cols;
    lastDark = dark;
    const rows = Math.floor(cols * 0.359);
    if (sample.width !== cols || sample.height !== rows) {
      sample.width = cols;
      sample.height = rows;
    }
    read.drawImage(plate, 0, 0, cols, rows);
    const raw = read.getImageData(0, 0, cols, rows).data;
    if (print.width !== cols * 8) {
      print.width = cols * 8;
      print.height = rows * 13;
    }
    out.clearRect(0, 0, print.width, print.height);
    out.fillStyle = dark ? "#f3f0e7" : "#111110";
    out.font = '13px "IBM Plex Mono",monospace';
    out.textBaseline = "top";
    out.fontKerning = "none";
    const color = (i: number) => raw[i * 4] * 0.21 + raw[i * 4 + 1] * 0.72 + raw[i * 4 + 2] * 0.07;
    for (let i = 0, y = 0; y < rows; y++) {
      let line = "";
      for (let x = 0; x < cols; x++, i++) {
        const light = color(i);
        const edge = x ? Math.abs(color(i - 1) - light) : 0;
        const value = Math.min(1, Math.max(0, (light - 21 + 0.654 * edge) / 119)) ** 0.81;
        line += marks[Math.floor(value * (marks.length - 1))];
      }
      out.fillText(line, 0, y * 13, cols * 8);
    }
  };
}
