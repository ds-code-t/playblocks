// A project's own definitions in a plain run. One that only the tools read (a style, a command or a
// block of the Workbench, an attention rule) is passed over, right or wrong: the tests of a project never
// wait on what the Workbench or an agent makes of them. One that a step says is in force: a layer by its
// name gives back what is in force there, a name another kind gave up is the new word's, and a verb that
// does itself without end is stopped.
import assert from 'node:assert/strict';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';

test.beforeEach(async ({ page }) => {
  await page.setContent(\`<button onclick="this.dataset.n = +(this.dataset.n ?? 0) + 1">Save</button>
    <button aria-busy="true">Wait</button><p>Ada</p><div role="dialog" class="open" aria-label="Note">Hi</div>\`);
});
const missing = () => pb('verify the "Nobody" Text is visible', { timeout: 300 });

test('in the project: a check of the least kind says nothing of its failure, and "open" is a state', async ({ page }) => {
  await pb('click the "Save" Button');
  await expect(page.locator('button').first()).toHaveAttribute('data-n', '1');
  await missing();
  expect(test.info().errors.length).toBe(0);
  await pb('ensure the "Note" Dialog is open');
});

test('in Pega: what it switches off is not there', async () => {
  profile('Pega');
  for (const line of ['click the "Save" Button', 'ensure the "Wait" Button is busy'])
    await expect(pb(line, { timeout: 300 })).rejects.toThrow(/cannot read/);
});

test('in Claims: the same words as PlayBlocks has them', async ({ page }) => {
  profile('Pega/Claims');
  await pb('click the "Save" Button, then double-click the "Save" Button');
  await expect(page.locator('button').first()).toHaveAttribute('data-n', '3');
  await pb('ensure the "Wait" Button is busy, and ensure the "Save" Button is not busy');
  // A soft failure again: the test goes on, and has failed.
  await missing();
  writeFileSync('went-on', '');
});

test('a verb without end is stopped', async () => {
  const said = await pb('tidy the "Save" Button', { timeout: 2000 }).then(
    () => 'it ended',
    (e: Error) => e.message,
  );
  expect(said).toContain('the way to tidy never ends');
});
`;

test('a plain run passes over what only the tools read, and has the rest in force', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/own.spec.ts': SPEC,
  });
  // Right ones, on top of what PlayBlocks ships of them, which a run does not load.
  defineIn(dir, 'attention rule', 'navigation', { above: true, on: false });
  defineIn(dir, 'command', 'view.chat', { above: true, shortcut: 'Ctrl+J' });
  defineIn(dir, 'block', 'pb_log', 'off');
  // Wrong ones: a part there is none of, a style there is none of, one defined twice.
  defineIn(dir, 'command', 'my.command', { title: 'Mine', colour: 'red' });
  defineIn(dir, 'style', '--role-nobody', 'off');
  defineIn(dir, 'attention rule', 'sold-out', { reason: 'it names nothing to look at' });
  const twice = "import { define } from 'playblocks';\n\nexport default define('style', 'secret', 'off');\n";
  for (const f of ['a.ts', 'b.ts']) writeFileSync(join(dir, 'profiles/default', f), twice);
  // The words a step says.
  defineIn(dir, 'mode word', 'verify', { above: true, meaning: { ifItFails: 'ignore' } });
  defineIn(dir, 'verb', 'open', 'off');
  defineIn(dir, 'state', 'open', { about: 'It is open.', meaning: { shows: '.open' } });
  defineIn(dir, 'state', 'busy', 'off', 'Pega');
  defineIn(dir, 'verb', 'click', 'off', 'Pega');
  for (const [kind, key] of [
    ['state', 'busy'],
    ['verb', 'click'],
    ['mode word', 'verify'],
  ])
    defineIn(dir, kind, key, { above: 'PlayBlocks' }, 'Pega/Claims');
  const uses = [{ template: 'action.do', accepts: { Obj: 'ActThing' } }];
  defineIn(dir, 'verb', 'tidy', { uses, way: 'hover over it, then tidy it' });
  // Three pass; the fourth goes on past its soft failure and has failed by it alone.
  await assert.rejects(runTests(dir, {}, process.env), /1 failed, 3 passed: .*in Claims: .*"Nobody"/);
  assert.ok(existsSync(join(dir, 'went-on')));
  // One that a step reads and that cannot be one stops them all, by its file.
  rmSync(join(dir, 'profiles/default/states'), { recursive: true });
  defineIn(dir, 'state', 'near', { about: 'It is near.' });
  await assert.rejects(
    runTests(dir, {}, process.env),
    /4 failed, 0 passed: .*states\/near\.ts: "near" is already a place word/,
  );
});
