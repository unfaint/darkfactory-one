/**
 * Tiny dependency-free SVG line chart used by every demo.
 * Keeps demos visually consistent and lets agents build charts without
 * pulling in a charting library.
 */

export type Scale = 'linear' | 'log';

export interface AxisOptions {
  label: string;
  domain: [number, number];
  scale?: Scale;
  format?: (v: number) => string;
  /** Explicit tick values; otherwise "nice" ticks are computed. */
  ticks?: number[];
}

export interface ChartOptions {
  ariaLabel: string;
  x: AxisOptions;
  y: AxisOptions;
  width?: number;
  height?: number;
}

export interface Series {
  id: string;
  points: Array<[number, number]>;
  /** Index into the categorical palette (0–4). */
  color?: number;
  dashed?: boolean;
  /** Draw as a step function (for time series of counts). */
  step?: boolean;
  /** Text drawn at the series' last point. Use only when that point is on screen. */
  label?: string;
  /** Text shown in the legend under the chart. */
  legend?: string;
  muted?: boolean;
}

export interface Marker {
  x: number;
  y: number;
  label?: string;
  color?: number;
}

export interface Chart {
  svg: SVGSVGElement;
  update(series: Series[], markers?: Marker[], yDomain?: [number, number]): void;
  setXDomain(domain: [number, number]): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(max > min)) return [min];
  const span = max - min;
  const rawStep = span / count;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / mag;
  const step = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
    ticks.push(Number(v.toPrecision(12)));
  }
  return ticks;
}

export function logTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  for (let e = Math.ceil(Math.log10(min)); e <= Math.floor(Math.log10(max)); e++) ticks.push(10 ** e);
  return ticks;
}

export function defaultFormat(v: number): string {
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 1e6) return `${+(v / 1e6).toPrecision(3)}M`;
  if (a >= 1e3) return `${+(v / 1e3).toPrecision(3)}k`;
  if (a < 1e-3) return v.toExponential(0);
  return `${+v.toPrecision(3)}`;
}

function makeScale(axis: AxisOptions, rangeMin: number, rangeMax: number) {
  const log = axis.scale === 'log';
  const f = (v: number) => (log ? Math.log10(Math.max(v, 1e-300)) : v);
  return (v: number) => {
    const [d0, d1] = axis.domain;
    const t = (f(v) - f(d0)) / (f(d1) - f(d0));
    return rangeMin + t * (rangeMax - rangeMin);
  };
}

