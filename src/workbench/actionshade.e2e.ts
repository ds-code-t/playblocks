// An action's colour shaded by the type it acts on (the open gaps, 2026-12-17): one rule for every
// type, the same type the same shade, an action on no thing its plain colour. Which type it acts on
// is the grammar's reading, and so are the muted (quiet) and loop looks.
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

const SPEC = `import { test, pb } from 'playblocks';

test('t', async () => {
  await pb('click the "Save" Button');
  await pb('click the "Cancel" Button');
  await pb('click the "Agree" Checkbox');
  await pb('click every "Remove" Button');
  await pb("press 'Enter'");
  await pb('save "a" as "b"');
  await pb('until the "Next" Button is disabled, click it');
});
`;

test('an action is shaded by the type it acts on', async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'k.spec.ts': SPEC,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=k.spec.ts`);
  await page.waitForSelector('body[data-opened="k.spec.ts"]');
  await page.waitForFunction(() => document.querySelectorAll('g.sb-do[data-acts-on]').length >= 4);
  const got = await page.evaluate(() =>
    [...document.querySelectorAll('g.sb-do')].map((g) => ({
      on: (g as HTMLElement).dataset.actsOn ?? '',
      fill: getComputedStyle(g.querySelector(':scope > .blocklyPath')!).fill,
      shade: (g as HTMLElement).style.getPropertyValue('--shade'),
    })),
  );
  console.log(
    'LINES',
    JSON.stringify(
      await page.evaluate(() =>
        (window as any).pbWorkspace
          .getAllBlocks(false)
          .filter((b: any) => b.type === 'pb_step')
          .map((b: any) => [b.toString(), (window as any).pbBlocks.getData(b)]),
      ),
    ),
  );
  assert.deepEqual(
    got.map((x) => x.on),
    ['Button', 'Button', 'Checkbox', 'Button', '', '', ''],
  );
  // Muted and loop looks are the grammar's tags (a project's own words: looks.test.ts): save is quiet, until repeats.
  const looks = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const first = (b: any) =>
      String(b.inputList[0]?.fieldRow.find((f: any) => f.getText?.())?.getText() ?? '').trim();
    const phrases = ws.getAllBlocks(false).filter((b: any) => /^sb_(do|if|other|within|check)$/.test(b.type));
    const has = (b: any, c: string) => b.getSvgRoot().classList.contains(c);
    return {
      rest: phrases.filter((b: any) => has(b, 'sb-r-rest')).map(first),
      loop: phrases.filter((b: any) => has(b, 'sb-r-loop')).map(first),
    };
  });
  assert.deepEqual(looks.rest, ['save']);
  assert.deepEqual(looks.loop, ['until']);
  // The same type, the same shade (one and many alike); an action on no thing keeps the plain colour.
  assert.equal(got[0].fill, got[1].fill);
  assert.equal(got[0].fill, got[3].fill);
  assert.equal(got[4].shade, '0%');
  const shades = await page.evaluate(() => {
    const s = (window as any).pbShade.shadeOf;
    return [s('Button'), s('Checkbox'), s('')];
  });
  assert.deepEqual(shades[2], [0, '#000']);
  // Two types may share a shade (five shades), but these two do not.
  assert.notDeepEqual(shades[0], shades[1]);
  assert.notEqual(got[0].fill, got[2].fill);
});
