import type { APIRoute } from 'astro';
import { demos } from '../demos/registry';
import { SITE } from '../site.config';

export const GET: APIRoute = ({ site }) => {
  const base = site?.toString().replace(/\/$/, '') ?? '';
  const lines = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.description}`,
    '',
    'Each page has an interactive simulation, a plain-language explanation with formulas, worked examples and a short quiz.',
    '',
    '## Explorables',
    '',
    ...demos.map((d) => `- [${d.title}](${base}/${d.slug}/): ${d.tagline}`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
