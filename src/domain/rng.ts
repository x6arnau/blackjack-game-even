// Random sources. `cryptoRng` is the production source; `seededRng` (sfc32) is deterministic for
// tests, the property run and dev `?seed=`.

export interface Rng {
  /** Uniform integer in 0..n-1 (0 when n < 1). */
  int(n: number): number;
}

const TWO_32 = 4294967296;

/** Uniform 0..n-1 from a 32-bit source, by rejection sampling (no modulo bias). */
function uniformInt(next32: () => number, n: number): number {
  const m = Math.floor(n);
  if (!(m > 1)) return 0;
  if (m >= TWO_32) return Math.floor((next32() / TWO_32) * m);
  const limit = Math.floor(TWO_32 / m) * m;
  for (;;) {
    const u = next32();
    if (u < limit) return u % m;
  }
}

export function cryptoRng(): Rng {
  const c = (globalThis as { crypto?: { getRandomValues?: <T extends ArrayBufferView>(a: T) => T } }).crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint32Array(64);
    let idx = buf.length;
    const next32 = (): number => {
      if (idx >= buf.length) {
        c.getRandomValues!(buf);
        idx = 0;
      }
      return buf[idx++];
    };
    return { int: (n) => uniformInt(next32, n) };
  }
  // Fallback for runtimes without Web Crypto.
  const next32 = (): number => Math.floor(Math.random() * TWO_32) >>> 0;
  return { int: (n) => uniformInt(next32, n) };
}

/** Hashes a string seed to 32 bits (FNV-1a). */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic sfc32 generator. Same seed, same sequence. */
export function seededRng(seed: number | string): Rng {
  let s = typeof seed === 'string' ? hashSeed(seed) : seed >>> 0;
  // splitmix32 to spread the seed over the four state words.
  const mix = (): number => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  let a = mix();
  let b = mix();
  let c = mix();
  let d = mix();
  const next32 = (): number => {
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) >>> 0;
    return t;
  };
  for (let i = 0; i < 12; i++) next32();
  return { int: (n) => uniformInt(next32, n) };
}
