// A named element keeps its description, trusted key and snapshot; {{order}} gives its type's
// default value; .live finds it by identity wherever it moved, .query re-runs its description; one
// falls back to the other with a warning (the namedFallback setting).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Locator } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { currentScope, withScope } from '../data/index.ts';
import { clearLooseFlags, flagsNow } from '../records/index.ts';
import { resolve } from '../template/index.ts';
import { findNamedLocator, nameLocator } from './named.ts';
import { setSettings } from '../settings/index.ts';

async function launch(): Promise<Browser> {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

test('naming elements, default values, .live and .query with the namedFallback setting', async (t) => {
  const browser = await launch();
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const page = await browser.newPage();
  await page.setContent(`
    <ul id="list">
      <li data-key="a"><input id="qa" value="3"><span>Apple</span></li>
      <li data-key="b"><input id="qb" value="5"><span>Pear</span></li>
    </ul>
    <label id="lab">Total</label>
    <input type="checkbox" id="agree" checked>`);
  await withScope('test', 'g170', async () => {
    await nameLocator('qty', page.locator('#qa'), { type: 'Textbox', description: 'the 1st Textbox' });
    await nameLocator('lab', page.locator('#lab'), { type: 'Label', description: 'the "Total" Label' });
    await nameLocator('agree', page.locator('#agree'), { type: 'Checkbox', description: 'the Checkbox' });
    // {{order}} gives the type's default value; value types convert outside the braces.
    assert.equal(resolve('{{qty}}'), '3');
    assert.equal(resolve('{{lab}}'), 'Total');
    assert.equal(resolve('{{agree}}'), 'on');
    assert.equal(resolve('{{qty}} items'), '3 items');
    // The description and the trusted key are kept.
    assert.equal(resolve('{{qty.description}}'), 'the 1st Textbox');
    assert.deepEqual(resolve('{{qty.key}}'), { own: 'id=qa', anchor: 'data-key=a', tag: 'input' });
    const byDescription = async (d: string): Promise<Locator | undefined> =>
      d === 'the 1st Textbox' ? page.locator('input').first() : undefined;
    const byKey = async (css: string): Promise<Locator | undefined> => {
      const l = page.locator(css);
      return (await l.count()) === 1 ? l : undefined;
    };
    // The rows swap places: .live follows the element, .query finds what is in its place now.
    await page.evaluate(() => {
      const ul = document.getElementById('list')!;
      ul.prepend(ul.children[1]);
    });
    const live = await findNamedLocator('qty', byKey, byDescription);
    assert.equal(live.via, 'live');
    assert.equal(await live.found.getAttribute('id'), 'qa');
    const query = await findNamedLocator({ $named: 'qty', via: 'query' }, byKey, byDescription);
    assert.equal(query.via, 'query');
    assert.equal(await query.found.getAttribute('id'), 'qb');
    // Gone by identity: falls back to the description, with a warning and a flag.
    clearLooseFlags();
    await page.evaluate(() => document.getElementById('qa')!.removeAttribute('id'));
    const back = await findNamedLocator('qty', byKey, byDescription);
    assert.equal(back.via, 'query');
    assert.match(String(back.warning), /qty\.live/);
    assert.ok(flagsNow().some((f) => /qty\.live/.test(String(f.detail))));
  });
  // The namedFallback setting: error fails instead of falling back.
  await withScope('test', 'g170-error', async () => {
    await page.setContent('<input id="z" value="1">');
    await nameLocator('z', page.locator('#z'), { type: 'Textbox', description: 'the Textbox' });
    await page.evaluate(() => document.getElementById('z')!.removeAttribute('id'));
    setSettings(currentScope(), { namedFallback: 'error' });
    await assert.rejects(
      findNamedLocator(
        'z',
        async (css) => ((await page.locator(css).count()) === 1 ? page.locator(css) : undefined),
        async () => page.locator('input'),
      ),
      /fallback setting is error/,
    );
  });
});
