// The volume control touches only the output. The envelopes and the
// turntable keep their timing at every listening level, including mute.
export function fader(audio: HTMLAudioElement) {
  let value = 74;
  let previous = value;
  let context: AudioContext | undefined;
  let source: MediaElementAudioSourceNode | undefined;
  let bus: GainNode | undefined;
  const gain = () => value * 0.01;

  function move() {
    if (bus && context) {
      bus.gain.setTargetAtTime(gain(), context.currentTime, 0.014);
    } else {
      try {
        audio.volume = gain();
      } catch {
        // Some devices only expose hardware volume.
      }
    }
  }

  function dispose() {
    source?.disconnect();
    bus?.disconnect();
    if (context) void context.close().catch(() => {});
    source = undefined;
    bus = undefined;
    context = undefined;
  }

  function connect() {
    move();
    // Create a single gain stage in the Play gesture on devices where
    // assigning the media element volume has no effect.
    if (!context && Math.abs(audio.volume - gain()) > 0.001 && typeof AudioContext === "function") {
      try {
        context = new AudioContext();
        bus = context.createGain();
        bus.gain.value = gain();
        bus.connect(context.destination);
        source = context.createMediaElementSource(audio);
        source.connect(bus);
      } catch {
        dispose();
      }
    }
    if (context && context.state !== "running") void context.resume().catch(() => {});
  }

  function bind(root: HTMLElement, signal: AbortSignal) {
    const button = root.querySelector<HTMLButtonElement>(".mute")!;
    const range = root.querySelector<HTMLInputElement>("input")!;

    function set(n: number) {
      value = n;
      if (n > 0) previous = n;
      range.value = String(n);
      range.setAttribute("aria-valuetext", n + "%");
      button.setAttribute("aria-label", n ? "Mute" : "Unmute");
      root.dataset.level = n === 0 ? "off" : n < 45 ? "low" : "high";
      root.style.setProperty("--volume", n + "%");
      move();
    }

    set(value);
    range.addEventListener("input", () => set(range.valueAsNumber), { signal });
    button.addEventListener("click", () => set(value ? 0 : previous), { signal });
  }

  return { connect, bind, dispose };
}
