import { createChart } from '../../lib/plot';
import { button, div, panel, readouts, slider } from '../../lib/controls';
import { bytes, num, pct } from '../../lib/format';
import { track } from '../../lib/analytics';
import { bindFormula } from '../../lib/formula';
import { BloomFilter, falsePositiveRate, optimalK } from './model';

const PRESET = ['apple', 'banana', 'cherry', 'grape', 'lemon'];

export function mount(root: HTMLElement) {
  mountSizing(root);
  mountPlayground(root);
}

function mountPlayground(root: HTMLElement) {
  const p = panel(root, 'Bit by bit');
  const controls = div(p, 'controls');
  const mS = slider(controls, { id: 'bf-m', label: 'Bits m', min: 8, max: 64, step: 1, value: 32, integer: true, format: (v) => `${v} bits` });
  const kS = slider(controls, { id: 'bf-k', label: 'Hash functions k', min: 1, max: 6, step: 1, value: 3, integer: true, format: String });

  const form = document.createElement('form');
  form.className = 'bf-form';
  form.innerHTML = `
    <label class="sr-only" for="bf-input">Word</label>
    <input id="bf-input" type="text" autocomplete="off" placeholder="Type a word…" maxlength="40" />
    <button type="submit" class="btn primary">Add to set</button>`;
  p.append(form);
  const input = form.querySelector('input') as HTMLInputElement;
  const actions = div(p, 'bf-actions');
  button(actions, `Add ${PRESET.length} fruits`, () => {
    PRESET.forEach((w) => items.add(w));
    rebuild();
  }, 'ghost');
  button(actions, 'Clear', () => {
    items.clear();
    rebuild();
  }, 'ghost');

  const grid = div(p, 'bitgrid');
  grid.setAttribute('role', 'list');
  grid.setAttribute('aria-label', 'Bit array');
  const verdict = div(p, 'bf-verdict');
  verdict.dataset.readout = 'verdict';
  verdict.setAttribute('aria-live', 'polite');
  const members = div(p, 'bf-members');
  const stats = readouts(p, [
    { id: 'pg-items', label: 'Items in set' },
    { id: 'pg-fill', label: 'Bits set to 1' },
    { id: 'pg-fpr', label: 'Expected false positives' },
  ]);

  const items = new Set<string>(PRESET);
  let bf = new BloomFilter(mS.value, kS.value);

  function rebuild() {
    bf = new BloomFilter(mS.value, kS.value);
    items.forEach((w) => bf.add(w));
    render();
  }

  function render() {
    const word = input.value.trim().toLowerCase();
    const probe = word ? new Set(bf.positions(word)) : new Set<number>();
    grid.replaceChildren();
    for (let i = 0; i < bf.m; i++) {
      const cell = document.createElement('div');
      cell.className = 'bit';
      cell.setAttribute('role', 'listitem');
      if (bf.bits[i]) cell.classList.add('on');
      if (probe.has(i)) cell.classList.add(bf.bits[i] ? 'probe-hit' : 'probe-miss');
      cell.textContent = String(i);
      cell.title = `bit ${i}: ${bf.bits[i] ? 1 : 0}`;
      grid.append(cell);
    }

    if (!word) {
      verdict.textContent = 'Type a word to see which bits it maps to.';
      verdict.dataset.tone = '';
    } else {
      const positions = bf.positions(word).join(', ');
      if (items.has(word)) {
        verdict.textContent = `“${word}” → bits ${positions}. It is in the set: all its bits are 1.`;
        verdict.dataset.tone = 'good';
      } else if (bf.has(word)) {
        verdict.textContent = `“${word}” → bits ${positions}. All are 1, so the filter says “probably yes”, but it was never added: a false positive.`;
        verdict.dataset.tone = 'warn';
      } else {
        verdict.textContent = `“${word}” → bits ${positions}. At least one bit is 0, so it is definitely not in the set.`;
        verdict.dataset.tone = 'bad';
      }
    }

    members.textContent = items.size ? `In the set: ${[...items].join(', ')}` : 'The set is empty.';
    const fpr = falsePositiveRate(bf.m, items.size, bf.k);
    stats['pg-items']!.set(String(items.size));
    stats['pg-fill']!.set(`${bf.bits.reduce((a, b) => a + b, 0)} of ${bf.m}`);
    stats['pg-fpr']!.set(pct(fpr, 1), fpr < 0.05 ? 'good' : fpr < 0.2 ? 'warn' : 'bad');
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const word = input.value.trim().toLowerCase();
    if (!word) return;
    items.add(word);
    bf.add(word);
    track('demo_interact', { control: 'bf-add' });
    render();
  });
  input.addEventListener('input', render);
  mS.onChange(rebuild);
  kS.onChange(rebuild);
  rebuild();
}

