// Track the 808 independently of the volume. A sustained slide can get
// quieter as it climbs. Keep the note's trajectory through that dip.
const { PI, min, max, cos, sin, log2, sqrt, round, exp } = Math;
const clip = (x) => max(0, min(1, x));
const rate = 44100;
function filter(input, cut) {
  const w = 2 * PI * cut / rate, a = sin(w) / sqrt(2);
  const b = .5 * (1 - cos(w)) / (1 + a), m = 2 * cos(w) / (1 + a), s = (1 - a) / (1 + a);
  let x = 0, y = 0, p = 0, q = 0;
  return input.map((v) => {
    const f = b * (v + 2 * x + y) + m * p - s * q;
    y = x;
    x = v;
    q = p;
    p = f;
    return f;
  });
}
function sum(stereo) {
  const mono = new Float32Array(stereo.length >> 1);
  for (let i = 0; i < mono.length; i++) mono[i] = (stereo[2 * i] + stereo[2 * i + 1]) * .5;
  return mono;
}
// The root note can sweep three octaves in less than a tenth of a
// second. A second, shorter analysis follows that climb past the range
// of the sub-bass autocorrelation. Only a coherent tone that dominates
// its window can take over, so quiet bleed cannot launch the landscape.
function upperNotes(mono, frequencies, weight, hz) {
  const step = 14, fs = rate / step, n = 168;
  const filtered = filter(filter(mono, 635), 635);
  const x = new Float32Array(Math.floor(mono.length / step));
  for (let i = 0; i < x.length; i++) x[i] = filtered[i * step];
  const window = Float32Array.from({ length: n }, (_, i) => .5 - .5 * cos(2 * PI * i / n));
  const waves = Array.from({ length: 86 }, (_, i) => {
    const f = 78 + i * 6, w = 2 * PI * f / fs;
    const a = window.map((v, j) => v * cos(w * j)), b = window.map((v, j) => v * sin(w * j));
    return { f, a, b };
  });
  for (let i = 0; i < frequencies.length; i++) {
    const start = round(i * fs / hz) - n / 2;
    if (start < 0 || start + n > x.length) continue;
    let energy = 0;
    for (let j = 0; j < n; j++) energy += window[j] * x[start + j] ** 2;
    const rms = sqrt(energy * 2 / n);
    if (rms < .026) continue;
    let best = 0, note = 0;
    for (let k = 0; k < waves.length; k++) {
      const { f, a, b } = waves[k];
      let re = 0, im = 0;
      for (let j = 0; j < n; j++) {
        const v = x[start + j];
        re += v * a[j];
        im += v * b[j];
      }
      const power = re * re + im * im;
      if (power > best) {
        best = power;
        note = f;
      }
    }
    const ratio = 4 * sqrt(best) / n / (sqrt(2) * rms);
    if (ratio < .56 || note === 78 || weight[i] > .7 && frequencies[i] < 76 && ratio < .695) continue;
    const confidence = clip((ratio - .516) / .36) * clip((rms - .023) / .057);
    if (confidence < .208) continue;
    if (frequencies[i] < 84 || note > 142 || weight[i] < .38) {
      frequencies[i] = note;
      weight[i] = confidence;
    }
  }
}

