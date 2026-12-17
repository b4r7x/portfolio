// The envelope follows scroll speed in CSS pixels per second. These rates
// are measured at 60 Hz and compounded for the actual frame duration.
const FULL_SPEED = 5200;
const SHAPE = 1.35;
const ATTACK = 0.22;
const RELEASE = 0.07;
const AMOUNT_EPSILON = 0.0025;
const TURN_SPEED = 30;
const TURN_RATE = 0.2;
const INTENSITY = 0.4;

const PEAK = 0.3;
const WHEEL_PEAK = 0.45;
const STOP = 0.04;
const STOP_WINDOW = 0.3;
const WHEEL_QUIET = 0.1;
const SNAP_DROP = 0.3;
export const SNAP_SECONDS = 0.5;

type TearInput = {
  velocity: number;
  delta: number;
  now: number;
  // Seconds since the wheel's last tick during an engine glide, null for native scroll.
  wheelQuiet: number | null;
};

export function createTearEnvelope() {
  return { amount: 0, direction: 1, peakAt: -Infinity, snapAt: -Infinity, wheel: false };
}

export function advanceTear(envelope: ReturnType<typeof createTearEnvelope>, input: TearInput) {
  const frames = input.delta * 60;
  const raw = Math.min(1, Math.abs(input.velocity) / FULL_SPEED);
  const shaped = raw ** SHAPE;
  const rate = shaped > envelope.amount ? ATTACK : RELEASE;
  envelope.amount += (shaped - envelope.amount) * (1 - (1 - rate) ** frames);
  if (shaped < AMOUNT_EPSILON && envelope.amount < AMOUNT_EPSILON) envelope.amount = 0;
  if (Math.abs(input.velocity) > TURN_SPEED) {
    envelope.direction += (Math.sign(input.velocity) - envelope.direction) * (1 - (1 - TURN_RATE) ** frames);
  }

  // A fling can trigger the glyph snap once. During a smooth wheel glide,
  // the input goes quiet well before the rendered page slows to a stop.
  const quiet = input.wheelQuiet;
  const wheel = quiet !== null;
  if (wheel !== envelope.wheel) {
    envelope.wheel = wheel;
    envelope.peakAt = -Infinity;
  }
  const peak = raw > PEAK && (quiet === null || (envelope.amount > WHEEL_PEAK && quiet < WHEEL_QUIET));
  const stopped = quiet === null ? raw < STOP : quiet >= WHEEL_QUIET;
  if (peak) envelope.peakAt = input.now;
  if (stopped && input.now - envelope.peakAt < STOP_WINDOW) {
    envelope.snapAt = input.now;
    envelope.peakAt = -Infinity;
    envelope.amount *= SNAP_DROP;
  }
  const fade = Math.max(0, 1 - (input.now - envelope.snapAt) / SNAP_SECONDS);
  return { amount: envelope.amount * INTENSITY, snap: fade * fade, direction: envelope.direction };
}
