// A reference on its own where a line goes through things, or asks one: a list a step saved is gone
// through item by item, a kept element is the one place, and a name nothing was saved as is told as
// that, never as a value, and is not there. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const row = (name: string) =>
  `<tr><td>${name}</td><td><button onclick="this.dataset.n = 1 + Number(this.dataset.n ?? 0)">Pick</button></td></tr>`;
const PAGE = `<main><table>${row('Ada')}${row('Bob')}${row('Cy')}</table></main>`;

test('a loop over a reference, and a name nothing was saved as', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const where of ['a page', 'a live session']) {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (line: string) =>
      where === 'a page'
        ? runSentence(page, line, { timeout: 300 })
        : runOnDriver(host, line, { timeout: 300 });
    /** How often each Pick was pressed since the last look. */
    const pressed = () =>
      page.locator('button').evaluateAll((all) =>
        all
          .map((b) => {
            const n = (b as HTMLElement).dataset.n ?? '0';
            delete (b as HTMLElement).dataset.n;
            return n;
          })
          .join(''),
      );
    await withScope('test', where, async () => {
      data.set('names', ['Bob', 'Cy']);
      data.set('orders', [{ name: 'Cy' }, { name: 'Cy' }]);
      data.set('none', []);
      await run('ensure the 2nd Row is visible as "kept"');
      await run('for {{names}}, click the "Pick" Button in the Row containing "{{$current}}"');
      assert.equal(await pressed(), '011', where);
      await run('for {{orders}} as "order", click the "Pick" Button in the Row containing "{{order.name}}"');
      assert.equal(await pressed(), '002', where);
      // One element is one pass, in it.
      await run('for {{kept}}, click the "Pick" Button');
      assert.equal(await pressed(), '010', where);
      await run('ensure {{kept}} exists');
      await run('ensure {{names}} exists');

      const nothing = /the step needs a value, and \{\{nobody\}\} found nothing/;
      for (const line of [
        'for {{nobody}}, click the 1st "Pick" Button',
        'in {{nobody}}, click the 1st "Pick" Button',
        'click {{nobody}}',
        'ensure {{nobody}} is visible',
        'ensure {{nobody}} is not visible',
        'if {{nobody}} is visible, click the 1st "Pick" Button',
      ])
        await assert.rejects(run(line), nothing, `${where}: ${line}`);
      await run('ensure {{nobody}} does not exist');
      await run('ensure {{orders[0].paid}} does not exist');
      await assert.rejects(run('ensure {{nobody}} exists'), /ensure \{\{nobody\}\} exists/, where);
      await run('if {{nobody}} exists, click the 1st "Pick" Button');
      await assert.rejects(
        run('for {{none}}, click the 1st "Pick" Button'),
        (e: Error & { possibleCause?: string }) =>
          /for all of \{\{none\}\}: there is nothing to repeat for/.test(e.message) &&
          /"for any of \{\{none\}\}"/.test(e.possibleCause ?? ''),
        where,
      );
      await assert.rejects(
        run('for "Save", click the 1st "Pick" Button'),
        /a loop goes through things/,
        where,
      );
      assert.equal(await pressed(), '000', where);
    });
    await page.close();
  }
});
