// One seeded PRNG (mulberry32) shared by every deterministic field: the Index
// menu wash, case ambient sorts, glyph-drain paper edge, scene ambient
// instancing, and the ending glyph-deer cloud. Each caller keeps its own seed
// and consumption; only the bit-mixing state machine lives here, so a
// reproducibility change lands in one place with one fixed-vector test.
export function createSeededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b_79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}