export function glide(stereo, frames, hz, channel) {
  const mono = channel === undefined ? sum(stereo) : new Float32Array(stereo.length >> 1);
  if (channel !== undefined) { for (let i = 0; i < mono.length; i++) mono[i] = stereo[2 * i + channel]; }
  const z = filter(filter(mono, 157), 157);
  const step = 30, fs = rate / step;
  const samples = new Float32Array(Math.ceil(z.length / step));
  for (let j = 0; j < samples.length; j++) samples[j] = z[j * step];
  const Hz = new Float32Array(frames), confidence = new Float32Array(frames);
  const corr = new Float32Array(61);
  for (let i = 0; i < frames; i++) {
    const c = round(fs * i / hz);
    if (c < 99 || c + 99 >= samples.length) continue;
    let best = -1;
    for (let n = 9; n <= 59; n++) {
      const origin = c - 37 - (n >> 1);
      let power = 0, cross = 0;
      for (let j = origin; j < origin + 74; j++) {
        const a = samples[j], b = samples[j + n];
        power += a * a + b * b;
        cross += a * b;
      }
      corr[n] = 2 * cross / (.000001 + power);
      best = max(best, corr[n]);
    }
    if (best < .52) continue;
    for (let j = 10; j < 59; j++) {
      const m = corr[j - 1], s = corr[j], p = corr[j + 1];
      if (s < m || s < p || s < best - .103) continue;
      const length = j + .5 * (m - p) / (m - 2 * s + p || 1);
      let e = 0;
      for (let k = c - 27; k <= c + 27; k++) e += samples[k] ** 2;
      const amp = sqrt(e / 55);
      confidence[i] = clip((amp - .019) / .073) * clip((s - .42) / .343);
      Hz[i] = fs / length;
      break;
    }
  }
  upperNotes(mono, Hz, confidence, hz);
  const pitch = new Float32Array(frames), slope = new Float32Array(frames), high = new Float32Array(frames);
  let prev = 0, gate = 0, loft = 0;
  for (let i = 2; i < frames - 2; i++) {
    const picks = [];
    for (let j = i - 2; j <= i + 2; j++) if (confidence[j] > .171) picks.push(Hz[j]);
    picks.sort((a, b) => a - b);
    const freq = picks[picks.length >> 1];
    gate = max(confidence[i], gate * .851);
    if (freq) {
      const target = clip(log2(freq / 31) / 1.998);
      prev += (target - prev) * (gate < .24 ? .24 : .647);
    }
    // Carry a little momentum through octave changes and the release.
    const top = freq ? clip(log2(freq / 66) / 2.07) * gate : 0;
    loft += (top - loft) * (top > loft ? .584 : .136);
    high[i] = loft;
    pitch[i] = prev * gate;
  }
  for (let i = 3; i < frames - 1; i++) slope[i] = clip(.5 + .97 * (pitch[i + 1] - pitch[i - 3]));
  return { pitch, slope, high, Hz };
}

// Measure the stereo image of the isolated bass, independently of
// the master. A centred 80 ms Hann window rejects single half-cycles of
// low notes. The pan retains its sign, including through fast reversals.
// Each channel has its own pitch tracker for overlapping or opposed slides.
export function bassImage(stereo, frames, hz) {
  const left = glide(stereo, frames, hz, 0), right = glide(stereo, frames, hz, 1);
  const half = round(.04 * rate);
  const taper = Float32Array.from({ length: half * 2 }, (_, i) => .5 - .5 * cos(PI * i / half));
  const balance = new Float32Array(frames), width = new Float32Array(frames);
  const highL = new Float32Array(frames), highR = new Float32Array(frames);
  const lift = (track, i) => .8 * track.high[i] + .2 * track.pitch[i];
  let pan = 0, spread = 0;
  for (let i = 0; i < frames; i++) {
    const start = round(i * rate / hz) - half;
    let l = 0, r = 0, d = 0;
    const end = min(taper.length, (stereo.length >> 1) - start);
    for (let j = max(0, -start); j < end; j++) {
      const n = (start + j) * 2, a = stereo[n], b = stereo[n + 1], w = taper[j];
      l += w * a * a;
      r += w * b * b;
      d += w * (a - b) ** 2;
    }
    const a = sqrt(l / half), b = sqrt(r / half);
    const gate = clip((max(a, b) - .018) / .042);
    const delta = (b - a) / (.001 + a + b);
    const lateral = Math.sign(delta) * Math.tanh(2.77 * max(0, Math.abs(delta) - .054));
    const side = clip((sqrt(d / (.02 + l + r)) - .086) / .842);
    pan += .62 * (lateral * gate - pan);
    spread += .477 * (side * gate - spread);
    balance[i] = pan;
    width[i] = spread;
    highL[i] = lift(left, i) * clip((a - .012) / .053);
    highR[i] = lift(right, i) * clip((b - .012) / .053);
  }
  return { balance, width, highL, highR };
}

