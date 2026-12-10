import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { BloomFilter, falsePositiveRate, indices, optimalK, requiredBits } from './model';

describe('Bloom filter — behaviour', () => {
  it('never returns a false negative', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.string(), { maxLength: 200 }),
        fc.integer({ min: 1, max: 4096 }),
        fc.integer({ min: 1, max: 12 }),
        (items, m, k) => {
          const bf = new BloomFilter(m, k);
          items.forEach((s) => bf.add(s));
          return items.every((s) => bf.has(s));
        },
      ),
    );
  });

  it('indices are in range and deterministic', () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 1, max: 20 }), (s, m, k) => {
        const a = indices(s, m, k);
        return a.length === k && a.every((i) => Number.isInteger(i) && i >= 0 && i < m) &&
          a.join() === indices(s, m, k).join();
      }),
    );
  });

  it('an empty filter contains nothing', () => {
    const bf = new BloomFilter(64, 3);
    expect(bf.has('apple')).toBe(false);
    expect(bf.fillRatio()).toBe(0);
  });

  it('empirical false-positive rate matches theory', () => {
    const m = 20_000;
    const n = 2_000;
    const k = optimalK(m, n);
    const bf = new BloomFilter(m, k);
    for (let i = 0; i < n; i++) bf.add(`member-${i}`);
    let fp = 0;
    const trials = 50_000;
    for (let i = 0; i < trials; i++) if (bf.has(`other-${i}`)) fp++;
    const expected = falsePositiveRate(m, n, k);
    expect(fp / trials).toBeGreaterThan(expected * 0.7);
    expect(fp / trials).toBeLessThan(expected * 1.3);
  });

  it('fill ratio after n inserts ≈ 1 − e^(−kn/m)', () => {
    const bf = new BloomFilter(10_000, 4);
    for (let i = 0; i < 1500; i++) bf.add(`x${i}`);
    expect(bf.fillRatio()).toBeCloseTo(1 - Math.exp((-4 * 1500) / 10_000), 1);
  });
});

describe('Bloom filter — sizing formulas', () => {
  it('matches the classic "10 bits per item → ~1%" rule', () => {
    expect(optimalK(10, 1)).toBe(7);
    expect(falsePositiveRate(10_000, 1_000, 7)).toBeCloseTo(0.0082, 4);
    expect(requiredBits(1_000_000, 0.01) / 1_000_000).toBeCloseTo(9.585, 2);
  });

  it('optimal k is (near-)minimal among integers', () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 1e6 }), fc.integer({ min: 1, max: 1e5 }), (m, n) => {
        const best = falsePositiveRate(m, n, optimalK(m, n));
        for (let k = 1; k <= 40; k++) if (falsePositiveRate(m, n, k) < best * (1 - 0.02)) return false;
        return true;
      }),
    );
  });

  it('requiredBits achieves the target rate at optimal k', () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 1e6 }), fc.double({ min: 1e-6, max: 0.2, noNaN: true }), (n, p) => {
        const m = requiredBits(n, p);
        return falsePositiveRate(m, n, optimalK(m, n)) <= p * 1.1;
      }),
    );
  });
});
