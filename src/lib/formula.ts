/**
 * Makes the hero formula interactive.
 *
 * The page renders formulas from meta.json at build time; numbers marked with
 * \knob{id}{…} become draggable values bound to the demo's sliders, and
 * \out{id}{…} placeholders show computed results. Dragging a number, using the
 * arrow keys on it, or moving its slider all change the same value.
 */
import type { Slider } from './controls';
import { track } from './analytics';

export interface KnobSpec {
  slider: Slider;
  /** How the number is written inside the formula (may differ from the slider label). */
  format?: (v: number) => string;
}

export interface FormulaBinding {
  /** Recompute every \out{} value. Called automatically when a bound slider moves. */
  refresh(): void;
}

const DRAG_PX = 240; // pixels of horizontal drag that sweep the whole range

export function bindFormula(
  root: HTMLElement,
  knobs: Record<string, KnobSpec | Slider>,
  outputs: Record<string, () => string> = {},
): FormulaBinding {
  const scope = root.closest('article') ?? document;
  const specs: Record<string, KnobSpec> = {};
  for (const [id, k] of Object.entries(knobs)) specs[id] = 'slider' in k ? k : { slider: k };

  // Colour each parameter consistently across formula symbols, knobs and sliders.
  Object.keys(specs).forEach((id, i) => {
    const tone = `var(--ink-${(i % 4) + 1})`;
    scope.querySelectorAll<HTMLElement>(`[data-sym="${id}"], [data-knob="${id}"]`).forEach((el) => el.style.setProperty('--tone', tone));
    specs[id]!.slider.wrap.style.setProperty('--tone', tone);
    specs[id]!.slider.wrap.dataset.param = id;
  });

  const highlight = (id: string, on: boolean) => {
    scope.querySelectorAll<HTMLElement>(`[data-sym="${id}"], [data-knob="${id}"], [data-param="${id}"]`).forEach((el) =>
      el.classList.toggle('is-hot', on),
    );
  };

  for (const [id, spec] of Object.entries(specs)) {
    const { slider } = spec;
    const fmt = spec.format ?? ((v: number) => String(+v.toPrecision(3)));
    const els = [...scope.querySelectorAll<HTMLElement>(`[data-knob="${id}"]`)];
    const render = () => {
      for (const el of els) {
        el.textContent = fmt(slider.value);
        el.setAttribute('aria-valuenow', String(slider.value));
        el.setAttribute('aria-valuetext', fmt(slider.value));
      }
    };

    const { min, max, log, integer, step } = slider.options;
    const clamp = (v: number) => Math.min(max, Math.max(min, v));
    const snap = (v: number) => {
      if (integer) return Math.round(v);
      if (!log && step) return Math.round(v / step) * step;
      return v;
    };
    const nudge = (v: number, frac: number) => (log ? v * (max / min) ** frac : v + (max - min) * frac);

    for (const el of els) {
      el.classList.add('knob');
      el.tabIndex = 0;
      el.setAttribute('role', 'slider');
      el.setAttribute('aria-label', slider.options.label);
      el.setAttribute('aria-valuemin', String(min));
      el.setAttribute('aria-valuemax', String(max));
      el.title = 'Drag left or right';

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        el.classList.add('is-dragging');
        document.body.classList.add('is-scrubbing');
        const startX = e.clientX;
        const startV = slider.value;
        let moved = false;
        const move = (ev: PointerEvent) => {
          const next = clamp(snap(nudge(startV, (ev.clientX - startX) / DRAG_PX)));
          if (next !== slider.value) {
            if (!moved) track('demo_interact', { control: `formula-${id}` });
            moved = true;
            slider.set(next);
          }
        };
        const up = () => {
          el.classList.remove('is-dragging');
          document.body.classList.remove('is-scrubbing');
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerup', up);
          el.removeEventListener('pointercancel', up);
        };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
      });

      el.addEventListener('keydown', (e) => {
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        let next = clamp(snap(nudge(slider.value, dir * (e.shiftKey ? 0.1 : 0.01))));
        if (next === slider.value) next = clamp(slider.value + dir * (integer ? 1 : step || (max - min) / 100));
        slider.set(next);
      });

      el.addEventListener('pointerenter', () => highlight(id, true));
      el.addEventListener('pointerleave', () => highlight(id, false));
      el.addEventListener('focus', () => highlight(id, true));
      el.addEventListener('blur', () => highlight(id, false));
    }
    scope.querySelectorAll<HTMLElement>(`[data-sym="${id}"]`).forEach((el) => {
      el.addEventListener('pointerenter', () => highlight(id, true));
      el.addEventListener('pointerleave', () => highlight(id, false));
    });
    slider.wrap.addEventListener('pointerenter', () => highlight(id, true));
    slider.wrap.addEventListener('pointerleave', () => highlight(id, false));

    slider.onChange(render);
    render();
  }

  const outEls = Object.keys(outputs).map((id) => [id, [...scope.querySelectorAll<HTMLElement>(`[data-out="${id}"]`)]] as const);
  const refresh = () => {
    for (const [id, els] of outEls) {
      const text = outputs[id]!();
      for (const el of els) {
        el.textContent = text;
        el.classList.add('out');
      }
    }
  };
  Object.values(specs).forEach((s) => s.slider.onChange(refresh));
  refresh();
  scope.querySelectorAll('.formula').forEach((f) => f.classList.add('is-live'));
  return { refresh };
}
