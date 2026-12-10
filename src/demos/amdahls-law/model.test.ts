import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  efficiency,
  gustafson,
  maxSpeedup,
  speedup,
  timeBreakdown,
  workersForFractionOfMax,
} from './model';

const P = fc.double({ min: 0, max: 0.999, noNaN: true });
const N = fc.double({ min: 1, max: 1e6, noNaN: true });

describe("Amdahl's law — known values", () => {
  it('matches textbook examples', () => {
    expect(speedup(0.5, 2)).toBeCloseTo(4 / 3, 12);
    expect(speedup(0.95, 1)).toBe(1);
    expect(maxSpeedup(0.95)).toBeCloseTo(20, 12);
    expect(maxSpeedup(0.9)).toBeCloseTo(10, 12);
    expect(speedup(1, 8)).toBe(8);
    expect(speedup(0, 1000)).toBe(1);
    expect(maxSpeedup(1)).toBe(Infinity);
  });

  it('rejects invalid input', () => {
    expect(() => speedup(1.1, 2)).toThrow(RangeError);
    expect(() => speedup(0.5, 0.5)).toThrow(RangeError);
    expect(() => speedup(Number.NaN, 2)).toThrow(RangeError);
  });

  it('computes workers needed for a fraction of max', () => {
    const n = workersForFractionOfMax(0.95, 0.9);
    expect(speedup(0.95, n)).toBeCloseTo(0.9 * maxSpeedup(0.95), 9);
  });
});

describe("Amdahl's law — properties", () => {
  it('1 ≤ S(n) ≤ min(n, 1/(1−p))', () => {
    fc.assert(
      fc.property(P, N, (p, n) => {
        const s = speedup(p, n);
        const eps = 1e-9 * Math.max(1, s);
        return s >= 1 - eps && s <= n + eps && s <= maxSpeedup(p) + eps;
      }),
    );
  });

  it('is non-decreasing in n and in p', () => {
    fc.assert(
      fc.property(P, N, N, (p, a, b) => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return speedup(p, lo) <= speedup(p, hi) + 1e-9;
      }),
    );
    fc.assert(
      fc.property(P, P, N, (a, b, n) => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return speedup(lo, n) <= speedup(hi, n) + 1e-9;
      }),
    );
  });

  it('efficiency is in (0, 1]', () => {
    fc.assert(fc.property(P, N, (p, n) => efficiency(p, n) > 0 && efficiency(p, n) <= 1 + 1e-12));
  });

  it("Gustafson's scaled speedup is never below Amdahl's", () => {
    fc.assert(fc.property(P, N, (p, n) => gustafson(p, n) >= speedup(p, n) - 1e-9));
  });

  it('time breakdown is consistent with speedup', () => {
    fc.assert(
      fc.property(P, N, (p, n) => {
        const { serial, parallel } = timeBreakdown(p, n);
        return Math.abs(1 / (serial + parallel) - speedup(p, n)) < 1e-6 * speedup(p, n);
      }),
    );
  });
});
