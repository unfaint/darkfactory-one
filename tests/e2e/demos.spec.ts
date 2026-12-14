/**
 * Generic gate every demo must pass. Demos are discovered from the file
 * system, so a new demo is covered automatically.
 */
import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const DEMOS_DIR = 'src/demos';
const demos = readdirSync(DEMOS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(`${DEMOS_DIR}/${d.name}/meta.json`))
  .map((d) => JSON.parse(readFileSync(`${DEMOS_DIR}/${d.name}/meta.json`, 'utf8')))
  .filter((m) => m.status === 'published');

const planned: Array<{ slug: string }> = JSON.parse(readFileSync('src/data/planned.json', 'utf8')).filter(
  (p: { slug: string }) => !demos.some((d) => d.slug === p.slug),
);

for (const demo of demos) {
  test.describe(demo.slug, () => {
    test('loads, mounts and has no console errors', async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(`/${demo.slug}/`);
      await expect(page.locator('h1')).toHaveText(demo.title);
      await expect(page.locator('#demo-root')).toHaveAttribute('data-ready', 'true');
      await expect(page.locator('#demo-root input[type=range]').first()).toBeVisible();
      await expect(page.locator('#demo-root svg.chart').first()).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('every slider changes at least one readout', async ({ page }) => {
      await page.goto(`/${demo.slug}/`);
      await expect(page.locator('#demo-root')).toHaveAttribute('data-ready', 'true');
      const sliders = page.locator('#demo-root input[type=range]');
      const readouts = page.locator('#demo-root [data-readout]');
      expect(await readouts.count()).toBeGreaterThan(0);
      const count = await sliders.count();
      for (let i = 0; i < count; i++) {
        const slider = sliders.nth(i);
        const before = await readouts.allTextContents();
        const { min, max, value } = await slider.evaluate((el: HTMLInputElement) => ({
          min: Number(el.min),
          max: Number(el.max),
          value: Number(el.value),
        }));
        const target = value - min > (max - min) / 2 ? min + (max - min) * 0.1 : min + (max - min) * 0.9;
        await slider.evaluate((el: HTMLInputElement, v: number) => {
          el.value = String(v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, target);
        const after = await readouts.allTextContents();
        const id = await slider.getAttribute('id');
        expect(after, `slider #${id} should change a readout`).not.toEqual(before);
      }
    });

    test('formula numbers are live and draggable', async ({ page }) => {
      await page.goto(`/${demo.slug}/`);
      await expect(page.locator('#demo-root')).toHaveAttribute('data-ready', 'true');
      const knobs = page.locator('.formula [data-knob]');
      expect(await knobs.count(), 'the hero formula should have draggable numbers').toBeGreaterThan(0);
      for (const text of await knobs.allTextContents()) expect(text, 'knob shows a number').toMatch(/\d/);
      for (const text of await page.locator('.formula [data-out]').allTextContents()) expect(text, 'output shows a number').toMatch(/\d/);

      // Dragging the first number must move its slider and change the readouts.
      const knob = knobs.first();
      const id = await knob.getAttribute('data-knob');
      const slider = page.locator(`.control[data-param="${id}"] input[type=range]`);
      await expect(slider).toHaveCount(1);
      const sliderBefore = await slider.inputValue();
      const readoutsBefore = await page.locator('#demo-root [data-readout]').allTextContents();
      const knobBefore = await knob.textContent();
      const box = (await knob.boundingBox())!;
      const dx = Number(sliderBefore) > Number(await slider.getAttribute('max')) / 2 ? -120 : 120;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, { steps: 8 });
      await page.mouse.up();
      expect(await knob.textContent()).not.toEqual(knobBefore);
      expect(await slider.inputValue()).not.toEqual(sliderBefore);
      expect(await page.locator('#demo-root [data-readout]').allTextContents()).not.toEqual(readoutsBefore);

      // Keyboard works too.
      const value = await knob.textContent();
      await knob.focus();
      await page.keyboard.press(dx > 0 ? 'ArrowLeft' : 'ArrowRight');
      expect(await knob.textContent()).not.toEqual(value);
    });

    test('nothing sticks out of the content column', async ({ page }) => {
      await page.goto(`/${demo.slug}/`);
      await expect(page.locator('#demo-root')).toHaveAttribute('data-ready', 'true');
      // Mobile emulation widens the layout viewport instead of scrolling, so compare
      // every element against the main column rather than against window size.
      const offenders = await page.evaluate(() => {
        const main = document.querySelector('main')!;
        const style = getComputedStyle(main);
        const limit = main.getBoundingClientRect().right - parseFloat(style.paddingRight) + 1;
        const bad: string[] = [];
        main.querySelectorAll<HTMLElement>('*').forEach((el) => {
          const r = el.getBoundingClientRect();
          // .katex-mathml is the visually hidden copy for screen readers
          if (r.width > 0 && r.right > limit && !el.closest('pre, .prose table, .katex-mathml')) {
            bad.push(`${el.tagName.toLowerCase()}.${el.className} (${Math.round(r.right - limit)}px)`);
          }
        });
        return bad.slice(0, 5);
      });
      expect(offenders).toEqual([]);
      const wideFormulas = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.katex-display')]
          .filter((d) => d.scrollWidth > d.clientWidth + 1)
          .map((d) => `${d.textContent?.slice(0, 30)} (${d.scrollWidth - d.clientWidth}px)`),
      );
      expect(wideFormulas, 'formulas must fit the column').toEqual([]);
      expect(await page.evaluate(() => document.documentElement.clientWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    });

    test('quiz reveals explanations', async ({ page }) => {
      test.skip(demo.quiz.length === 0, 'no quiz');
      await page.goto(`/${demo.slug}/`);
      const first = page.locator('.quiz-item').first();
      await first.locator('.quiz-option').first().click();
      await expect(first.locator('.quiz-explanation')).toBeVisible();
      await expect(first.locator('.quiz-option.correct')).toHaveCount(1);
    });
  });
}

test('catalog lists every published demo', async ({ page }) => {
  await page.goto('/');
  for (const demo of demos) await expect(page.locator(`a.card[href="/${demo.slug}/"]`)).toBeVisible();
});

test('coming-soon stubs are noindex and accept votes', async ({ page }) => {
  test.skip(planned.length === 0, 'no planned demos');
  await page.goto(`/${planned[0]!.slug}/`);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  await page.locator('#vote').click();
  await expect(page.locator('.vote-thanks')).toBeVisible();
});

test('llms.txt lists demos', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.ok()).toBe(true);
  const body = await res.text();
  for (const demo of demos) expect(body).toContain(`/${demo.slug}/`);
});
