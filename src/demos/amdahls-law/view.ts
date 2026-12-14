import { createChart, type Series } from '../../lib/plot';
import { div, panel, readouts, slider } from '../../lib/controls';
import { num, pct } from '../../lib/format';
import { bindFormula } from '../../lib/formula';
import { curve, efficiency, gustafson, maxSpeedup, speedup, timeBreakdown, workersForFractionOfMax } from './model';

const N_MAX = 4096;

export function mount(root: HTMLElement) {
  const controls = panel(root);
  controls.classList.add('controls');
  const p = slider(controls, {
    id: 'parallel-fraction',
    label: 'Parallel fraction p',
    min: 0,
    max: 0.999,
    step: 0.001,
    value: 0.95,
    format: (v) => pct(v),
    hint: 'Share of the single-core runtime that can be split across workers.',
  });
  const n = slider(controls, {
    id: 'workers',
    label: 'Workers n',
    min: 1,
    max: N_MAX,
    value: 64,
    log: true,
    integer: true,
    format: (v) => `${v} ${v === 1 ? 'core' : 'cores'}`,
  });
  const scaledWrap = div(controls, 'control checkbox');
  scaledWrap.innerHTML = `<label><input type="checkbox" id="show-gustafson"> Compare with Gustafson’s law (problem grows with n)</label>`;
  const showG = scaledWrap.querySelector('input') as HTMLInputElement;

  const out = readouts(root, [
    { id: 'speedup', label: 'Speedup' },
    { id: 'max', label: 'Ceiling (n → ∞)' },
    { id: 'efficiency', label: 'Efficiency per core' },
    { id: 'n90', label: 'Cores for 90% of ceiling' },
  ]);

  const chartPanel = panel(root);
  const chart = createChart(chartPanel, {
    ariaLabel: 'Speedup versus number of workers',
    x: { label: 'Workers (log scale)', domain: [1, N_MAX], scale: 'log', ticks: [1, 4, 16, 64, 256, 1024, 4096] },
    y: { label: 'Speedup ×', domain: [0, 25] },
  });

  const timePanel = panel(root, 'Where the time goes');
  const bars = div(timePanel, 'timebars');
  const bar1 = div(bars, 'timebar');
  const barN = div(bars, 'timebar');
  div(timePanel, 'timebar-legend', 'Red hatching: serial work that cannot be split. Blue: work shared across the cores.');

  function renderBar(target: HTMLElement, label: string, serial: number, parallel: number) {
    const sp = serial * 100;
    const pp = parallel * 100;
    target.innerHTML = `
      <div class="timebar-label">${label}</div>
      <div class="timebar-track">
        <div class="seg serial" style="width:${sp}%"></div>
        <div class="seg parallel" style="width:${pp}%"></div>
      </div>
      <div class="timebar-total">${num((serial + parallel) * 100, 3)}% of original</div>`;
  }

  function update() {
    const pv = p.value;
    const nv = n.value;
    const s = speedup(pv, nv);
    const cap = maxSpeedup(pv);
    const yMax = Math.min(N_MAX, Math.max(2, (showG.checked ? Math.max(cap, gustafson(pv, nv)) : cap) * 1.15));

    const series: Series[] = [
      { id: 'ideal', points: [[1, 1], [N_MAX, N_MAX]], color: 4, dashed: true, legend: 'perfect scaling (speedup = n)' },
      { id: 'amdahl', points: curve(pv, N_MAX), color: 0, legend: 'Amdahl’s law' },
    ];
    if (Number.isFinite(cap)) {
      series.push({ id: 'ceiling', points: [[1, cap], [N_MAX, cap]], color: 2, dashed: true, label: `ceiling ${num(cap)}×`, legend: 'ceiling 1 / (1 − p)' });
    }
    if (showG.checked) {
      series.push({ id: 'gustafson', points: curve(pv, N_MAX, 120, gustafson), color: 1, legend: 'Gustafson’s law (scaled problem)' });
    }
    chart.update(series, [{ x: nv, y: s, label: `${num(s)}× on ${nv} cores` }], [0, yMax]);

    out.speedup!.set(`${num(s)}×`);
    out.max!.set(Number.isFinite(cap) ? `${num(cap)}×` : '∞');
    const eff = efficiency(pv, nv);
    out.efficiency!.set(pct(eff, 0), eff > 0.75 ? 'good' : eff > 0.4 ? 'warn' : 'bad');
    const n90 = workersForFractionOfMax(pv, 0.9);
    out.n90!.set(Number.isFinite(n90) ? `${num(Math.ceil(n90))} cores` : '∞');

    const t1 = timeBreakdown(pv, 1);
    const tn = timeBreakdown(pv, nv);
    renderBar(bar1, '1 core', t1.serial, t1.parallel);
    renderBar(barN, `${nv} cores`, tn.serial, tn.parallel);
  }

  bindFormula(
    root,
    {
      p: { slider: p, format: (v) => String(+v.toFixed(3)) },
      n: { slider: n, format: (v) => String(v) },
    },
    { speedup: () => `${num(speedup(p.value, n.value))}×` },
  );

  p.onChange(update);
  n.onChange(update);
  showG.addEventListener('change', update);
  update();
}
