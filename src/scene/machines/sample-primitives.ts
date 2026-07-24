import type { MachineSample } from "./contract";
import { hashUnit } from "../deterministic-hash";

export function pick(chars: string, value: number, salt: number): string {
  return chars[Math.floor(hashUnit(value, salt) * chars.length)];
}

export function parked(x: number, y: number, z: number): MachineSample {
  return { x, y, z, size: 0.4, shade: 0, flow: 0, glyph: "." };
}
