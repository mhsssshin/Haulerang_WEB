// Seeded randomness for the sim (AGENTS §3): mulberry32 for streams, hash32 to derive per-chunk / per-day seeds.
// Pure: no globals, no clock.

/** mulberry32 PRNG: returns a function yielding floats in [0, 1). Same seed → same sequence on every platform. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 32-bit hash of integers and strings (FNV-1a over the bytes, then a murmur3 finaliser for avalanche). */
export function hash32(...parts: Array<number | string>): number {
  let h = 0x811c9dc5;
  const mix = (byte: number): void => { h ^= byte & 0xff; h = Math.imul(h, 0x01000193); };
  for (const p of parts) {
    if (typeof p === 'number') {
      const v = p | 0;
      mix(v); mix(v >>> 8); mix(v >>> 16); mix(v >>> 24);
    } else {
      for (let i = 0; i < p.length; i++) { const c = p.charCodeAt(i); mix(c); mix(c >>> 8); }
    }
    mix(0x2f); // separator so ('ab', 'c') ≠ ('a', 'bc')
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
