export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;

export function num(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '—';
  return Number(v.toPrecision(digits)).toLocaleString('en-US');
}

export function ms(seconds: number): string {
  if (!Number.isFinite(seconds)) return '∞';
  const v = seconds * 1000;
  if (v >= 10_000) return `${num(v / 1000, 3)} s`;
  return `${num(v, 3)} ms`;
}

export function bytes(bits: number): string {
  const b = bits / 8;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${num(v, 3)} ${units[i]}`;
}