export function createChart(container: HTMLElement, opts: ChartOptions): Chart {
  // Match the drawing width to the real container so text stays legible on phones.
  const baseW = opts.width ?? 640;
  const available = container.clientWidth || baseW;
  const W = Math.round(Math.max(340, Math.min(baseW, available)));
  const H = Math.round((opts.height ?? 340) * Math.max(0.8, W / baseW));
  const m = { top: 22, right: 26, bottom: 50, left: 58 };
  const uid = Math.random().toString(36).slice(2);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', class: 'chart' });
  svg.setAttribute('aria-label', opts.ariaLabel);
  const defs = el('defs');
  const clip = el('clipPath', { id: `clip-${uid}` });
  clip.append(el('rect', { x: m.left, y: m.top - 6, width: W - m.left - m.right + 6, height: H - m.top - m.bottom + 6 }));
  // Hand-drawn wobble: a little turbulence displaces every ink stroke (text is left crisp).
  const rough = el('filter', { id: `rough-${uid}`, x: '-5%', y: '-5%', width: '110%', height: '110%' });
  rough.append(
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.02, numOctaves: 1, seed: 3, result: 'noise' }),
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'noise', scale: 1.6, xChannelSelector: 'R', yChannelSelector: 'G' }),
  );
  const arrow = el('marker', { id: `arrow-${uid}`, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse' });
  arrow.append(el('path', { d: 'M1,1 L9,5 L1,9', class: 'arrowhead', fill: 'none' }));
  defs.append(clip, rough, arrow);

  const ink = el('g', { filter: `url(#rough-${uid})` });
  const axes = el('g', { class: 'axes' });
  const plot = el('g', { 'clip-path': `url(#clip-${uid})` });
  ink.append(axes, plot);
  const text = el('g', { class: 'chart-text' });
  const overlay = el('g', { class: 'markers' });
  svg.append(defs, ink, text, overlay);
  const legend = document.createElement('div');
  legend.className = 'legend';
  container.append(svg, legend);

  const x = { ...opts.x };
  const y = { ...opts.y };

  function txt(parent: SVGElement, content: string, attrs: Record<string, string | number>) {
    const t = el('text', attrs);
    t.textContent = content;
    parent.append(t);
    return t;
  }

  function drawAxes() {
    axes.replaceChildren();
    text.replaceChildren();
    const sx = makeScale(x, m.left, W - m.right);
    const sy = makeScale(y, H - m.bottom, m.top);
    const xt = x.ticks ?? (x.scale === 'log' ? logTicks(...x.domain) : niceTicks(...x.domain, 6));
    const yt = y.ticks ?? (y.scale === 'log' ? logTicks(...y.domain) : niceTicks(...y.domain, 5));
    const xf = x.format ?? defaultFormat;
    const yf = y.format ?? defaultFormat;
    const x0 = m.left;
    const y0 = H - m.bottom;
    for (const t of yt) {
      const py = sy(t);
      if (py < m.top - 1 || py > y0 + 1) continue;
      axes.append(el('line', { x1: x0 - 5, x2: x0, y1: py, y2: py, class: 'axis' }));
      if (Math.abs(py - y0) > 1) axes.append(el('line', { x1: x0, x2: W - m.right, y1: py, y2: py, class: 'grid' }));
      txt(text, yf(t), { x: x0 - 9, y: py, class: 'tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' });
    }
    for (const t of xt) {
      const px = sx(t);
      if (px < x0 - 1 || px > W - m.right + 1) continue;
      axes.append(el('line', { x1: px, x2: px, y1: y0, y2: y0 + 5, class: 'axis' }));
      txt(text, xf(t), { x: px, y: y0 + 19, class: 'tick', 'text-anchor': 'middle' });
    }
    axes.append(el('line', { x1: x0, x2: W - m.right + 14, y1: y0, y2: y0, class: 'axis', 'marker-end': `url(#arrow-${uid})` }));
    axes.append(el('line', { x1: x0, x2: x0, y1: y0, y2: m.top - 14, class: 'axis', 'marker-end': `url(#arrow-${uid})` }));
    txt(text, x.label, { x: W - m.right, y: H - 10, class: 'axis-label', 'text-anchor': 'end' });
    txt(text, y.label, { x: x0 + 10, y: m.top - 6, class: 'axis-label', 'text-anchor': 'start' });
  }

  let last: { series: Series[]; markers: Marker[] } = { series: [], markers: [] };

  function draw() {
    drawAxes();
    const sx = makeScale(x, m.left, W - m.right);
    const sy = makeScale(y, H - m.bottom, m.top);
    const clampY = (v: number) => Math.max(-1e4, Math.min(1e4, v));
    plot.replaceChildren();
    for (const s of last.series) {
      const pts = s.points.filter(([px, py]) => Number.isFinite(px) && Number.isFinite(py));
      if (pts.length === 0) continue;
      let d = '';
      pts.forEach(([px, py], i) => {
        const X = sx(px).toFixed(2);
        const Y = clampY(sy(py)).toFixed(2);
        if (i === 0) d += `M${X},${Y}`;
        else if (s.step) d += `H${X}V${Y}`;
        else d += `L${X},${Y}`;
      });
      const cls = ['series', `c${s.color ?? 0}`, s.dashed ? 'dashed' : '', s.muted ? 'muted' : ''].join(' ');
      const path = el('path', { d, class: cls, fill: 'none' });
      path.dataset.series = s.id;
      plot.append(path);
      if (s.label) {
        const [lx, ly] = pts[pts.length - 1]!;
        txt(text, s.label, {
          x: Math.min(sx(lx), W - m.right) - 4,
          y: Math.max(m.top + 10, clampY(sy(ly)) - 8),
          class: `series-label c${s.color ?? 0}`,
          'text-anchor': 'end',
        });
      }
    }
    legend.replaceChildren(
      ...last.series
        .filter((s) => s.legend)
        .map((s) => {
          const item = document.createElement('span');
          item.className = `legend-item${s.dashed ? ' dashed' : ''}`;
          item.style.setProperty('--swatch', `var(--c${s.color ?? 0})`);
          item.textContent = s.legend!;
          return item;
        }),
    );
    overlay.replaceChildren();
    for (const mk of last.markers) {
      if (!Number.isFinite(mk.x) || !Number.isFinite(mk.y)) continue;
      const cx = sx(mk.x);
      const cy = sy(mk.y);
      if (cy < m.top || cy > H - m.bottom) continue;
      // dashed leader lines down to the axes, like a construction line on paper
      const guides = el('g', { class: 'guides', filter: `url(#rough-${uid})` });
      guides.append(
        el('line', { x1: cx, x2: cx, y1: cy, y2: H - m.bottom, class: 'guide' }),
        el('line', { x1: m.left, x2: cx, y1: cy, y2: cy, class: 'guide' }),
      );
      overlay.append(guides);
      overlay.append(el('circle', { cx, cy, r: 4.5, class: `marker c${mk.color ?? 0}` }));
      if (mk.label) {
        const right = cx < W - 170;
        txt(overlay, mk.label, {
          x: right ? cx + 10 : cx - 10,
          y: cy - 10,
          class: 'marker-label',
          'text-anchor': right ? 'start' : 'end',
        });
      }
    }
  }

  return {
    svg,
    update(series, markers = [], yDomain) {
      if (yDomain) y.domain = yDomain;
      last = { series, markers };
      draw();
    },
    setXDomain(domain) {
      x.domain = domain;
      draw();
    },
  };
}
