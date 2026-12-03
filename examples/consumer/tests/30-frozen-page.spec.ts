// The frozen page (Dan, 2026-12-03, locked): each element action freezes the page it acts on, next
// to the test (frozen/<spec>/<test>/), with scripts stripped and looks kept; assets are stored once
// by content (frozen/assets/). The query language runs on a frozen page as on a live one.
// checkPage compares the page now with a frozen page by meaning.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { checkPage, frozenHtml, locateQuery, pb, readFrozen, test } from 'playblocks';

test('each element action freezes the page it acts on, values and all', async ({ page, browser }) => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('click the "More details" Button');
  const dir = join('frozen', 'tests', '30-frozen-page.spec', test.info().title.replace(/[^\w.-]+/g, '-').slice(0, 60));
  const idx = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
  expect(idx.steps.map((s: { phrase: string }) => s.phrase)).toEqual([
    'enter "Ada" into the "Full name" Textbox',
    'click the "More details" Button',
  ]);
  // The second page: what was typed is kept; no scripts or handlers survive.
  const f = readFrozen(join(dir, idx.steps[1].file));
  expect(f.html).toContain('value="Ada"');
  expect(f.html).not.toMatch(/<script|onclick=/i);
  expect(f.items.some((i) => i.role === 'button' && i.name === 'More details')).toBe(true);
  // Assets are stored once, by content.
  for (const m of f.html.matchAll(/pb-asset:([\w.]+)/g)) expect(existsSync(join('frozen', 'assets', m[1]))).toBe(true);

  // The query language runs on the frozen page as on a live one.
  const frozen = await browser.newPage();
  await frozen.setContent(frozenHtml(f, `${pathToFileURL(resolvePath('frozen/assets')).href}/`));
  await expect(locateQuery('the "Full name" Textbox', { page: frozen })).toHaveValue('Ada');
  await expect(locateQuery('the "More details" Button', { page: frozen })).toHaveCount(1);
  await frozen.close();
  void page;
});

test('check the frozen page: alike by meaning, with a closeness', async ({ page }) => {
  await pb('navigate to the "Kitchen" Page');
  // The first check freezes the page under its name; later checks compare with it.
  await checkPage('kitchen', { closeness: 0.9 });
  await checkPage('kitchen', { closeness: 0.9 });
  // Take a few controls away: a strict check fails and says what is missing; a loose one passes.
  await page.evaluate(() => {
    for (const b of Array.from(document.querySelectorAll('button')).slice(0, 6)) b.remove();
  });
  await expect(checkPage('kitchen', { closeness: 0.99 })).rejects.toThrow(/% alike .*missing: .*button "Submit"/);
  await checkPage('kitchen', { closeness: 0.5 }, async () => {
    // Steps inside run after the check, on the assumption it makes.
    await pb('ensure the "Full name" Textbox is visible');
  });
  expect(readdirSync(join('frozen', 'checks'))).toContain('kitchen.page.gz');
});
