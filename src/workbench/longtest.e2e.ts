// A long test opens in a time that grows with its length, not with its square: a role's colour is read once,
// the words of a step are measured once and while it stands alone (a step stands inside the one before it, and
// the browser works out the look of a word anew at a cost that grows with how deep it stands), and what goes over
// all the steps walks each stack once.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

/** Steps of each look: a folded thing, a reference, an if, two phrases, a value. */
const KINDS = [
  (i: number) => `click the "Save ${i}" Button with the "x" Text`,
  (i: number) => `ensure the "Total" Text in the "Order ${i}" Section is "{{order.total}}"`,
  (i: number) => `if the "Total ${i}" Text is visible then click the "A" Button`,
  (i: number) => `enter "Ada ${i}" into the "Name" Textbox, then ensure the "Total" Text is visible`,
];
const steps = (n: number) =>
  Array.from({ length: n }, (_, i) => `  await pb('${KINDS[i % KINDS.length](i)}');\n`).join('');
const SPEC = `import { pb, test } from 'playblocks';
${[1, 40, 120].map((n) => `\ntest('of ${n}', async () => {\n${steps(n)}});\n`).join('')}`;

test('what a test costs to open grows with its length', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=a.spec.ts`);
  await page.waitForSelector('body[data-ready][data-opened="a.spec.ts"]');
  /** What the page does as a test opens, until its hints are in. */
  const opened = async (n: number) => {
    const hinted = page.waitForResponse(
      (r) => r.url().endsWith('/invoke') && r.request().postDataJSON()?.op === 'hints',
    );
    await page.evaluate((title) => {
      const w = window as any;
      const did = { styles: 0, words: 0, deepest: 0, ups: 0 };
      w.did = did;
      const styleOf = (w.styleOf ??= w.getComputedStyle.bind(w));
      w.getComputedStyle = (e: Element, ...more: unknown[]) => {
        if (e === document.documentElement) did.styles++;
        else if (e.namespaceURI?.endsWith('svg')) {
          did.words++;
          let deep = 0;
          for (let x = e.parentElement; x; x = x.parentElement) if (x.matches('.blocklyDraggable')) deep++;
          did.deepest = Math.max(did.deepest, deep);
        }
        return styleOf(e, ...more);
      };
      const { prototype } = w.Blockly.Block;
      const getParent = (w.getParentWas ??= prototype.getParent);
      prototype.getParent = function (this: unknown) {
        did.ups++;
        return getParent.call(this);
      };
      // Blockly itself walks up the stack at each join: what the page does with the blocks counts from here.
      return w.pbSwitchTest(title).then(() => {
        did.ups = 0;
      });
    }, `of ${n}`);
    await hinted;
    await page.waitForTimeout(400);
    return page.evaluate(() => {
      const w = window as any;
      const blocks = w.pbWorkspace.getAllBlocks(false);
      const words = blocks.flatMap((b: any) => b.inputList.flatMap((i: any) => i.fieldRow)).length;
      return { ...w.did, blocks: blocks.length, fields: words };
    });
  };
  await opened(40);
  await opened(1);
  const [short, , long] = [await opened(40), await opened(1), await opened(120)];
  assert.ok(long.blocks > 2.9 * short.blocks, JSON.stringify([short, long]));
  assert.equal(long.styles, 0, 'every colour of a role is known since the first test opened');
  assert.ok(long.words <= long.fields * 1.1, `each word is measured once: ${JSON.stringify(long)}`);
  assert.ok(long.deepest <= 8, `and where it stands alone: ${JSON.stringify(long)}`);
  // Three times the steps: a walk of each step past those before it would be nine times the way.
  assert.ok(long.ups < 5 * short.ups, `${short.ups} steps up, then ${long.ups}`);
});
