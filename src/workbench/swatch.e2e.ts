// The colour swatch on a value (the open gaps, 2026-12-17): a value written as a colour shows its
// colour; the picker writes the chosen colour back in the form the value had.
import assert from 'node:assert/strict';
import { after, before, type TestContext, test } from 'node:test';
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

const SPEC = `import { pb, test } from 'playblocks';

test('c', async () => {
  await pb('save "#D32F2F" as "a"');
  await pb('save "rgba(10, 20, 30, 0.5)" as "b"');
  await pb('log "Orange {{a}} {{b}}"');
});
`;

test('a colour value shows a swatch; the picker writes the colour back in its form', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'c.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=c.spec.ts`);
  await page.waitForSelector('body[data-opened="c.spec.ts"]');
  const values = () =>
    page.evaluate(() =>
      (window as any).pbWorkspace
        .getAllBlocks(true)
        .filter((b: any) => b.type === 'sb_value')
        .map((b: any) => [b.value_(), !!b.getField('SWATCH')]),
    );
  assert.deepEqual(await values(), [
    ['"#D32F2F"', true],
    ['"a"', false],
    ['"rgba(10, 20, 30, 0.5)"', true],
    ['"b"', false],
    ['"Orange {{a}} {{b}}"', false],
  ]);
  const pick = (raw: string, hex: string) =>
    page.evaluate(
      ([raw, hex]) => {
        const b = (window as any).pbWorkspace
          .getAllBlocks(true)
          .find((x: any) => x.type === 'sb_value' && x.value_() === raw);
        const click = HTMLInputElement.prototype.click;
        HTMLInputElement.prototype.click = function () {};
        b.pickColour_();
        HTMLInputElement.prototype.click = click;
        const input = document.querySelector('input[type=color]') as HTMLInputElement;
        input.value = hex;
        input.dispatchEvent(new Event('change'));
        return b.value_();
      },
      [raw, hex],
    );
  assert.equal(await pick('"#D32F2F"', '#1e88e5'), '"#1E88E5"');
  assert.equal(await pick('"rgba(10, 20, 30, 0.5)"', '#ff0000'), '"rgba(255, 0, 0, 0.5)"');
});
