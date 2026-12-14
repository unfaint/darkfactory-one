import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { existsSync, readFileSync } from 'node:fs';

// "Coming soon" stubs are noindex, so keep them out of the sitemap too.
const stubSlugs = JSON.parse(readFileSync('./src/data/planned.json', 'utf8'))
  .map((p) => p.slug)
  .filter((slug) => !existsSync(`./src/demos/${slug}/meta.json`));

export default defineConfig({
  // `||` not `??`: GitHub passes an unset variable as an empty string.
  site: process.env.SITE_URL || 'https://darkfactory-one.pages.dev',
  trailingSlash: 'ignore',
  // Prose formulas are written as $…$ / $$…$$ and typeset by KaTeX at build time.
  markdown: {
    syntaxHighlight: false,
    processor: unified({ remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex] }),
  },
  integrations: [
    sitemap({
      filter: (page) => !stubSlugs.some((slug) => new URL(page).pathname.replace(/\/$/, '') === `/${slug}`),
    }),
  ],
});
