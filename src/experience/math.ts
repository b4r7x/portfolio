export function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function smooth(value: number): number {
  const normalized = clamp(value);
  return normalized * normalized * (3 - 2 * normalized);
}

export function damp(current: number, target: number, response: number, delta: number): number {
  return current + (target - current) * (1 - Math.exp(-response * delta));
}
