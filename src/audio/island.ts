import type { Player } from "./player";
import { number, records, stamp } from "./playlist";
import { trace } from "./waveform";

const skip = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  <path d="M2 5.2q0-2.2 2-1l11.7 6.7q1.9 1.1 0 2.2L4 19.8q-2 1.2-2-1Z"/>
  <rect x="17" y="4" width="3.1" height="16" rx="1.4"/>
</svg>`;

const cloud = `<svg viewBox="0 0 30 18" fill="currentColor" aria-hidden="true">
  <path d="M13.5 2.8A8 8 0 0 1 26 8.6a4.06 4.06 0 0 1-.7 8.05H14.6q-1.1 0-1.1-1.1Z"/>
  <path d="M1 11.6v2.1M3.55 9.5V16m2.55-6.1v6.2m2.55-10.4v10.4M11.2 4.3v11.8" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>
</svg>`;

const face = `<div class="shell">
  <button class="listen" type="button" aria-controls="record-track">
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path class="run" d="M5.2 4.65Q5.2 1.88 7.65 3.28L20.38 10.64Q22.64 12 20.38 13.36L7.65 20.72Q5.2 22.12 5.2 19.35Z"/>
        <g class="halt"><rect x="4.65" y="3.6" width="5.31" height="16.8" rx="1.52"/><rect x="14.04" y="3.6" width="5.31" height="16.8" rx="1.52"/></g>
        <path class="fetch" d="M7.4 4.02c-6.2 3.57-6.2 12.39 0 15.96M16.6 19.98c6.2-3.57 6.2-12.39 0-15.96" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.64"/>
        <path class="again" d="M4.6 10A7.8 7.8 0 1 1 6 16M4.6 4v6H10" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
  </button>
  <a class="sleeve" target="_blank" rel="noopener noreferrer" title="Listen on SoundCloud" inert>
    <strong></strong><span></span>
    <svg aria-hidden="true" viewBox="0 0 14 14" fill="none"><path d="M2 12 11.5 2.5M3 2.5h8.5V11" stroke="currentColor" stroke-width="1.55"/></svg>
  </a>
  <button class="fold" type="button" aria-controls="record-track" aria-expanded="false">
    <canvas aria-hidden="true"></canvas>
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M4.2 12.5 10 6.8 15.8 12.5" stroke="currentColor" stroke-width="1.94" stroke-linejoin="round" stroke-linecap="round"/></svg>
  </button>
  <div class="desk" inert>
    <div id="record-track">
      <span class="time" aria-hidden="true">0:00</span>
      <span class="track"></span>
      <span class="duration" aria-hidden="true"></span>
    </div>
    <span class="feedback" role="status"></span>
    <span class="edition" aria-hidden="true"></span>
    <button class="prev" type="button" aria-label="Previous track">${skip}</button>
    <button class="next" type="button" aria-label="Next track">${skip}</button>
    <div class="volume">
      <button class="mute" type="button" aria-label="Mute">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M2 9a1 1 0 0 1 1-1h4l4.6-4.1a.9.9 0 0 1 1.5.7v14.8a.9.9 0 0 1-1.5.7L7 16H3a1 1 0 0 1-1-1Z"/>
          <g fill="none" stroke="currentColor" stroke-width="1.84" stroke-linecap="round">
            <path class="soft" d="M16 8.5a5 5 0 0 1 0 7"/>
            <path class="loud" d="M18.8 5.8a8.8 8.8 0 0 1 0 12.4"/>
            <path class="silent" d="m16.6 9.6 4.8 4.8m-4.8 0 4.8-4.8"/>
          </g>
        </svg>
      </button>
      <input type="range" min="0" max="100" step="1" value="74" aria-label="Volume">
    </div>
    <button class="queue" type="button" aria-label="Playlist" aria-controls="record-list" aria-expanded="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" aria-hidden="true">
        <path d="M3 6h.15M3 12h.15M3 18h.15M8 6h13M8 12h13M8 18h13"/>
      </svg>
    </button>
    <div id="record-list" role="group" aria-label="Playlist" inert>
      ${records.map((s, i) => `<div class="side-row">
        <button type="button" class="cut" aria-label="${s.label}"><small>${number(i + 1)}</small><span>${s.title}</span><small>${stamp(s.duration)}</small></button>
        <a class="outlet" href="${s.url}" target="_blank" rel="noopener noreferrer" title="Listen on SoundCloud" aria-label="Listen to ${s.label} on SoundCloud">${cloud}</a>
      </div>`).join("")}
    </div>
  </div>
