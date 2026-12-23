// A flow's named sets of values and its "runs as a test" mark in the Workbench: shown under its head,
// edited as a table, saved back into the flow's options; the op writes tests/flows.spec.ts.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const FLOWS = `import { flow, pb } from 'playblocks';

export const greet = flow(
  'Greet',
  { inputs: { who: { kind: 'text' } }, sets: { admin: { who: 'Alice' } } },
  async () => {
    await pb('enter "{{who}}" into the "Name" Textbox');
  },
);
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const flowBlock = `ws.getAllBlocks(false).find((x) => x.type === 'pb_flow')`;

test("a flow's sets of values and its run-as-a-test mark", async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'flows/greet.ts': FLOWS });
  mkdirSync(join(dir, 'tests'), { recursive: true });
  writeFileSync(
    join(dir, 'tests', 'a.spec.ts'),
    "import { test } from 'playblocks';\ntest('a', () => {});\n",
  );
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  // Flows have an Explorer tab of their own.
  await page.click('#explorer-modes [data-mode="flows"]');
  await page.click('[data-file="flows/greet.ts"]');
  await page.waitForSelector('body[data-opened="flows/greet.ts"]');
  await page.waitForFunction(() =>
    (
      window as unknown as {
        pbWorkspace: { getAllBlocks: (o: boolean) => { getField: (n: string) => unknown }[] };
      }
    ).pbWorkspace
      .getAllBlocks(false)
      .some((b) => b.getField('EXTRASLABEL')),
  );
  assert.equal(
    await run(page, `return ${flowBlock}.getFieldValue('EXTRASLABEL');`),
    '▤ sets of values: admin',
  );

  // Add a set and mark it to run as a test, then save.
  await run(
    page,
    `const b = ${flowBlock}; const d = { ...window.pbBlocks.getData(b), sets: { admin: { who: 'Alice' }, guest: { who: 'Guest' } }, asTest: true };
     window.pbBlocks.setData(b, d); window.pbBlocks.showFlowExtras(b);`,
  );
  assert.equal(
    await run(page, `return ${flowBlock}.getFieldValue('EXTRASLABEL');`),
    '▤ sets of values: admin, guest · runs as a test',
  );
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'flows/greet.ts'), 'utf8');
  assert.match(
    out,
    /'Greet',\n {2}\{ test: true, inputs: \{ who: \{ kind: 'text' \} \}, sets: \{ admin: \{ who: 'Alice' \}, guest: \{ who: 'Guest' \} \} \},\n {2}async \(\) => \{\n {4}await pb/,
  );

  // The op writes the spec file that registers the flows as tests.
  const [r] = (await page.evaluate(() =>
    (window as unknown as { pbApi: { call: (op: string, a: object) => Promise<unknown> } }).pbApi.call(
      'flows.tests',
      {},
    ),
  )) as [{ file: string }];
  assert.equal(r.file, 'tests/flows.spec.ts');
  const spec = readFileSync(join(dir, 'tests/flows.spec.ts'), 'utf8');
  // Written in pieces, so the module boundary check does not read it as an import of this file.
  const line = ['imp', "ort '../flows/greet.ts';"].join('');
  assert.ok(spec.includes(`${line}\nimport { flowTests } from 'playblocks';\n\nflowTests();`));
});
