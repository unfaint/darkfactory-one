/**
 * Structural gate for demos. Fails CI if any demo folder breaks the
 * standard described in CLAUDE.md. Run: npm run check:demos
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderTex } from '../src/lib/tex.ts';

const DEMOS = 'src/demos';
const REQUIRED = ['meta.json', 'content.md', 'model.ts', 'model.test.ts', 'view.ts'];
const CATEGORIES = ['performance', 'queueing', 'data-structures', 'distributed', 'reliability'];
const MIN_WORDS = 400;

const errors: string[] = [];
const fail = (slug: string, msg: string) => errors.push(`${slug}: ${msg}`);

const planned: Array<{ slug: string; category: string }> = JSON.parse(readFileSync('src/data/planned.json', 'utf8'));
const dirs = readdirSync(DEMOS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const known = new Set([...dirs, ...planned.map((p) => p.slug)]);

for (const p of planned) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) fail(p.slug, 'planned slug must be kebab-case');
  if (!CATEGORIES.includes(p.category)) fail(p.slug, `planned category "${p.category}" unknown`);
}

for (const slug of dirs) {
  const dir = join(DEMOS, slug);
  for (const f of REQUIRED) if (!existsSync(join(dir, f))) fail(slug, `missing ${f}`);
  if (!existsSync(join(dir, 'meta.json'))) continue;

  let meta: Record<string, any>;
  try {
    meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
  } catch (e) {
    fail(slug, `meta.json is not valid JSON: ${(e as Error).message}`);
    continue;
  }

  if (meta.slug !== slug) fail(slug, `meta.slug "${meta.slug}" must equal folder name`);
  for (const key of ['title', 'tagline', 'description', 'category', 'createdBy', 'createdAt']) {
    if (typeof meta[key] !== 'string' || !meta[key].trim()) fail(slug, `meta.${key} is required`);
  }
  if (typeof meta.description === 'string' && (meta.description.length < 80 || meta.description.length > 170)) {
    fail(slug, `meta.description should be 80–170 chars for search snippets (is ${meta.description.length})`);
  }
  if (!CATEGORIES.includes(meta.category)) fail(slug, `unknown category "${meta.category}"`);
  if (!['published', 'draft'].includes(meta.status)) fail(slug, 'meta.status must be "published" or "draft"');
  if (!Array.isArray(meta.tags) || meta.tags.length < 2) fail(slug, 'need at least 2 tags');
  if (!Array.isArray(meta.related) || meta.related.length < 2) fail(slug, 'need at least 2 related slugs');
  for (const r of meta.related ?? []) if (!known.has(r)) fail(slug, `related "${r}" is neither a demo nor in planned.json`);
  if (!Array.isArray(meta.sources) || meta.sources.length < 1) fail(slug, 'need at least 1 source');
  for (const s of meta.sources ?? []) if (!/^https:\/\//.test(s.url ?? '')) fail(slug, `source URL must be https: ${s.url}`);
  if (!Array.isArray(meta.quiz) || meta.quiz.length < 2) fail(slug, 'need at least 2 quiz questions');
  (meta.quiz ?? []).forEach((q: any, i: number) => {
    if (!Array.isArray(q.options) || q.options.length < 2) fail(slug, `quiz[${i}] needs ≥ 2 options`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options?.length ?? 0)) fail(slug, `quiz[${i}].answer out of range`);
    if (!q.explanation) fail(slug, `quiz[${i}] needs an explanation`);
  });

  // The hero formula: at least one, typeset-able, with something to drag.
  if (!Array.isArray(meta.formulas) || meta.formulas.length < 1) fail(slug, 'need at least 1 entry in meta.formulas');
  (meta.formulas ?? []).forEach((f: any, i: number) => {
    for (const key of ['tex', 'live'] as const) {
      if (f[key] === undefined) continue;
      try {
        renderTex(f[key]);
      } catch (e) {
        fail(slug, `formulas[${i}].${key} does not compile: ${(e as Error).message}`);
      }
    }
    if (typeof f.tex !== 'string') fail(slug, `formulas[${i}].tex is required`);
  });
  if (!(meta.formulas ?? []).some((f: any) => typeof f.live === 'string' && f.live.includes('\\knob{'))) {
    fail(slug, 'at least one formula needs a live line with a \\knob{} the reader can drag');
  }

  if (existsSync(join(dir, 'content.md'))) {
    const md = readFileSync(join(dir, 'content.md'), 'utf8');
    const words = md.split(/\s+/).filter(Boolean).length;
    if (words < MIN_WORDS) fail(slug, `content.md has ${words} words, need ≥ ${MIN_WORDS}`);
    if (!/^## What to try above/m.test(md)) fail(slug, 'content.md needs a "## What to try above" section tied to the widget');
    if (/^# /m.test(md)) fail(slug, 'content.md must not contain an H1 (the page renders the title)');
    if (/^```/m.test(md)) fail(slug, 'content.md: write formulas as $$…$$ math, not code blocks');
  }
  if (existsSync(join(dir, 'view.ts'))) {
    const view = readFileSync(join(dir, 'view.ts'), 'utf8');
    if (!/export function mount\(root: HTMLElement\)/.test(view)) fail(slug, 'view.ts must export function mount(root: HTMLElement)');
    if (/from ['"](?!\.)/.test(view)) fail(slug, 'view.ts must not import npm packages (use src/lib)');
  }
  if (existsSync(join(dir, 'model.ts'))) {
    const model = readFileSync(join(dir, 'model.ts'), 'utf8');
    if (/\b(document|window|HTMLElement)\b/.test(model)) fail(slug, 'model.ts must be pure: no DOM access');
  }
}

if (errors.length) {
  console.error(`✗ ${errors.length} demo problem(s):\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ ${dirs.length} demo(s) and ${planned.length} planned entries pass structural checks`);
