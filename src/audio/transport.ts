import { island } from "./island";
import { createPlayer } from "./player";
import { stripe } from "./waveform";

const limit = (v: number) => Math.max(0, Math.min(1, v));

// The header and project waveforms have shorter lives than the media.
// Route changes only attach or detach views of this one player.
export function mountTransport() {
  const fields = new Map<HTMLElement, ReturnType<typeof stripe>>();
  const signal = { angle: 0, needle: 0, bass: 0, hat: 0 };
  let ui: ReturnType<typeof island> | undefined;
  const player = createPlayer((expand) => ui?.sync(expand));
  const { needle } = player;
  let previous = -1;
  let disposed = false;

  function attach(root: ParentNode, reduced: boolean) {
    if (disposed) return;
    for (const [el, item] of fields) {
      if (el.isConnected && !el.closest("[hidden]")) continue;
      item.dispose();
      fields.delete(el);
      if (ui?.slot === el) {
        ui.dispose();
        ui = undefined;
      }
    }
    for (const el of root.querySelectorAll<HTMLElement>("[data-wave]")) {
      if (fields.has(el) || el.closest("[hidden]")) continue;
      if (el.dataset.wave === "mini") {
        if (ui) continue;
        ui = island(el, player, reduced);
        fields.set(el, stripe(ui.track, player));
      } else {
        fields.set(el, stripe(el, player));
      }
    }
  }

  function react(t: number, position: number, motion: number, dark: boolean, reduced: boolean) {
    if (disposed) return;
    player.sample(reduced);
    ui?.draw(t, reduced);
    const dt = previous < 0 ? 0 : Math.min(0.067, Math.max(0, t - previous));
    previous = t;
    const { stems, beat, score, available, time } = needle;
    const wet = score[3];
    const speed = reduced ? 0 : limit(Math.abs(motion));
    signal.angle += reduced ? 0 : dt * ((0.309 + 0.964 * speed) * (1 - wet) + 2.16 * wet + 0.42 * stems[0]);
    const arm = available || needle.mode === "paused" ? time / needle.song.duration : limit(position);
    signal.needle += (arm - signal.needle) * (reduced ? 1 : 1 - Math.exp(-11.4 * dt));
    signal.bass = stems[0] + (1 - wet) * speed * 0.33;
    signal.hat = Math.max(stems[1], beat[1]) + (1 - wet) * speed * 0.45;
    for (const [el, item] of fields) {
      const header = ui?.slot === el;
      item.draw(t, header ? "#f8f8f6" : dark ? "#e9e5dc" : "#1c1c1c", !header || !!ui?.open, reduced);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    player.dispose();
    for (const item of fields.values()) item.dispose();
    fields.clear();
    ui?.dispose();
    ui = undefined;
  }

  return { attach, react, signal, needle, dispose };
}
