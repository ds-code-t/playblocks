// Repeat over any list in the Workbench (Dan, 2026-12-03, locked): "for every" / "for any" with a
// "use as context" tick, the current-item and loop-count pills, and a named table shown read-only
// under a "for every row of" repeat, with a local copy on request.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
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

const SPEC = `import { test, pb, repeat, table } from 'playblocks';

table([["name", "plan"], ["Ada", "gold"], ["Bo", "free"]], { key: 'shoppers' });

test('p', async ({ page }) => {
  await repeat({ forAny: '{{orders}}', context: true }, async () => {
    await pb('save "{{$current.id}}" as "id"');
  });
  await repeat({ forEveryRow: 'shoppers' }, async () => {
    await pb('save "{{$loop}}" as "n"');
  });
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;
const repeats = `${all}.filter((x) => x.type === 'pb_repeat')`;

test('repeat over a list, its pills, and a named table shown read-only', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  // The named table's label is filled in once the table is found.
  await page.waitForFunction(() =>
    (
      window as unknown as {
        pbWorkspace: { getAllBlocks: (o: boolean) => { getField: (n: string) => unknown }[] };
      }
    ).pbWorkspace
      .getAllBlocks(false)
      .some((b) => b.getField('REFLABEL')),
  );

  const opened = (await run(
    page,
    `const [a, b] = ${repeats};
     return { a: [a.getFieldValue('MODE'), a.getFieldValue('VALUE'), a.getField('CONTEXT')?.getValueBoolean()],
       b: [b.getFieldValue('MODE'), b.getFieldValue('VALUE'), b.getField('REFLABEL')?.getValue()],
       pills: [window.pbPills.look('{{$current.id}}').label, window.pbPills.look('{{$loop}}').label] };`,
  )) as Record<string, unknown[]>;
  assert.deepEqual(opened.a, ['any', "'{{orders}}'", true]);
  assert.deepEqual(opened.b, [
    'rows',
    "'shoppers'",
    '▦ shoppers (read-only, from this file): name, plan · 2 rows',
  ]);
  assert.deepEqual(opened.pills, ['current item.id', 'loop count']);

  // The table's view is not editable, with a warning; a local copy makes it the block's own table.
  await run(page, `const [, b] = ${repeats}; window.pbEditTable(b, 'table');`);
  await page.waitForSelector('#ref-table-note');
  assert.equal(await page.locator('#table-grid input:not([disabled])').count(), 0);
  await page.click('#ref-table-copy');
  const copied = await run(
    page,
    `const [, b] = ${repeats}; return [b.getFieldValue('VALUE'), b.getField('TABLELABEL')?.getValue(), !!b.getInput('REFTABLE')];`,
  );
  assert.deepEqual(copied, ["''", '▦ table: name, plan · 2 rows', false]);

  // Untick the context and save: the code follows.
  await run(page, `const [a] = ${repeats}; a.setFieldValue('FALSE', 'CONTEXT');`);
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(out, /await repeat\(\{ forAny: '\{\{orders\}\}' \}, async \(\) => \{/);
  assert.match(
    out,
    /await repeat\(\{ forEveryRow: table\(\[\["name", "plan"\], \["Ada", "gold"\], \["Bo", "free"\]\]\) \}/,
  );
});
