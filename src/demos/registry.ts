/**
 * Loads every demo folder (src/demos/<slug>/) at build time.
 * A demo is published simply by existing here with status "published".
 */
import type { MarkdownInstance } from 'astro';
import planned from '../data/planned.json';

export interface QuizItem {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface FormulaSpec {
  /**
   * The law with its live numbers, in LaTeX. \knob{id}{tex} pencils the current value under a
   * draggable symbol, \sym{id}{tex} marks other occurrences, \note{id}{tex} annotates a derived
   * quantity and \out{id}{tex} holds the result. See src/lib/tex.ts.
   */
  tex: string;
  caption?: string;
}

export interface DemoMeta {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  tags: string[];
  related: string[];
  sources: Array<{ title: string; url: string }>;
  quiz: QuizItem[];
  formulas?: FormulaSpec[];
  status: 'published' | 'draft';
  createdBy: string;
  createdAt: string;
}

export interface PlannedDemo {
  slug: string;
  title: string;
  tagline: string;
  category: string;
}

type MdModule = MarkdownInstance<Record<string, unknown>>;

const metas = import.meta.glob<DemoMeta>('./*/meta.json', { eager: true, import: 'default' });
const contents = import.meta.glob<MdModule>('./*/content.md', { eager: true });

export interface Demo extends DemoMeta {
  Content: MdModule['Content'];
}

export const demos: Demo[] = Object.entries(metas)
  .map(([path, meta]) => {
    const dir = path.split('/')[1];
    const content = contents[`./${dir}/content.md`];
    if (!content) throw new Error(`demo ${dir} has no content.md`);
    return { ...meta, Content: content.Content };
  })
  .filter((d) => d.status === 'published' || import.meta.env.DEV)
  .sort((a, b) => a.title.localeCompare(b.title));

const published = new Set(demos.map((d) => d.slug));

/** Planned concepts that don't have a demo yet: rendered as "coming soon" stubs to measure demand. */
export const plannedDemos: PlannedDemo[] = (planned as PlannedDemo[]).filter((p) => !published.has(p.slug));

export function titleFor(slug: string): string {
  return demos.find((d) => d.slug === slug)?.title ?? plannedDemos.find((p) => p.slug === slug)?.title ?? slug;
}
