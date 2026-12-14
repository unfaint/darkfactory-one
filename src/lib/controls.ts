/**
 * Shared UI building blocks for demos: sliders, readouts, panels.
 * Contract used by e2e gates:
 *   - every slider is an <input type="range"> inside .control
 *   - every live number is an element with [data-readout]
 */
import { track } from './analytics';

export interface SliderOptions {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  step?: number;
  /** Logarithmic mapping (min must be > 0). */
  log?: boolean;
  /** Round the mapped value to an integer. */
  integer?: boolean;
  format?: (v: number) => string;
  hint?: string;
}

export interface Slider {
  readonly value: number;
  set(v: number): void;
  input: HTMLInputElement;
  /** The .control wrapper (used for highlighting the linked formula symbol). */
  wrap: HTMLElement;
  options: SliderOptions;
  onChange(cb: (v: number) => void): void;
}

const LOG_RES = 1000;

export function slider(parent: HTMLElement, o: SliderOptions): Slider {
  const wrap = document.createElement('div');
  wrap.className = 'control';
  const label = document.createElement('label');
  label.htmlFor = o.id;
  const name = document.createElement('span');
  name.className = 'control-name';
  name.textContent = o.label;
  const out = document.createElement('output');
  out.htmlFor = o.id;
  label.append(name, out);
  const input = document.createElement('input');
  input.type = 'range';
  input.id = o.id;
  if (o.log) {
    input.min = '0';
    input.max = String(LOG_RES);
    input.step = '1';
  } else {
    input.min = String(o.min);
    input.max = String(o.max);
    input.step = String(o.step ?? (o.max - o.min) / 100);
  }
  wrap.append(label, input);
  if (o.hint) {
    const h = document.createElement('small');
    h.textContent = o.hint;
    wrap.append(h);
  }
  parent.append(wrap);

  const fmt = o.format ?? ((v: number) => String(v));
  const toValue = (raw: number) => {
    let v = o.log ? o.min * (o.max / o.min) ** (raw / LOG_RES) : raw;
    if (o.integer) v = Math.round(v);
    return v;
  };
  const toRaw = (v: number) => (o.log ? (Math.log(v / o.min) / Math.log(o.max / o.min)) * LOG_RES : v);

  let value = o.value;
  const listeners: Array<(v: number) => void> = [];
  let tracked = false;

  const render = () => {
    out.textContent = fmt(value);
    input.setAttribute('aria-valuetext', fmt(value));
  };

  input.value = String(toRaw(value));
  render();
  input.addEventListener('input', () => {
    value = toValue(Number(input.value));
    render();
    if (!tracked) {
      tracked = true;
      track('demo_interact', { control: o.id });
    }
    listeners.forEach((cb) => cb(value));
  });

  return {
    get value() {
      return value;
    },
    set(v: number) {
      value = v;
      input.value = String(toRaw(v));
      render();
      listeners.forEach((cb) => cb(value));
    },
    input,
    wrap,
    options: o,
    onChange(cb) {
      listeners.push(cb);
    },
  };
}

export interface Readout {
  set(text: string, tone?: 'good' | 'warn' | 'bad'): void;
  el: HTMLElement;
}

export function readouts(parent: HTMLElement, items: Array<{ id: string; label: string }>): Record<string, Readout> {
  const grid = document.createElement('div');
  grid.className = 'readouts';
  const result: Record<string, Readout> = {};
  for (const it of items) {
    const card = document.createElement('div');
    card.className = 'readout';
    const l = document.createElement('div');
    l.className = 'readout-label';
    l.textContent = it.label;
    const v = document.createElement('div');
    v.className = 'readout-value';
    v.dataset.readout = it.id;
    v.setAttribute('aria-live', 'polite');
    card.append(l, v);
    grid.append(card);
    result[it.id] = {
      el: v,
      set(text, tone) {
        v.textContent = text;
        if (tone) v.dataset.tone = tone;
        else delete v.dataset.tone;
      },
    };
  }
  parent.append(grid);
  return result;
}

export function panel(parent: HTMLElement, title?: string): HTMLElement {
  const p = document.createElement('section');
  p.className = 'panel';
  if (title) {
    const h = document.createElement('h3');
    h.textContent = title;
    p.append(h);
  }
  parent.append(p);
  return p;
}

export function button(parent: HTMLElement, text: string, onClick: () => void, variant: 'primary' | 'ghost' = 'primary') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `btn ${variant}`;
  b.textContent = text;
  b.addEventListener('click', onClick);
  parent.append(b);
  return b;
}

export function div(parent: HTMLElement, className: string, text?: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = className;
  if (text !== undefined) d.textContent = text;
  parent.append(d);
  return d;
}
