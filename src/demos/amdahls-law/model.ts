/**
 * Amdahl's law: speedup of a fixed-size workload where a fraction `p`
 * can be parallelised across `n` workers.
 */

function check(p: number, n: number) {
  if (!(p >= 0 && p <= 1)) throw new RangeError(`parallel fraction must be in [0, 1], got ${p}`);
  if (!(n >= 1)) throw new RangeError(`worker count must be >= 1, got ${n}`);
}

/** S(n) = 1 / ((1 − p) + p / n) */
export function speedup(p: number, n: number): number {
  check(p, n);
  return 1 / (1 - p + p / n);
}

/** Upper bound as n → ∞: 1 / (1 − p). */
export function maxSpeedup(p: number): number {
  check(p, 1);
  return p === 1 ? Infinity : 1 / (1 - p);
}

/** Fraction of each worker's time that is useful: S(n) / n. */
export function efficiency(p: number, n: number): number {
  return speedup(p, n) / n;
}

/**
 * Workers needed to reach `frac` (0 < frac < 1) of the maximum speedup.
 * Solves 1/((1−p)+p/n) = frac/(1−p) for n.
 */
export function workersForFractionOfMax(p: number, frac: number): number {
  check(p, 1);
  if (!(frac > 0 && frac < 1)) throw new RangeError('frac must be in (0, 1)');
  if (p === 0) return 1;
  if (p === 1) return Infinity;
  return Math.max(1, p / ((1 - p) * (1 / frac - 1)));
}

/** Gustafson's law: scaled speedup when the problem grows with n. */
export function gustafson(p: number, n: number): number {
  check(p, n);
  return 1 - p + p * n;
}

/** Wall time split for a job that takes `t1` on one worker. */
export function timeBreakdown(p: number, n: number, t1 = 1) {
  check(p, n);
  return { serial: (1 - p) * t1, parallel: (p * t1) / n };
}

/** Points for plotting S(n) on a log-spaced grid of worker counts. */
export function curve(p: number, nMax: number, steps = 120, f: (p: number, n: number) => number = speedup) {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const n = nMax ** (i / steps);
    pts.push([n, f(p, n)]);
  }
  return pts;
}