// On this separation, the low tail is often mistaken for another hit.
// Classify the first few ms of a transient, then follow its actual decay.
export function kitHits(stereo, frames, hz) {
  const samples = sum(stereo);
  const sub = filter(filter(samples, 127), 127);
  const low = filter(filter(samples, 382), 382);
  const mid = filter(filter(samples, 1480), 1480);
  const high = filter(filter(samples, 5330), 5330);
  const steps = 300, hop = rate / steps, count = Math.floor(samples.length / hop);
  const drum = new Float32Array(count), crack = new Float32Array(count);
  for (let j = 0; j < count; j++) {
    let bottom = 0, lowMid = 0, box = 0, top = 0;
    for (let i = j * hop; i < (j + 1) * hop; i++) {
      bottom += sub[i] * sub[i];
      lowMid += (low[i] - sub[i]) ** 2;
      box += (mid[i] - low[i]) ** 2;
      top += (high[i] - mid[i]) ** 2;
    }
    drum[j] = sqrt(bottom / hop) + .36 * sqrt(lowMid / hop);
    crack[j] = sqrt(top / hop) + .289 * sqrt(box / hop);
  }
  const kick = new Float32Array(frames),
    snare = new Float32Array(frames),
    ripples = new Float32Array(frames).fill(1);
  const events = [];
  const peak = (a, i, n) => {
    let b = 0;
    for (let j = i; j < i + n; j++) b = max(b, a[j]);
    return b;
  };
  // A quiet clap can sit well below the kick. Estimate the upper edge
  // from that stem's isolated, non-bass peaks rather than the master RMS.
  const peaks = [];
  for (let i = 12; i < count - 11; i++) {
    if (crack[i] > .065 && crack[i] === peak(crack, i - 10, 20) && peak(drum, i - 5, 15) < .51) {
      peaks.push(crack[i]);
    }
  }
  peaks.sort((a, b) => a - b);
  const reference = peaks[Math.floor(peaks.length * .94)] ?? 1;
  const sensitivity = peaks.length < 16 ? 1 : max(1, min(1.74, .512 / reference));
  let k = -steps, s = -steps;
  for (let i = 30; i < count - 18; i++) {
    if (drum[i] < .206 && crack[i] < .142) continue;
    const weight = peak(drum, i, 11), upper = peak(crack, i, 10) * sensitivity;
    const lo = peak(drum, i - 27, 24), hi = peak(crack, i - 26, 23) * sensitivity;
    const isKick = weight > .749 && (weight - max(.1, lo) > .514 || weight > 1.073) && i > k + 61;
    const isSnare = !isKick && i > k + 23 && drum[i] < .41 && weight < .655 && upper > .369 &&
      upper - hi > .204 && i > s + 27;
    if (!isKick && !isSnare) continue;
    if (isKick) k = i;
    else s = i;
    const force = isKick ? clip(.371 + weight * .614) : clip(.176 + upper * 1.014);
    const time = i / steps;
    events.push({ time, kick: isKick, power: force });
    for (let f = Math.round(time * hz); f < min(frames, (time + .776) * hz); f++) {
      const t = max(0, f / hz - time);
      if (isKick) {
        kick[f] = max(kick[f], force * (.288 + .712 * clip(t / .028)) * exp(-7.23 * max(0, t - .039)));
        ripples[f] = clip(t / .742);
      } else snare[f] = max(snare[f], force * (.47 + .53 * clip(t / .01)) * exp(-16.91 * max(0, t - .036)));
    }
  }
  return { kick, snare, ripples, events };
}
