import { stride, ticks } from "./analysis";

type Quad = [number, number, number, number];

export interface AudioSample {
  stems: Quad;       // bass, drum attacks, instruments, vocals
  beat: Quad;        // drum body, cymbals, mix level, shock front
  transients: Quad;  // kick, snare, 808 pitch, bend
  score: Quad;       // arrangement, high register, shock strength, wet amount
  phrase: Quad;      // style weight, echo, stereo balance, side energy
  bassField: Quad;   // isolated 808 balance, width, left and right lifts
}

// A single visual trim for every track and scene. Preserve the clock,
// stereo placement, waveform and the audio output at their native levels.
const intensity = 0.83;
const { min, max, floor, exp } = Math;
const clip = (x: number) => max(0, min(1, x));
const zero = (): Quad => [0, 0, 0, 0];

// Keep the low notes linear. Roll off the top without flattening
// a slow upward slide into a plateau or changing its direction.
function soften(value: number, knee: number, ratio: number) {
  const above = max(0, value - knee);
  return min(value, knee) + above / (1 + ratio * above);
}

const upper = (x: number) => soften(x, 0.095, 1.28);

// Skip the four waveform peaks. The last slot is the delayed kick.
const echo = stride - 4;

function read(target: Float32Array, data: Uint8Array, pos: number) {
  const f = pos * ticks;
  const i = min(floor(f) * stride, data.length - stride);
  const j = min(i + stride, data.length - stride);
  const part = f - floor(f);
  for (let n = 0; n < echo; n++) {
    const a = n < 8 ? n : n + 4;
    target[n] = (data[i + a] + part * (data[j + a] - data[i + a])) / 255;
  }

  // A second strike taken from the actual kick 150 ms earlier.
  const behind = i - 9 * stride + 12;
  target[echo] = behind < 0 ? 0 : (data[behind] + (data[behind + stride] - data[behind]) * part) / 255;
  target[13] = max(-1, min(1, (target[13] * 255 - 128) / 127));
  target[15] = (target[15] * 255 - 128) / 127;
  target[7] = data[i + 7] / 255;
  const bend = target[6] > 0 ? max(-1, min(1, (target[11] * 255 - 128) / 127)) : 0;
  const height = max(target[12], target[17], target[18]);
  target[10] = soften(target[10], 0.35, 2);
  target[11] = bend * (1 - 0.38 * clip((height - 0.12) / 0.57));
  target[12] = upper(target[12]);
  target[17] = upper(target[17]);
  target[18] = upper(target[18]);
}

export function createMotion() {
  const sound: AudioSample = {
    stems: zero(),
    beat: zero(),
    transients: zero(),
    score: zero(),
    phrase: zero(),
    bassField: zero(),
  };
  const { stems, beat, transients, score, phrase, bassField } = sound;
  const target = new Float32Array(echo + 1);
  let last = -1;
  let until = -1;
  let span = 1;
  let energized = false;
  let phase = 1;
  let density = 0;

  // The media playhead seeks immediately. The geometry retains its
  // previous motion and catches the new beat over the next few frames.
  // An already travelling kick travels out, never backwards across the lake.
  function bridge(ms = 394) {
    phase = beat[3];
    density = score[2];
    span = ms;
    until = performance.now() + ms;
  }

  function project(data: Uint8Array, pos: number, live: boolean, reduced: boolean, style: number) {
    const now = performance.now();
    const dt = last < 0 ? 16 : min(42, max(0, now - last));
    last = now;
    const fresh = live && data.length > 0 && !reduced;
    if (fresh !== energized) {
      energized = fresh;
      bridge(fresh ? 304 : 447);
    }
    if (reduced || (!fresh && now >= until)) {
      if (score[3] || beat[2] || score[2] || phrase[0]) {
        stems.fill(0);
        beat.fill(0);
        transients.fill(0);
        score.fill(0);
        phrase.fill(0);
        bassField.fill(0);
      }
      return;
    }
    if (fresh) read(target, data, pos);
    else target.fill(0);
    const age = max(0, now - until + span);
    const p = clip(age / span);
    const follow = p === 1 ? 1 : 1 - exp(-dt * (0.0096 + 0.036 * p * p));
    for (let n = 0; n < 4; n++) {
      stems[n] += (intensity * target[n] - stems[n]) * follow;
      if (n < 3) beat[n] += ((n === 2 ? 1 : intensity) * target[n + 4] - beat[n]) * follow;
      transients[n] += (intensity * target[n + 8] - transients[n]) * follow;
      bassField[n] += ((n < 2 ? 1 : intensity) * target[n + 15] - bassField[n]) * follow;
    }

    // Return through the common movement before changing the direction of
    // a pulse. A beat left over from the previous song keeps its own shape.
    if (score[0] !== style) {
      phrase[0] = max(0, phrase[0] - dt / 111);
      if (!phrase[0]) score[0] = style;
    } else {
      phrase[0] += (Number(fresh) - phrase[0]) * follow;
    }
    phrase[1] += (intensity * target[echo] - phrase[1]) * follow;
    phrase[2] += (intensity * target[13] - phrase[2]) * follow;
    phrase[3] += (intensity * target[14] - phrase[3]) * follow;
    score[1] += (0.85 * intensity * target[12] - score[1]) * follow;
    score[3] += (Number(fresh) - score[3]) * follow;
    if (age < 107) {
      beat[3] = min(1, phase + age / 742);
      score[2] = density * (1 - age / 107);
    } else {
      beat[3] = fresh ? target[7] : 1;
      score[2] = fresh ? intensity * clip((age - 107) / 134) : 0;
    }
  }

  return { sound, bridge, project };
}
