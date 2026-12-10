import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { littlesL, mm1, quantile, responseTimePercentile, simulate } from './model';

describe('M/M/1 — closed form', () => {
  it('matches textbook values', () => {
    const q = mm1(0.5, 1);
    expect(q.rho).toBe(0.5);
    expect(q.L).toBeCloseTo(1, 12);
    expect(q.W).toBeCloseTo(2, 12);
    expect(q.Lq).toBeCloseTo(0.5, 12);
    expect(q.Wq).toBeCloseTo(1, 12);
    const q9 = mm1(9, 10);
    expect(q9.W).toBeCloseTo(1, 12); // 10× the 0.1 s service time
  });

  it('is unstable at or above 100% utilisation', () => {
    expect(mm1(1, 1).stable).toBe(false);
    expect(mm1(2, 1).W).toBe(Infinity);
  });

  it("satisfies Little's law for every stable load", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.001, max: 0.999, noNaN: true }), fc.double({ min: 0.01, max: 1e4, noNaN: true }), (rho, mu) => {
        const q = mm1(rho * mu, mu);
        return Math.abs(littlesL(rho * mu, q.W) - q.L) <= 1e-9 * Math.max(1, q.L) &&
          Math.abs(littlesL(rho * mu, q.Wq) - q.Lq) <= 1e-9 * Math.max(1, q.Lq);
      }),
    );
  });

  it('latency grows monotonically with load', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.99, noNaN: true }), fc.double({ min: 0, max: 0.99, noNaN: true }), (a, b) => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return mm1(lo, 1).W <= mm1(hi, 1).W;
      }),
    );
  });

  it('percentiles: median < mean < p99, and p99 ≈ 4.6 × mean', () => {
    const mean = mm1(0.8, 1).W;
    expect(responseTimePercentile(0.8, 1, 0.5)).toBeLessThan(mean);
    expect(responseTimePercentile(0.8, 1, 0.99) / mean).toBeCloseTo(Math.log(100), 9);
  });
});

describe('M/M/1 — simulation agrees with theory', () => {
  it('is deterministic for a fixed seed', () => {
    expect(simulate(0.5, 1, 1000, 42).meanW).toBe(simulate(0.5, 1, 1000, 42).meanW);
  });

  it.each([0.3, 0.6, 0.8])('ρ = %s', (rho) => {
    const sim = simulate(rho, 1, 200_000, 7);
    const th = mm1(rho, 1);
    expect(Math.abs(sim.meanW - th.W) / th.W).toBeLessThan(0.05);
    expect(Math.abs(sim.meanL - th.L) / th.L).toBeLessThan(0.05);
    // Little's law holds on measured data as well
    expect(Math.abs(sim.meanL - sim.lambdaObserved * sim.meanW) / sim.meanL).toBeLessThan(0.01);
    const p99 = quantile(sim.responseTimes, 0.99);
    expect(Math.abs(p99 - responseTimePercentile(rho, 1, 0.99)) / p99).toBeLessThan(0.08);
  });

  it('trace never goes negative and respects the window', () => {
    const sim = simulate(0.9, 1, 5000, 3, 100);
    expect(sim.trace.every(([, n]) => n >= 0)).toBe(true);
    expect(sim.trace.every(([t]) => t <= 100)).toBe(true);
  });
});
