/**
 * Little's law and the M/M/1 queue (Poisson arrivals, exponential service,
 * one server, FIFO), plus a seeded discrete-event simulation used both by the
 * demo and by the tests to cross-check the closed-form results.
 */
import { exponential, mulberry32 } from '../../lib/rng';

/** Little's law: L = λ · W */
export function littlesL(lambda: number, w: number): number {
  return lambda * w;
}

export interface MM1 {
  stable: boolean;
  /** Utilisation ρ = λ / μ */
  rho: number;
  /** Mean number in system */
  L: number;
  /** Mean number waiting (not being served) */
  Lq: number;
  /** Mean time in system (seconds) */
  W: number;
  /** Mean time waiting before service (seconds) */
  Wq: number;
}

export function mm1(lambda: number, mu: number): MM1 {
  if (!(lambda >= 0) || !(mu > 0)) throw new RangeError('need λ ≥ 0 and μ > 0');
  const rho = lambda / mu;
  if (rho >= 1) return { stable: false, rho, L: Infinity, Lq: Infinity, W: Infinity, Wq: Infinity };
  return {
    stable: true,
    rho,
    L: rho / (1 - rho),
    Lq: (rho * rho) / (1 - rho),
    W: 1 / (mu - lambda),
    Wq: rho / (mu - lambda),
  };
}

/**
 * Response time in M/M/1 is exponential with rate μ − λ, so the q-quantile
 * is −ln(1 − q) / (μ − λ).
 */
export function responseTimePercentile(lambda: number, mu: number, q: number): number {
  if (!(q > 0 && q < 1)) throw new RangeError('quantile must be in (0, 1)');
  if (lambda >= mu) return Infinity;
  return -Math.log(1 - q) / (mu - lambda);
}

export interface SimResult {
  customers: number;
  /** Total simulated time (s) */
  duration: number;
  /** Mean time in system, measured (s) */
  meanW: number;
  /** Time-averaged number in system, measured */
  meanL: number;
  /** Observed arrival rate */
  lambdaObserved: number;
  /** Step series of number-in-system over time, truncated to `traceSeconds` */
  trace: Array<[number, number]>;
  /** Response times of every customer (s) */
  responseTimes: Float64Array;
}

export function simulate(
  lambda: number,
  mu: number,
  customers: number,
  seed = 1,
  traceSeconds = Infinity,
): SimResult {
  if (!(lambda > 0) || !(mu > 0) || !(customers >= 1)) throw new RangeError('bad simulation parameters');
  const rand = mulberry32(seed);
  const arrivals = new Float64Array(customers);
  const departures = new Float64Array(customers);
  const responseTimes = new Float64Array(customers);
  let t = 0;
  let serverFree = 0;
  for (let i = 0; i < customers; i++) {
    t += exponential(rand, lambda);
    arrivals[i] = t;
    const start = Math.max(t, serverFree);
    serverFree = start + exponential(rand, mu);
    departures[i] = serverFree;
    responseTimes[i] = serverFree - t;
  }
  const duration = departures[customers - 1]!;

  // Merge arrival/departure events (both arrays are sorted: FIFO single server).
  let area = 0;
  let inSystem = 0;
  let last = 0;
  let a = 0;
  let d = 0;
  const trace: Array<[number, number]> = [[0, 0]];
  while (d < customers) {
    const isArrival = a < customers && arrivals[a]! <= departures[d]!;
    const time = isArrival ? arrivals[a++]! : departures[d++]!;
    area += inSystem * (time - last);
    last = time;
    inSystem += isArrival ? 1 : -1;
    if (time <= traceSeconds) trace.push([time, inSystem]);
  }
  if (Number.isFinite(traceSeconds)) trace.push([traceSeconds, trace[trace.length - 1]![1]]);

  let sumW = 0;
  for (let i = 0; i < customers; i++) sumW += responseTimes[i]!;

  return {
    customers,
    duration,
    meanW: sumW / customers,
    meanL: area / duration,
    lambdaObserved: customers / duration,
    trace,
    responseTimes,
  };
}

export function quantile(values: Float64Array, q: number): number {
  const sorted = Float64Array.from(values).sort();
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[idx]!;
}