</div>`;

export function island(slot: HTMLElement, player: Player, reduced: boolean) {
  const { needle, toggle, select } = player;
  const events = new AbortController();
  const { signal } = events;
  const host = document.getElementById("player")!;
  slot.setAttribute("aria-hidden", "true");
  host.classList.add("record");
  host.setAttribute("role", "group");
  host.innerHTML = face;
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const button = get<HTMLButtonElement>(".listen");
  const fold = get<HTMLButtonElement>(".fold");
  const panel = get(".desk");
  const clock = get(".time");
  const status = get(".feedback");
  const sleeve = get<HTMLAnchorElement>(".sleeve");
  const queue = get(".queue");
  const list = get("#record-list");
  const choices = [...list.querySelectorAll("button")];
  const meter = trace(get<HTMLCanvasElement>(".fold canvas"), true, needle);
  let open = false, shown = false;
  let last = -1, side = -1, hover = -1;
  let reveal: Animation | undefined;

  function place() {
    const { innerWidth, innerHeight } = window;
    const r = slot.getBoundingClientRect();
    const width = Math.min(innerWidth - 24, Math.round(Math.max(320, Math.min(354, innerWidth * 0.239))));
    const shift = innerWidth < 620 ? (width - r.width) / 2 : 14;
    const offset = Math.min(innerWidth - width - 12, Math.max(12, r.right - width + shift));
    const drop = innerWidth < 620 && innerHeight >= 365 ? 48 : 0;
    const limit = Math.floor(innerHeight - r.top - drop - 12);
    host.style.cssText = `left:${r.left}px;top:${r.top}px;--slot:${r.width}px;--length:${width}px;--shift:${offset - r.left}px;--drop:${drop}px;--room:${limit}px`;
  }

  const observer = new ResizeObserver(place);
  observer.observe(slot);
  observer.observe(slot.parentElement!);
  observer.observe(document.getElementById("bar")!);
  window.addEventListener("resize", place, { signal });
  place();

  function playlist(value: boolean, focus = false) {
    shown = value;
    host.toggleAttribute("data-list", value);
    queue.setAttribute("aria-expanded", String(value));
    list.inert = !value;
    if (value) {
      const current = choices[needle.index];
      list.scrollTop = Math.max(0, current.offsetTop - list.clientHeight + current.offsetHeight);
      if (focus) current.focus({ preventScroll: true });
    } else if (focus) {
      queue.focus({ preventScroll: true });
    }
  }

  function expand(value: boolean, focus = false) {
    open = value;
    if (!value) playlist(false);
    host.toggleAttribute("data-open", open);
    fold.setAttribute("aria-expanded", String(open));
    fold.setAttribute("aria-label", open ? "Minimize player" : "Expand player");
    fold.disabled = !value && (needle.mode === "idle" || needle.mode === "error");
    if (!value && (focus || panel.contains(document.activeElement) || document.activeElement === sleeve)) {
      button.focus({ preventScroll: true });
    }
    panel.inert = !value;
    sleeve.inert = !value;
    if (open) place();
  }

  function showSong() {
    const { song, index } = needle;
    const changed = side !== -1;
    side = index;
    last = -1;
    host.setAttribute("aria-label", song.label);
    sleeve.href = song.url;
    sleeve.setAttribute("aria-label", "Listen to " + song.label + " on SoundCloud");
    get("strong").textContent = song.title;
    get(".sleeve span").textContent = song.artist;
    get(".duration").textContent = stamp(song.duration);
    get(".edition").textContent = number(index + 1) + " / " + number(records.length);
    for (const [i, el] of choices.entries()) el.setAttribute("aria-current", String(i === index));
    if (changed && !reduced && open) {
      reveal?.cancel();
      reveal = sleeve.animate([
        { opacity: 0.16, clipPath: "inset(0 95% 0 0)" },
        { opacity: 1, clipPath: "inset(0 0 0 0)" },
      ], { duration: 309, easing: "cubic-bezier(.15,.83,.3,1)" });
    }
  }

  function sync(wake: boolean) {
    const { mode } = needle;
    host.dataset.mode = mode;
    if (side !== needle.index) showSong();
    const label = mode === "playing" ? "Pause" : mode === "pending" ? "Cancel" : mode === "error" ? "Retry" : "Play";
    button.setAttribute("aria-label", label + " " + needle.song.label);
    status.textContent = mode === "error" ? "Audio unavailable. Tap to retry." : "";
    if (wake) expand(true);
    else if (mode === "idle") expand(false);
    fold.disabled = !open && (mode === "idle" || mode === "error");
  }

  player.bindVolume(get(".volume"), signal);
  button.addEventListener("click", toggle, { signal });
  fold.addEventListener("click", () => expand(!open), { signal });
  queue.addEventListener("click", (event) => playlist(!shown, event.detail === 0), { signal });
  get(".prev").addEventListener("click", () => select(side - 1), { signal });
  get(".next").addEventListener("click", () => select(side + 1), { signal });
  choices.forEach((choice, index) => {
    choice.addEventListener("click", () => {
      select(index);
      playlist(false, true);
    }, { signal });
  });
  host.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") hover = 0.5;
  }, { signal });
  host.addEventListener("pointerleave", () => { hover = -1; }, { signal });
  host.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const box = fold.getBoundingClientRect();
    hover = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
  }, { signal });

  function outside(event: Event) {
    if (open && !host.contains(event.target as Node)) expand(false);
  }

  window.addEventListener("pointerdown", outside, { capture: true, passive: true, signal });
  window.addEventListener("wheel", outside, { capture: true, passive: true, signal });
  window.addEventListener("focusin", outside, { capture: true, signal });
  window.addEventListener("keydown", (event) => {
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (shown) playlist(false, true);
      else expand(false, true);
    } else {
      outside(event);
    }
  }, { capture: true, signal });
  host.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") event.stopPropagation();
  }, { signal });
  for (const name of ["wheel", "touchmove"]) {
    list.addEventListener(name, (event) => event.stopPropagation(), { passive: true, signal });
  }
  sync(false);

  function draw(t: number, still: boolean) {
    reduced = still;
    meter.draw(t, "#f8f8f5", hover, reduced);
    if (open && last !== Math.floor(needle.time)) {
      last = Math.floor(needle.time);
      clock.textContent = stamp(needle.time);
    }
  }

  function dispose() {
    events.abort();
    observer.disconnect();
    meter.dispose();
    reveal?.cancel();
    slot.removeAttribute("aria-hidden");
    host.replaceChildren();
    host.classList.remove("record");
    for (const name of ["style", "role", "aria-label", "data-list", "data-open", "data-mode"]) {
      host.removeAttribute(name);
    }
  }

  return { slot, track: get(".track"), get open() { return open; }, sync, draw, dispose };
}
