/**
 * Build-time LaTeX rendering (KaTeX → static HTML, no client-side KaTeX).
 *
 * Macros for live formulas:
 *   \sym{id}{tex}   a symbol tied to parameter `id` (coloured, highlights with it)
 *   \knob{id}{tex}  a draggable number bound to parameter `id`; shows `tex` until JS runs
 *   \out{id}{tex}   a computed value filled in by the demo; shows `tex` until JS runs
 */
import katex from 'katex';

export const MACROS: Record<string, string> = {
  '\\sym': '\\htmlData{sym=#1}{#2}',
  '\\knob': '\\htmlData{knob=#1}{#2}',
  '\\out': '\\htmlData{out=#1}{#2}',
};

export function renderTex(tex: string, displayMode = true): string {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: true,
    // htmlData is only used through the macros above, on trusted repo content.
    trust: (ctx) => ctx.command === '\\htmlData',
    strict: 'ignore',
    macros: { ...MACROS },
    output: 'html',
  });
}
