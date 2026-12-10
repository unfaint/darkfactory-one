/**
 * Bloom filter with double hashing (Kirsch–Mitzenmacher):
 *   index_i(x) = (h1(x) + i · h2(x)) mod m
 * plus the standard sizing formulas.
 */

/** FNV-1a 32-bit over UTF-16 code units, with a seed for independent hashes. */
export function fnv1a(str: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // final avalanche (murmur3 fmix32) so short strings spread well
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function indices(item: string, m: number, k: number): number[] {
  const h1 = fnv1a(item);
  // h2 must be non-zero; forcing it odd also keeps it from sharing factors of 2 with m
  const h2 = fnv1a(item, 0x9747b28c) | 1;
  const out: number[] = [];
  for (let i = 0; i < k; i++) out.push(((h1 + i * h2) >>> 0) % m);
  return out;
}

export class BloomFilter {
  readonly bits: Uint8Array;
  count = 0;

  constructor(
    readonly m: number,
    readonly k: number,
  ) {
    if (!(Number.isInteger(m) && m > 0)) throw new RangeError('m must be a positive integer');
    if (!(Number.isInteger(k) && k > 0)) throw new RangeError('k must be a positive integer');
    this.bits = new Uint8Array(m);
  }

  positions(item: string): number[] {
    return indices(item, this.m, this.k);
  }

  add(item: string): number[] {
    const pos = this.positions(item);
    for (const p of pos) this.bits[p] = 1;
    this.count++;
    return pos;
  }

  /** false → definitely not present; true → probably present. */
  has(item: string): boolean {
    return this.positions(item).every((p) => this.bits[p] === 1);
  }

  fillRatio(): number {
    let set = 0;
    for (const b of this.bits) set += b;
    return set / this.m;
  }

  clear() {
    this.bits.fill(0);
    this.count = 0;
  }
}

/** Expected false-positive rate after n insertions: (1 − e^(−kn/m))^k */
export function falsePositiveRate(m: number, n: number, k: number): number {
  if (n === 0) return 0;
  return (1 - Math.exp((-k * n) / m)) ** k;
}

/** k that minimises the false-positive rate: (m/n) ln 2, rounded, at least 1. */
export function optimalK(m: number, n: number): number {
  return Math.max(1, Math.round((m / n) * Math.LN2));
}

/** Bits needed for n items at target false-positive rate p: −n ln p / (ln 2)² */
export function requiredBits(n: number, p: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError('p must be in (0, 1)');
  return Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
}