function mountSizing(root: HTMLElement) {
  const p = panel(root, 'Sizing calculator');
  const controls = div(p, 'controls');
  const nS = slider(controls, {
    id: 'bf-n',
    label: 'Items n',
    min: 100,
    max: 1e9,
    value: 1e6,
    log: true,
    integer: true,
    format: (v) => num(v, 3),
  });
  const bpi = slider(controls, { id: 'bf-bpi', label: 'Bits per item (m / n)', min: 1, max: 24, step: 0.5, value: 10, format: (v) => String(v) });
  const kS = slider(controls, { id: 'bf-size-k', label: 'Hash functions k', min: 1, max: 20, step: 1, value: 7, integer: true, format: String });
  const auto = div(controls, 'control checkbox');
  auto.innerHTML = `<label><input type="checkbox" id="bf-auto-k" checked> Use optimal k</label>`;
  const autoK = auto.querySelector('input') as HTMLInputElement;

  const out = readouts(p, [
    { id: 'memory', label: 'Memory' },
    { id: 'fpr', label: 'False-positive rate' },
    { id: 'kopt', label: 'Optimal k' },
    { id: 'one-in', label: 'Wrong “yes” about' },
  ]);

  const chart = createChart(p, {
    ariaLabel: 'False-positive rate as a function of the number of hash functions',
    x: { label: 'Hash functions k', domain: [1, 20] },
    y: { label: 'False-positive rate (log)', domain: [1e-8, 1], scale: 'log', format: (v) => `${+(v * 100).toPrecision(2)}%` },
    height: 280,
  });

  function update() {
    const n = nS.value;
    const m = Math.round(n * bpi.value);
    const kopt = optimalK(m, n);
    if (autoK.checked && kS.value !== kopt) {
      kS.set(kopt);
      return; // set() re-triggers update
    }
    const k = kS.value;
    const fpr = falsePositiveRate(m, n, k);
    out.memory!.set(bytes(m));
    out.fpr!.set(pct(fpr, fpr < 0.001 ? 4 : 2), fpr < 0.01 ? 'good' : fpr < 0.05 ? 'warn' : 'bad');
    out.kopt!.set(String(kopt));
    out['one-in']!.set(`1 in ${num(1 / fpr, 3)}`);

    const pts: Array<[number, number]> = [];
    for (let kk = 1; kk <= 20; kk += 0.25) pts.push([kk, falsePositiveRate(m, n, kk)]);
    const minY = Math.min(...pts.map(([, y]) => y));
    const floor = 10 ** Math.floor(Math.log10(Math.max(minY, 1e-12)) - 0.5);
    chart.update(
      [{ id: 'fpr', points: pts, color: 0 }],
      [
        { x: kopt, y: falsePositiveRate(m, n, kopt), label: `optimal k = ${kopt}`, color: 1 },
        ...(k !== kopt ? [{ x: k, y: fpr, label: `k = ${k}`, color: 2 }] : []),
      ],
      [floor, 1],
    );
  }

  bindFormula(
    root,
    {
      k: { slider: kS, format: String },
      b: { slider: bpi, format: (v) => String(v) },
    },
    {
      fpr: () => {
        const f = falsePositiveRate(Math.round(nS.value * bpi.value), nS.value, kS.value);
        return pct(f, f < 0.001 ? 4 : 2);
      },
      kopt: () => String(optimalK(Math.round(nS.value * bpi.value), nS.value)),
    },
  );

  nS.onChange(update);
  bpi.onChange(update);
  kS.onChange(() => {
    if (kS.value !== optimalK(Math.round(nS.value * bpi.value), nS.value)) autoK.checked = false;
    update();
  });
  autoK.addEventListener('change', update);
  update();
}
