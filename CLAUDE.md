# Tradeoff Lab: instructions for agents

This repository is a **dark factory experiment**: a catalog of interactive
explanations ("explorables") of laws and data structures from software
engineering, built and maintained increasingly by agents. Read
`docs/FACTORY.md` for the automation roadmap.

Site: Astro (static) + TypeScript. No UI framework, no charting library.
Every page must work as plain static files on a CDN.

## Commands

```bash
npm run dev          # local dev server
npm run gates        # ALL quality gates; must pass before any PR is merged
npm run check:demos  # structural checks only
npm test             # unit + property tests (vitest + fast-check)
npm run test:e2e     # Playwright on the built site (run `npm run build` first)
```

## Anatomy of a demo

Every demo lives in `src/demos/<slug>/` and is picked up automatically.

| File | Purpose | Rules |
|---|---|---|
| `model.ts` | The math / simulation | Pure functions, no DOM. Validate inputs and throw `RangeError`. Use `src/lib/rng.ts` for randomness so results are reproducible. |
| `model.test.ts` | Proof the math is right | Known textbook values **and** fast-check properties (bounds, monotonicity, invariants). If there is a simulation, test it against the closed form. |
| `view.ts` | The interactive widget | `export function mount(root: HTMLElement)`. Build with `src/lib/controls.ts` and `src/lib/plot.ts`. No npm imports. Every slider must change at least one `[data-readout]`. Bind the hero formula with `bindFormula()` from `src/lib/formula.ts`. |
| `content.md` | The explanation | ≥ 400 words, no H1. Must include `## What to try above` with concrete things to do in the widget. Formulas are LaTeX math: `$…$` inline, `$$…$$` display. No code blocks. |
| `meta.json` | Metadata | See existing demos. ≥ 2 quiz questions with explanations, ≥ 2 related slugs, ≥ 1 https source, description 80–170 chars, ≥ 1 hero formula (below). |

### The hero formula

Every demo opens with its law typeset large (`meta.formulas[].tex`). It is one
formula, not a symbolic line plus a numeric copy: the current values are
pencilled under their symbols and the result follows the final `=`. Write LaTeX
with these extra macros (defined in `src/lib/tex.ts`):

- `\knob{id}{tex}`: a parameter symbol with its value written underneath. Drag it to
  change the value. Use it on **one** occurrence that sits on the main line, not in an
  exponent or a numerator (rewrite `\frac{S}{1-\rho}` as `S \cdot \frac{1}{1-\rho}`).
- `\sym{id}{tex}`: any other occurrence of the same parameter: coloured and draggable, no value.
- `\note{id}{tex}`: a derived quantity with its computed value written underneath.
- `\out{id}{tex}`: the result.

Bind them in `view.ts` with `bindFormula(root, { id: slider }, { id: () => text })`.
Dragging a symbol, pressing arrow keys on it and moving its slider all change the
same value. Wide formulas shrink to fit on phones automatically.

### Visual style: a paper page

Ink diagrams, pencil annotations and typeset maths on paper. When adding UI:

- No coloured boxes, cards or bordered panels. Separate with whitespace and thin rules (`--rule`).
- Black ink for structure. Coloured inks (`--ink-1…4`) only for parameters and highlights.
- Handwriting (`--hand`) only for annotations: chart labels, readout values, hints, panel titles.
- Charts come from `src/lib/plot.ts`; don't style SVG by hand in a demo.

Use `src/demos/amdahls-law/` as the reference implementation.

### Writing standard

- Audience: working software engineers. Plain language, short sentences, concrete numbers.
- Lead with the intuition, then the formula, then "what to try", then practice, then limits of the model.
- Every number in the text must match what the widget shows. Verify claims with the model.
- Cite primary sources where possible (DOI links).
- Quiz questions test intuition, not memorisation. Explain why the answer is right.

### Turning a planned stub into a demo

`src/data/planned.json` lists "coming soon" stubs. When you build one, keep the
same slug (URLs and inbound links stay valid). The stub disappears from the
planned list automatically once `src/demos/<slug>/meta.json` exists.

## Protected paths: do not modify

These files define the gates the factory is judged by. Changing them requires a
human. If you believe one is wrong, open an issue instead.

- `.github/**`
- `tests/e2e/**`
- `scripts/check-demos.ts`
- `playwright.config.ts`, `vitest.config.ts`
- `CLAUDE.md`, `docs/FACTORY.md`

Never weaken, skip or delete a test to make a change pass.

## Before opening a PR

1. `npm run gates` passes locally.
2. One demo (or one focused fix) per PR.
3. PR description: what changed, why (link the signal or issue), and anything
   you were unsure about.
