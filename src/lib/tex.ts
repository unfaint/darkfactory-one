/**
 * Build-time LaTeX rendering (KaTeX → static HTML, no client-side KaTeX).
 *
 * One formula carries both the law and the current numbers:
 *   \knob{id}{tex}  a parameter symbol with its current value pencilled underneath;
 *                   drag it to change the value (use on one legible occurrence)
 *   \sym{id}{tex}   another occurrence of the same parameter: coloured and draggable, no value
 *   \note{id}{tex}  a derived quantity with its computed value pencilled underneath
 *   \out{id}{tex}   the result, e.g. after the final "="; shows `tex` until JS runs
 */
import katex from 'katex';

export const MACROS: Record<string, string> = {
  '\\sym': '\\htmlData{sym=#1}{#2}',
  // \mathclap: the pencilled value must not widen the symbol (keeps the formula's own spacing);
  // the invisible \rule adds a little depth so a value in a numerator clears the fraction bar.
  '\\knob': '\\htmlData{knob=#1}{\\underset{\\mathclap{\\htmlData{val=#1}{\\phantom{0}}}\\rule[-0.35em]{0pt}{0pt}}{#2}}',
  '\\note': '\\underset{\\mathclap{\\htmlData{out=#1,note=1}{\\phantom{0}}}\\rule[-0.35em]{0pt}{0pt}}{#2}',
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
