// Scene-owned integer hash → unit value in [0, 1). Deterministic procedural
// sampling for the machine geometries, constellation field jitter, and thread
// debris scatter share this one mixer so a constant change stays consistent
// across every generated layout. The sine-based hash in thread geometry and the
// deer fields is a distinct primitive and stays with those owners.
export function hashUnit(value: number, salt: number): number {
  let hashed = (Math.imul(value + 1, 0x45d9_f3b) + Math.imul(salt + 7, 0x9e37_79b1)) >>> 0;
  hashed = Math.imul(hashed ^ (hashed >>> 16), 0x7feb_352d);
  hashed = Math.imul(hashed ^ (hashed >>> 15), 0x846c_a68b);
  return ((hashed ^ (hashed >>> 16)) >>> 0) / 4_294_967_296;
}
