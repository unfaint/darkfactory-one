import { createChart } from '../../lib/plot';
import { button, div, panel, readouts, slider } from '../../lib/controls';
import { ms, num, pct } from '../../lib/format';
import { bindFormula } from '../../lib/formula';
import { mm1, quantile, responseTimePercentile, simulate } from './model';

const TRACE_SECONDS = 60;
const SIM_CUSTOMERS = 20_000;

export function mount(root: HTMLElement) {
  const controls = panel(root);
  controls.classList.add('controls');
  const service = slider(controls, {
    id: 'service-time',
    label: 'Average service time',
    min: 0.01,
    max: 1,
    value: 0.1,
    log: true,
    format: (v) => ms(v),
    hint: 'How long one request takes when nobody is in front of it.',
  });
  const load = slider(controls, {
    id: 'utilization',
    label: 'Utilisation ρ (busy time)',
    min: 0,
    max: 0.99,
    step: 0.01,
    value: 0.7,
    format: (v) => pct(v, 0),
    hint: 'Arrival rate as a share of what the server can handle.',
  });

  const out = readouts(root, [
    { id: 'rate', label: 'Arrivals' },
    { id: 'mean', label: 'Mean latency' },
    { id: 'p99', label: 'p99 latency' },
    { id: 'L', label: 'Requests in system (avg)' },
  ]);

  const curvePanel = panel(root, 'Latency vs utilisation');
  const curve = createChart(curvePanel, {
    ariaLabel: 'Mean and p99 latency as a function of utilisation',
    x: { label: 'Utilisation', domain: [0, 1], format: (v) => pct(v, 0) },
    y: { label: 'Latency (× service time)', domain: [0, 50], format: (v) => `${num(v, 2)}×` },
  });

  const simPanel = panel(root, `Simulation: ${TRACE_SECONDS} seconds of traffic`);
  const simChart = createChart(simPanel, {
    ariaLabel: 'Simulated number of requests in the system over time',
    x: { label: 'Time (s)', domain: [0, TRACE_SECONDS] },
    y: { label: 'Requests in system', domain: [0, 10] },
    height: 240,
  });
  const simFooter = div(simPanel, 'panel-footer');
  const little = div(simFooter, 'little-check');
  let seed = 1;
  button(simFooter, 'New random run', () => {
    seed++;
    update();
  }, 'ghost');

  function update() {
    const s = service.value;
    const mu = 1 / s;
    const rho = load.value;
    const lambda = rho * mu;
    const q = mm1(lambda, mu);

    // Theory curves, in units of service time so the shape is size-independent.
    const pts = (f: (r: number) => number) => {
      const res: Array<[number, number]> = [];
      for (let i = 0; i <= 200; i++) {
        const r = (i / 200) * 0.995;
        res.push([r, f(r)]);
      }
      return res;
    };
    const meanCurve = pts((r) => 1 / (1 - r));
    const p99Curve = pts((r) => responseTimePercentile(r, 1, 0.99));
    const yMax = Math.max(50, Math.min(responseTimePercentile(rho, 1, 0.99) * 1.2, 500));
    curve.update(
      [
        { id: 'p99', points: p99Curve, color: 2, legend: 'p99 latency' },
        { id: 'mean', points: meanCurve, color: 0, legend: 'mean latency' },
      ],
      [
        { x: rho, y: 1 / (1 - rho), label: `mean ${ms(q.W)}`, color: 0 },
        { x: rho, y: responseTimePercentile(rho, 1, 0.99), label: `p99 ${ms(responseTimePercentile(lambda, mu, 0.99))}`, color: 2 },
      ],
      [0, yMax],
    );

    out.rate!.set(`${num(lambda)} req/s`);
    const slow = q.W / s;
    out.mean!.set(ms(q.W), slow < 2 ? 'good' : slow < 5 ? 'warn' : 'bad');
    out.p99!.set(ms(responseTimePercentile(lambda, mu, 0.99)), slow < 2 ? 'good' : slow < 5 ? 'warn' : 'bad');
    out.L!.set(num(q.L));

    if (lambda > 0) {
      const sim = simulate(lambda, mu, SIM_CUSTOMERS, seed, TRACE_SECONDS);
      const peak = sim.trace.reduce((m, [, n]) => Math.max(m, n), 0);
      simChart.update([{ id: 'in-system', points: sim.trace, step: true, color: 0 }], [], [0, Math.max(5, peak + 1)]);
      little.innerHTML =
        `Measured over ${num(SIM_CUSTOMERS)} simulated requests: ` +
        `<strong>L = ${num(sim.meanL)}</strong> and <strong>λ·W = ${num(sim.lambdaObserved)} × ${ms(sim.meanW)} = ${num(
          sim.lambdaObserved * sim.meanW,
        )}</strong>. ` +
        `Measured p99: ${ms(quantile(sim.responseTimes, 0.99))}.`;
    } else {
      simChart.update([{ id: 'in-system', points: [[0, 0], [TRACE_SECONDS, 0]], step: true }], [], [0, 5]);
      little.textContent = 'No traffic, no queue.';
    }
  }

  const theory = () => mm1(load.value / service.value, 1 / service.value);
  bindFormula(
    root,
    {
      s: { slider: service, format: (v) => ms(v) },
      rho: { slider: load, format: (v) => v.toFixed(2) },
    },
    {
      w: () => ms(theory().W),
      lambda: () => `${num(load.value / service.value)}/s`,
      l: () => num(theory().L),
    },
  );

  service.onChange(update);
  load.onChange(update);
  update();
}
